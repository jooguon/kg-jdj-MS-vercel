import { requireAdmin } from "@/lib/accounts";
import { stats } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json(await stats());
  } catch (err) {
    return errorResponse(err);
  }
}
