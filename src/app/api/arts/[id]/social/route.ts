import { getViewer } from "@/lib/accounts";
import { ACCOUNTS } from "@/lib/firebaseAdmin";
import { social } from "@/lib/records";
import { errorResponse } from "@/lib/server";

export async function GET(req: Request, ctx: RouteContext<"/api/arts/[id]/social">) {
  try {
    if (!ACCOUNTS) return Response.json({ likes: 0, liked: false, comments: [], disabled: true });
    const { id } = await ctx.params;
    return Response.json(await social(id, await getViewer(req)));
  } catch (err) {
    return errorResponse(err);
  }
}
