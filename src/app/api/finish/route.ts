import sharp from "sharp";
import { requireViewer } from "@/lib/accounts";
import { checkArtistName } from "@/lib/moderation";
import { finishPlay } from "@/lib/records";
import { decodeDataUrl, errorResponse, HttpError, rateLimit, readJson } from "@/lib/server";
import { paintingSig, sha256, verifyTicket } from "@/lib/ticket";

export const maxDuration = 30;

/**
 * End of an auction (Firebase only). Records the play for "내 경매 기록", then hangs a sold work
 * in the gallery or sends an unsold one to the rescue storeroom. Everything except the artist
 * name comes from signed data.
 */
export async function POST(req: Request) {
  try {
    rateLimit(req, "finish", 40);
    const v = await requireViewer(req);
    const body = await readJson(req);
    const t = verifyTicket(body.token);
    if (!t) throw new HttpError(400, "경매 정보가 만료됐어요. 새 작품으로 다시 도전해 주세요.");
    const artist = await checkArtistName(body.artist);

    let images: { painting: Buffer; doodle: Buffer } | null = null;
    if (t.exhibitable && t.total > 0 && typeof body.painting === "string") {
      const doodle = decodeDataUrl(body.doodle, "image/png");
      const painting = decodeDataUrl(body.painting, "image/webp", 3_000_000);
      if (sha256(doodle) !== t.h || paintingSig(t.h, painting) !== body.paintingSig) throw new HttpError(400, "작품 정보가 일치하지 않아요.");
      const [p, d] = await Promise.all([
        sharp(painting).resize(768, 768).webp({ quality: 80 }).toBuffer(),
        sharp(doodle).flatten({ background: "#ffffff" }).resize(512, 512).webp({ quality: 85 }).toBuffer(),
      ]);
      images = { painting: p, doodle: d };
    }
    return Response.json(await finishPlay(v, t, artist, images));
  } catch (err) {
    return errorResponse(err);
  }
}
