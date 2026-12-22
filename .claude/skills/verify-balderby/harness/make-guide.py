#!/usr/bin/env python3
"""Edit a record-guide.mjs recording into a captioned how-to-play video (1920x1080, 30 fps, H.264 MP4).

    python3 make-guide.py <guide-rec dir> [out.mp4]

The edit is data: CARDS and STEPS below. Each step cuts the recording between two event marks
from events.json and shows one caption. Needs Python with opencv-python, numpy and Pillow;
encodes with macOS AVFoundation (H.264), so the file plays in QuickTime, iPhone, KakaoTalk and browsers.
"""
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REC = Path(sys.argv[1])
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else REC.parent / "balderby-guide.mp4"
REPO = Path(__file__).resolve().parents[4]
FONT = REPO / "node_modules/pretendard/dist/public/static"
W, H, FPS = 1920, 1080, 30
BG, INK, MUTED, BLUE, YELLOW, ACCENT = (251, 250, 246), (23, 23, 28), (120, 119, 112), (59, 91, 255), (255, 216, 77), (255, 90, 54)

# Recording sits in a framed window; the caption strip below never covers it.
RX, RY, RW, RH = 192, 52, 1536, 864
STRIP_Y = 930

# ---- The edit ----
# (from event, to event, step label, caption). Offsets in seconds can follow an event: "submit+0.8".
STEPS = [
    ("lobby", "enter+1.2", "화실 입장", "작가명을 적고 '화실 입장'을 눌러요"),
    ("studio", "draw", "제시어", "제시어가 나와요. '바꾸기'로 한 번 바꿀 수 있어요"),
    ("draw", "drawn", "그리기", "첫 획을 긋는 순간 15초가 시작돼요. 물감과 붓을 바꿔 가며 그려요"),
    ("drawn", "submit+0.8", "화풍 고르기", "화풍 10가지 중 하나를 고르고 '감정 맡기기'를 눌러요"),
    ("submit+0.8", "auction", "감정", "AI 감정사가 점수를 매기고, 고른 화풍의 명화로 다시 그려요"),
    ("auction", "auction+4.3", "경매", "AI 응찰자들이 값을 올려요. 점수가 높고 오늘의 트렌드를 맞출수록 비싸져요"),
    ("auction+4.3", "certificate", "바람잡이", "'바람잡이 투입'은 단 한 번. 성공하면 낙찰가 2배, 들키면 0원이에요"),
    ("certificate", "save", "낙찰 증서", "낙찰 증서가 나와요. 낙찰가와 감정평, 점수를 확인해요"),
    ("save", "gallery", "증서 저장", "'증서 저장'으로 이미지를 저장하고 친구에게 자랑해요"),
    ("gallery", "end", "전시관", "팔린 작품은 전시관에 바로 걸려요. 최고가 TOP 10에 도전해 보세요"),
]
# Cards: (kind, seconds, insert before step index). "examples" follows the appraisal step.
CARDS = [("title", 3.5, 0), ("examples", 5.5, 5), ("end", 5.0, len(STEPS))]
NOTE = "테스트 서버에서 녹화한 영상이라 AI 감정평과 그림은 샘플로 나와요"
FADE = 0.35


def font(weight, size):
    return ImageFont.truetype(str(FONT / f"Pretendard-{weight}.otf"), size)


def rgba(img):
    return np.array(img.convert("RGBA"))


def blank():
    return Image.new("RGB", (W, H), BG)


def centered(d, y, text, f, fill):
    w = d.textlength(text, font=f)
    d.text(((W - w) / 2, y), text, font=f, fill=fill)


def logo(height, color=ACCENT):
    mask = Image.open(REPO / "public/logo-mask.png").split()[-1]
    mask = mask.resize((round(mask.width * height / mask.height), height), Image.LANCZOS)
    tile = Image.new("RGB", mask.size, color)
    return tile, mask


