import { requireAdmin } from "@/lib/accounts";
import { rescueList } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json({ items: await rescueList() });
  } catch (err) {
    return errorResponse(err);
  }
}
