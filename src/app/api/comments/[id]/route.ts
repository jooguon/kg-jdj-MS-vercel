import { requireViewer } from "@/lib/accounts";
import { deleteComment } from "@/lib/records";
import { errorResponse } from "@/lib/server";

/** Authors delete their own entries; admins delete any. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/comments/[id]">) {
  try {
    const v = await requireViewer(req);
    const { id } = await ctx.params;
    await deleteComment(v, id);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