def card(kind):
    img = blank()
    d = ImageDraw.Draw(img)
    if kind == "title":
        tile, mask = logo(150)
        img.paste(tile, ((W - tile.width) // 2, 300), mask)
        centered(d, 510, "15초 발그림 경매장, 이렇게 해요", font("ExtraBold", 64), INK)
        centered(d, 610, "그리고 · 감정받고 · 경매에 올리고 · 전시관에 걸기까지 1분", font("SemiBold", 36), MUTED)
        centered(d, 700, "kg-jdj-deploy.web.app", font("Bold", 34), BLUE)
    elif kind == "examples":
        centered(d, 120, "실제 서비스에서는 AI가 이렇게 다시 그려요", font("ExtraBold", 58), INK)
        centered(d, 210, "15초 고양이 낙서 한 장이 화풍마다 이런 명화가 돼요", font("SemiBold", 32), MUTED)
        items = [("doodle.png", "원본 낙서"), ("fauvism.webp", "야수파"), ("minhwa.webp", "한국 민화"), ("pop-art.webp", "팝아트"), ("watercolor.webp", "수채화")]
        size, gap = 300, 44
        x = (W - (size * 5 + gap * 4)) // 2
        for i, (f, label) in enumerate(items):
            im = Image.open(REPO / "public/examples" / f).convert("RGBA").resize((size, size), Image.LANCZOS)
            base = Image.new("RGBA", (size, size), (255, 255, 255, 255))
            base.alpha_composite(im)
            y = 330
            d.rounded_rectangle((x + 8, y + 8, x + size + 8, y + size + 8), 26, fill=YELLOW if i == 0 else BLUE)
            m = Image.new("L", (size, size), 0)
            ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), 24, fill=255)
            img.paste(base.convert("RGB"), (x, y), m)
            d.rounded_rectangle((x, y, x + size, y + size), 24, outline=INK, width=3)
            lf = font("Bold", 32)
            d.text((x + (size - d.textlength(label, font=lf)) / 2, y + size + 30), label, font=lf, fill=INK)
            if i == 0:
                d.text((x + size + 6, y + size / 2 - 30), "→", font=font("Bold", 40), fill=MUTED)
            x += size + gap
        centered(d, 860, NOTE, font("Medium", 28), MUTED)
    elif kind == "end":
        centered(d, 300, "지금 바로 그려 보세요", font("Black", 80), INK)
        url = "kg-jdj-deploy.web.app"
        f = font("ExtraBold", 60)
        w = d.textlength(url, font=f)
        d.rounded_rectangle(((W - w) / 2 - 44, 450, (W + w) / 2 + 44, 560), 55, fill=BLUE)
        centered(d, 466, url, f, (255, 255, 255))
        centered(d, 650, "구글로 로그인하면 하루 10판 · 내 기록 · 좋아요와 방명록 · 유찰 창고 구제 투표", font("SemiBold", 34), MUTED)
        centered(d, 710, "로그인 없이도 하루 3판까지 바로 할 수 있어요", font("SemiBold", 34), MUTED)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)


def frame_base():
    """Background with the recording window's shadow and border; the recording goes inside."""
    img = blank()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((RX + 12, RY + 12, RX + RW + 12, RY + RH + 12), 26, fill=YELLOW)
    d.rounded_rectangle((RX - 3, RY - 3, RX + RW + 3, RY + RH + 3), 26, fill=INK)
    nf = font("Medium", 22)
    d.text((RX + RW - d.textlength(NOTE, font=nf), 14), NOTE, font=nf, fill=MUTED)
    m = Image.new("L", (RW, RH), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, RW - 1, RH - 1), 22, fill=255)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR), (np.array(m, dtype=np.float32) / 255)[..., None]


def caption(label, text):
    """Caption strip as RGBA: step pill on the left, the sentence after it."""
    img = Image.new("RGBA", (W, H - STRIP_Y), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pf = font("Bold", 30)
    pw = d.textlength(label, font=pf) + 48
    size = 42
    while True:  # shrink a long sentence until the whole line fits
        tf = font("Bold", size)
        tw = d.textlength(text, font=tf)
        if pw + 28 + tw <= W - 160 or size <= 30:
            break
        size -= 2
    x = (W - (pw + 28 + tw)) / 2
    d.rounded_rectangle((x, 26, x + pw, 82), 28, fill=BLUE + (255,))
    d.text((x + 24, 37), label, font=pf, fill=(255, 255, 255, 255))
    d.text((x + pw + 28, 28), text, font=tf, fill=INK + (255,))
    a = np.array(img)
    return cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2BGR), (a[..., 3:4].astype(np.float32) / 255)


