import { requireAdmin } from "@/lib/accounts";
import { adminArts } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json({ arts: await adminArts() });
  } catch (err) {
    return errorResponse(err);
  }
}
