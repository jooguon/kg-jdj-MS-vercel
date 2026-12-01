import { requireGoogle } from "@/lib/accounts";
import { voteRescue } from "@/lib/records";
import { errorResponse, rateLimit } from "@/lib/server";

export async function POST(req: Request, ctx: RouteContext<"/api/rescue/[id]/vote">) {
  try {
    rateLimit(req, "rescue", 120);
    const v = await requireGoogle(req);
    const { id } = await ctx.params;
    return Response.json(await voteRescue(v, id));
  } catch (err) {
    return errorResponse(err);
  }
}