def main():
    frames = json.loads((REC / "frames.json").read_text())
    events = json.loads((REC / "events.json").read_text())
    times = np.array([f["t"] for f in frames])

    def when(spec):
        name, _, off = spec.partition("+")
        hits = [e["t"] for e in events if e["id"] == name]
        if not hits:
            raise SystemExit(f"event '{name}' missing from events.json")
        # "studio" can repeat when the word was re-rolled by re-entering; the last entry is the one drawn.
        return hits[-1] + float(off or 0)

    cache = {}

    def source(t):
        i = max(0, int(np.searchsorted(times, t, side="right")) - 1)
        if i not in cache:
            if len(cache) > 8:
                cache.clear()
            img = cv2.imread(str(REC / "frames" / frames[i]["f"]))
            cache[i] = cv2.resize(img, (RW, RH), interpolation=cv2.INTER_AREA)
        return cache[i]

    base, rmask = frame_base()
    caps = [caption(label, text) for _, _, label, text in STEPS]

    def compose(t, step):
        out = base.copy()
        region = out[RY:RY + RH, RX:RX + RW].astype(np.float32)
        out[RY:RY + RH, RX:RX + RW] = (source(t) * rmask + region * (1 - rmask)).astype(np.uint8)
        cimg, calpha = caps[step]
        strip = out[STRIP_Y:].astype(np.float32)
        out[STRIP_Y:] = (cimg * calpha + strip * (1 - calpha)).astype(np.uint8)
        return out

    # Timeline: a list of clips, each yields frames; neighbours cross-fade.
    clips = []
    for kind, secs, before in CARDS:
        clips.append(("card", before, kind, secs))
    for i, (a, b, _, _) in enumerate(STEPS):
        clips.append(("rec", i, when(a), when(b)))
    clips.sort(key=lambda c: (c[1], 0 if c[0] == "card" else 1))

    def render(c):
        """Yields the clip's frames one at a time (a recording step is hundreds of 6 MB frames)."""
        if c[0] == "card":
            img = card(c[2])
            for _ in range(round(c[3] * FPS)):
                yield img
            return
        _, step, t0, t1 = c
        for k in range(max(1, round((t1 - t0) * FPS))):
            yield compose(t0 + k / FPS, step)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.with_suffix(".tmp.mp4")
    writer = cv2.VideoWriter(str(tmp), cv2.CAP_AVFOUNDATION, cv2.VideoWriter_fourcc(*"avc1"), FPS, (W, H))
    if not writer.isOpened():
        raise SystemExit("could not open an H.264 writer (AVFoundation)")
    devnull = os.open(os.devnull, os.O_WRONLY)
    saved = os.dup(2)
    os.dup2(devnull, 2)  # AVFoundation logs a line per frame while it waits
    fade = round(FADE * FPS)
    total, plan, prev, last = 0, [], None, None
    try:
        for c in clips:
            # Cards cross-fade with their neighbours; recording steps cut straight on (one continuous take).
            blend = prev is not None and (c[0] == "card" or prev[0] == "card")
            n = 0
            for f in render(c):
                if blend and n < fade:
                    a = (n + 1) / (fade + 1)
                    f = cv2.addWeighted(f, a, last, 1 - a, 0)
                writer.write(f)
                n += 1
                last = f
            plan.append({"clip": c[0], "what": c[2] if c[0] == "card" else STEPS[c[1]][2], "start": round(total / FPS, 2), "seconds": round(n / FPS, 2)})
            total += n
            prev = c
    finally:
        writer.release()
        os.dup2(saved, 2)
    tmp.replace(OUT)
    (OUT.with_suffix(".plan.json")).write_text(json.dumps(plan, ensure_ascii=False, indent=2))
    print(f"wrote {OUT}  {total / FPS:.1f}s  {total} frames  {OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
