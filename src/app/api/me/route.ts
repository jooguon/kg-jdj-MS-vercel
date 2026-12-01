import { dailyLimit, getViewer, ticketsUsed, touchUser } from "@/lib/accounts";
import { ACCOUNTS } from "@/lib/firebaseAdmin";
import { errorResponse } from "@/lib/server";

/** Who am I, and how many tickets are left today. Also keeps the user list fresh. */
export async function GET(req: Request) {
  try {
    if (!ACCOUNTS) return Response.json({ accounts: false });
    const v = await getViewer(req);
    if (!v) return Response.json({ accounts: true, user: null });
    await touchUser(v);
    const limit = dailyLimit(v);
    return Response.json({
      accounts: true,
      user: { uid: v.uid, anonymous: v.anonymous, name: v.name, photo: v.photo, admin: v.admin, banned: v.banned },
      tickets: { used: await ticketsUsed(v.uid), limit: Number.isFinite(limit) ? limit : null },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
