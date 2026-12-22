#!/usr/bin/env python3
"""Cut a record-guide.mjs recording into a captioned 1920x1080 H.264 MP4 from an edit spec.

    python3 make-cut.py <guide-rec dir> <edit.json> <out.mp4>

Edit spec (JSON):
  {
    "caption_size": 42,          # px; long captions shrink to fit one line
    "fade": 0.35,                # seconds of cross-fade into and out of cards; 0 = hard cuts
    "note": "...",               # optional small line above the recording window
    "clips": [
      {"card": "title", "seconds": 3.5, "title": "...", "sub": "...", "url": "..."},
      {"rec": ["lobby", "enter+1.2"], "label": "화실 입장", "caption": "...", "seconds": 3.0, "badge": "빨리 감기 ×5"},
      {"card": "examples", "seconds": 5.5, "title": "...", "sub": "...", "note": "..."},
      {"card": "end", "seconds": 5, "title": "...", "url": "...", "lines": ["..."]},
      {"card": "compare", "seconds": 3.8, "title": "...", "labels": ["before", "after"],
       "before": {"image": "doodle.webp"}, "after": {"image": "painting.webp"}}   # or {"at": mark, "crop": [x0, y0, x1, y1]}
    ]
  }
A "rec" range is two marks: an events.json id with an optional "+seconds" ("submit+0.8"), or a number of
seconds into the recording. "seconds" sets the clip's length, so a longer range plays faster; without it the
range plays at normal speed. Writes <out>.plan.json with each clip's start, length and speed.
Needs opencv-python, numpy and Pillow; encodes with macOS AVFoundation so the file plays everywhere.
"""
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REC, SPEC, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
REPO = Path(__file__).resolve().parents[4]
FONT = REPO / "node_modules/pretendard/dist/public/static"
W, H, FPS = 1920, 1080, 30
BG, INK, MUTED, BLUE, YELLOW, ACCENT, WHITE = (251, 250, 246), (23, 23, 28), (120, 119, 112), (59, 91, 255), (255, 216, 77), (255, 90, 54), (255, 255, 255)
RX, RY, RW, RH = 192, 52, 1536, 864  # recording window
STRIP_Y = 930  # caption strip below it; captions never cover the recording

spec = json.loads(SPEC.read_text())
frames = json.loads((REC / "frames.json").read_text())
events = json.loads((REC / "events.json").read_text())
times = np.array([f["t"] for f in frames])


def font(weight, size):
    return ImageFont.truetype(str(FONT / f"Pretendard-{weight}.otf"), size)


def bgr(img):
    return cv2.cvtColor(np.array(img.convert("RGB")), cv2.COLOR_RGB2BGR)


def centered(d, y, text, f, fill):
    d.text(((W - d.textlength(text, font=f)) / 2, y), text, font=f, fill=fill)


def mark(ref):
    if isinstance(ref, (int, float)):
        return float(ref)
    name, _, off = ref.partition("+")
    hits = [e["t"] for e in events if e["id"] == name]
    if not hits:
        raise SystemExit(f"event '{name}' missing from events.json")
    # "studio" repeats when the recorder re-entered for a drawable word; the last entry is the one drawn.
    return hits[-1] + float(off or 0)


def rec_frame(t):
    i = max(0, int(np.searchsorted(times, t, side="right")) - 1)
    return Image.open(REC / "frames" / frames[i]["f"]).convert("RGB")


def picture(p):
    """A compare-card picture: {"image": file in the recording dir} or {"at": mark}, optionally {"crop": box}."""
    if "image" in p:
        im = Image.open(REC / p["image"]).convert("RGBA")
        flat = Image.new("RGBA", im.size, (255, 255, 255, 255))
        flat.alpha_composite(im)  # a doodle is transparent where nothing was drawn
        im = flat.convert("RGB")
    else:
        im = rec_frame(mark(p["at"]))
    return im.crop(tuple(p["crop"])) if "crop" in p else im


def framed(img, x, y, size, shadow, radius=28):
    """Paste a square picture with an ink border and an offset colour shadow, like the app's cards."""
    canvas, d = img
    d.rounded_rectangle((x + 14, y + 14, x + size + 14, y + size + 14), radius + 2, fill=shadow)
    d.rounded_rectangle((x - 3, y - 3, x + size + 3, y + size + 3), radius + 2, fill=INK)
    return lambda pic: canvas.paste(pic.resize((size, size), Image.LANCZOS), (x, y), rounded_mask(size, radius))


