import { requireGoogle } from "@/lib/accounts";
import { toggleLike } from "@/lib/records";
import { errorResponse, rateLimit } from "@/lib/server";

export async function POST(req: Request, ctx: RouteContext<"/api/arts/[id]/like">) {
  try {
    rateLimit(req, "like", 300);
    const v = await requireGoogle(req);
    const { id } = await ctx.params;
    return Response.json(await toggleLike(v, id));
  } catch (err) {
    return errorResponse(err);
  }
}
