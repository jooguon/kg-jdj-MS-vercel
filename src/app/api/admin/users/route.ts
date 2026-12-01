import { requireAdmin } from "@/lib/accounts";
import { adminUsers } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json({ users: await adminUsers() });
  } catch (err) {
    return errorResponse(err);
  }
}
