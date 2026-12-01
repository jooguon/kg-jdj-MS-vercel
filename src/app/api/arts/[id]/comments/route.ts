import { requireGoogle } from "@/lib/accounts";
import { checkComment } from "@/lib/moderation";
import { addComment, COMMENT_MAX } from "@/lib/records";
import { errorResponse, rateLimit, readJson } from "@/lib/server";

export async function POST(req: Request, ctx: RouteContext<"/api/arts/[id]/comments">) {
  try {
    rateLimit(req, "comment", 30);
    const v = await requireGoogle(req);
    const { id } = await ctx.params;
    const { text } = await readJson(req);
    return Response.json(await addComment(v, id, await checkComment(text, COMMENT_MAX)));
  } catch (err) {
    return errorResponse(err);
  }
}
