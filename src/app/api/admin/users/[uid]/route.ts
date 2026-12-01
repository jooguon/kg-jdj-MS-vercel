import { requireAdmin } from "@/lib/accounts";
import { setBanned } from "@/lib/records";
import { errorResponse, HttpError, readJson } from "@/lib/server";

/** { banned: boolean } */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/users/[uid]">) {
  try {
    const admin = await requireAdmin(req);
    const { uid } = await ctx.params;
    const { banned } = await readJson(req);
    if (typeof banned !== "boolean") throw new HttpError(400, "잘못된 요청이에요.");
    if (uid === admin.uid) throw new HttpError(400, "내 계정은 차단할 수 없어요.");
    await setBanned(uid, banned);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
