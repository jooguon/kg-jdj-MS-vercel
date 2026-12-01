import { requireViewer } from "@/lib/accounts";
import { myPlays } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    const v = await requireViewer(req);
    return Response.json({ plays: await myPlays(v.uid) });
  } catch (err) {
    return errorResponse(err);
  }
}
