import { requireAdmin } from "@/lib/accounts";
import { recentComments } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json({ comments: await recentComments() });
  } catch (err) {
    return errorResponse(err);
  }
}
