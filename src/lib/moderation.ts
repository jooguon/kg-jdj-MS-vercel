import "server-only";
import { HttpError, isMockMode, openai } from "./server";

async function flagged(text: string): Promise<boolean> {
  if (isMockMode()) return false;
  const res = await openai().moderations.create({ model: "omni-moderation-latest", input: text });
  return res.results.some((r) => r.flagged);
}

const LINK = /https?:|www\.|\.com|[<>]/i;

export async function checkArtistName(value: unknown): Promise<string> {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!name) return "무명 작가";
  if ([...name].length > 12) throw new HttpError(400, "작가명은 12자까지 쓸 수 있어요.");
  if (LINK.test(name)) throw new HttpError(400, "작가명에 링크는 쓸 수 없어요.");
  if (await flagged(name)) throw new HttpError(400, "작가명을 다른 이름으로 바꿔 주세요.");
  return name;
}

export async function checkComment(value: unknown, max: number): Promise<string> {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text) throw new HttpError(400, "한줄평을 입력해 주세요.");
  if ([...text].length > max) throw new HttpError(400, `한줄평은 ${max}자까지 쓸 수 있어요.`);
  if (LINK.test(text)) throw new HttpError(400, "한줄평에 링크는 쓸 수 없어요.");
  if (await flagged(text)) throw new HttpError(400, "방명록 규정에 맞지 않는 글이에요. 표현을 바꿔 주세요.");
  return text;
}
