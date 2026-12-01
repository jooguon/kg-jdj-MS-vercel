import { requireAdmin } from "@/lib/accounts";
import { adminRescue, deleteArt } from "@/lib/records";
import { errorResponse, HttpError, readJson } from "@/lib/server";

/** { action: "rescue" | "delete" } */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/rescue/[id]">) {
  try {
    await requireAdmin(req);
    const { id } = await ctx.params;
    const { action } = await readJson(req);
    if (action === "rescue") return Response.json(await adminRescue(id));
    if (action === "delete") {
      await deleteArt(id);
      return Response.json({ ok: true });
    }
    throw new HttpError(400, "알 수 없는 작업이에요.");
  } catch (err) {
    return errorResponse(err);
  }
}
