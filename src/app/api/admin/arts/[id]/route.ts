import { requireAdmin } from "@/lib/accounts";
import { deleteArt, setHidden } from "@/lib/records";
import { errorResponse, HttpError, readJson } from "@/lib/server";

/** { action: "hide" | "show" | "delete" } */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/arts/[id]">) {
  try {
    await requireAdmin(req);
    const { id } = await ctx.params;
    const { action } = await readJson(req);
    if (action === "hide" || action === "show") await setHidden(id, action === "hide");
    else if (action === "delete") await deleteArt(id);
    else throw new HttpError(400, "알 수 없는 작업이에요.");
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