def rounded_mask(w, radius, h=None):
    h = h or w
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius, fill=255)
    return m


def logo(height):
    mask = Image.open(REPO / "public/logo-mask.png").split()[-1]
    mask = mask.resize((round(mask.width * height / mask.height), height), Image.LANCZOS)
    return Image.new("RGB", mask.size, ACCENT), mask


def card(c):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    kind = c["card"]
    if kind == "title":
        tile, mask = logo(150)
        top = 330 if c.get("url") else 360
        img.paste(tile, ((W - tile.width) // 2, top - 30), mask)
        centered(d, top + 180, c["title"], font("ExtraBold", 64), INK)
        if c.get("sub"):
            centered(d, top + 280, c["sub"], font("SemiBold", 36), MUTED)
        if c.get("url"):
            centered(d, top + 370, c["url"], font("Bold", 34), BLUE)
    elif kind == "examples":
        centered(d, 120, c["title"], font("ExtraBold", 58), INK)
        centered(d, 210, c["sub"], font("SemiBold", 32), MUTED)
        items = [("doodle.png", "원본 낙서"), ("fauvism.webp", "야수파"), ("minhwa.webp", "한국 민화"), ("pop-art.webp", "팝아트"), ("watercolor.webp", "수채화")]
        size, gap = 300, 44
        x = (W - (size * 5 + gap * 4)) // 2
        for i, (f, label) in enumerate(items):
            pic = Image.new("RGBA", (size, size), (255, 255, 255, 255))
            pic.alpha_composite(Image.open(REPO / "public/examples" / f).convert("RGBA").resize((size, size), Image.LANCZOS))
            framed((img, d), x, 330, size, YELLOW if i == 0 else BLUE, 24)(pic.convert("RGB"))
            lf = font("Bold", 32)
            d.text((x + (size - d.textlength(label, font=lf)) / 2, 330 + size + 30), label, font=lf, fill=INK)
            if i == 0:
                d.text((x + size + 6, 330 + size / 2 - 30), "→", font=font("Bold", 40), fill=MUTED)
            x += size + gap
        if c.get("note"):
            centered(d, 860, c["note"], font("Medium", 28), MUTED)
    elif kind == "end":
        centered(d, 300, c["title"], font("Black", 80), INK)
        f = font("ExtraBold", 60)
        w = d.textlength(c["url"], font=f)
        d.rounded_rectangle(((W - w) / 2 - 44, 450, (W + w) / 2 + 44, 560), 55, fill=BLUE)
        centered(d, 466, c["url"], f, WHITE)
        for k, line in enumerate(c.get("lines", [])):
            centered(d, 650 + 60 * k, line, font("SemiBold", 34), MUTED)
    elif kind == "compare":
        before, after = picture(c["before"]), picture(c["after"])
        size = 560
        for pic, x, label, shadow in [(before, 300, c["labels"][0], YELLOW), (after, W - 300 - size, c["labels"][1], BLUE)]:
            framed((img, d), x, 170, size, shadow)(pic)
            lf = font("Bold", 40)
            d.text((x + (size - d.textlength(label, font=lf)) / 2, 770), label, font=lf, fill=INK)
        d.text(((W - d.textlength("→", font=font("Bold", 90))) / 2, 400), "→", font=font("Bold", 90), fill=MUTED)
        centered(d, 880, c["title"], font("Black", 64), INK)
    else:
        raise SystemExit(f"unknown card '{kind}'")
    return bgr(img)


def rec_base():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((RX + 12, RY + 12, RX + RW + 12, RY + RH + 12), 26, fill=YELLOW)
    d.rounded_rectangle((RX - 3, RY - 3, RX + RW + 3, RY + RH + 3), 26, fill=INK)
    if spec.get("note"):
        nf = font("Medium", 22)
        d.text((RX + RW - d.textlength(spec["note"], font=nf), 14), spec["note"], font=nf, fill=MUTED)
    return img


def rec_overlay(c):
    """Caption strip and optional badge for one recording clip, as BGR + alpha."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pf = font("Bold", round(spec.get("caption_size", 42) * 0.72))
    pw = d.textlength(c["label"], font=pf) + 48
    size = spec.get("caption_size", 42)
    while True:
        tf = font("Bold", size)
        tw = d.textlength(c["caption"], font=tf)
        if pw + 28 + tw <= W - 160 or size <= 28:
            break
        size -= 2
    x = (W - (pw + 28 + tw)) / 2
    mid = STRIP_Y + (H - STRIP_Y) / 2 - 6
    ph = pf.size + 26
    d.rounded_rectangle((x, mid - ph / 2, x + pw, mid + ph / 2), ph / 2, fill=BLUE + (255,))
    d.text((x + 24, mid), c["label"], font=pf, fill=WHITE + (255,), anchor="lm")
    d.text((x + pw + 28, mid), c["caption"], font=tf, fill=INK + (255,), anchor="lm")
    if c.get("badge"):
        bf = font("Bold", 26)
        bw = d.textlength(c["badge"], font=bf) + 36
        d.rounded_rectangle((RX + RW - bw, 6, RX + RW, 44), 19, fill=INK + (255,))
        d.text((RX + RW - bw + 18, 25), c["badge"], font=bf, fill=WHITE + (255,), anchor="lm")
    a = np.array(img)
    return cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2BGR), a[..., 3:4].astype(np.float32) / 255


def clip_frames(c, plan):
    """Yields one clip's frames; a recording clip is hundreds of 6 MB frames, so never a list."""
    if "card" in c:
        n = round(c["seconds"] * FPS)
        plan.update(kind="card", what=c["card"], speed=None)
        img = card(c)
        for _ in range(n):
            yield img
        return
    t0, t1 = mark(c["rec"][0]), mark(c["rec"][1])
    secs = c.get("seconds", t1 - t0)
    n = max(1, round(secs * FPS))
    speed = (t1 - t0) / (n / FPS)
    plan.update(kind="rec", what=c["label"], source=[round(t0, 2), round(t1, 2)], speed=round(speed, 2))
    base = bgr(rec_base())
    over, alpha = rec_overlay(c)
    mask = np.array(rounded_mask(RW, 22, RH), dtype=np.float32)[..., None] / 255
    last_i, shot = None, None
    for k in range(n):
        t = t0 + k * speed / FPS
        i = max(0, int(np.searchsorted(times, t, side="right")) - 1)
        if i != last_i:
            shot = cv2.resize(cv2.imread(str(REC / "frames" / frames[i]["f"])), (RW, RH), interpolation=cv2.INTER_AREA)
            last_i = i
        out = base.copy()
        win = out[RY:RY + RH, RX:RX + RW].astype(np.float32)
        out[RY:RY + RH, RX:RX + RW] = (shot * mask + win * (1 - mask)).astype(np.uint8)
        out = (over * alpha + out * (1 - alpha)).astype(np.uint8)
        yield out


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.with_name(OUT.stem + ".tmp.mp4")
    tmp.unlink(missing_ok=True)  # AVFoundation refuses to overwrite, e.g. after a failed run
    writer = cv2.VideoWriter(str(tmp), cv2.CAP_AVFOUNDATION, cv2.VideoWriter_fourcc(*"avc1"), FPS, (W, H))
    if not writer.isOpened():
        raise SystemExit("could not open an H.264 writer (AVFoundation)")
    devnull, saved = os.open(os.devnull, os.O_WRONLY), os.dup(2)
    os.dup2(devnull, 2)  # AVFoundation logs a line per frame while it waits
    fade = round(spec.get("fade", 0) * FPS)
    total, plans, prev_card, last = 0, [], None, None
    try:
        for c in spec["clips"]:
            plan = {"start": round(total / FPS, 2)}
            is_card = "card" in c
            blend = fade and last is not None and (is_card or prev_card)
            n = 0
            for f in clip_frames(c, plan):
                if blend and n < fade:
                    a = (n + 1) / (fade + 1)
                    f = cv2.addWeighted(f, a, last, 1 - a, 0)
                writer.write(f)
                last = f
                n += 1
            plan["seconds"] = round(n / FPS, 2)
            if not is_card:
                plan["caption"] = c["caption"]
            plans.append(plan)
            total += n
            prev_card = is_card
    finally:
        writer.release()
        os.dup2(saved, 2)
    tmp.replace(OUT)
    OUT.with_name(OUT.stem + ".plan.json").write_text(json.dumps(plans, ensure_ascii=False, indent=2))
    print(f"wrote {OUT}  {total / FPS:.2f}s  {total} frames  {OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
