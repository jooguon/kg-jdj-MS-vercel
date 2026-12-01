import { mergeGuestInto, requireGoogle } from "@/lib/accounts";
import { errorResponse, readJson } from "@/lib/server";

/** Moves a guest's records into the Google account they just signed in with. */
export async function POST(req: Request) {
  try {
    const v = await requireGoogle(req);
    const { guestToken } = await readJson(req);
    const moved = typeof guestToken === "string" ? await mergeGuestInto(guestToken, v) : 0;
    return Response.json({ moved });
  } catch (err) {
    return errorResponse(err);
  }
}
