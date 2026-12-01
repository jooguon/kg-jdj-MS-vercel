import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { ACCOUNTS, adminAuth, db } from "./firebaseAdmin";
import { HttpError } from "./server";

/** Daily submissions. Guests get a taste, Google accounts more, admins no limit. */
export const DAILY_LIMIT = { guest: 3, google: 10 } as const;

export type Viewer = {
  uid: string;
  anonymous: boolean;
  name: string;
  photo: string | null;
  admin: boolean;
  banned: boolean;
};

export type UserDoc = {
  uid: string;
  name: string;
  photo: string | null;
  provider: "anonymous" | "google";
  admin: boolean;
  banned: boolean;
  plays: number;
  createdAt: number;
  lastSeen: number;
};

/** Reads the Firebase ID token from `Authorization: Bearer …`. Returns null when absent or invalid. */
export async function getViewer(req: Request): Promise<Viewer | null> {
  if (!ACCOUNTS) return null;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    const t = await adminAuth().verifyIdToken(token);
    // A guest that linked Google keeps its uid; the token then lists google.com among its identities.
    const anonymous = !(t.firebase?.identities?.["google.com"] as unknown[] | undefined)?.length;
    const userDoc = await db().collection("users").doc(t.uid).get();
    return {
      uid: t.uid,
      anonymous,
      name: anonymous ? "임시 작가" : String(t.name ?? "구글 작가"),
      photo: anonymous ? null : ((t.picture as string | undefined) ?? null),
      admin: t.admin === true,
      banned: userDoc.get("banned") === true,
    };
  } catch {
    return null;
  }
}

/** Any signed-in visitor (a guest account is created automatically on the client). */
export async function requireViewer(req: Request): Promise<Viewer> {
  const v = await getViewer(req);
  if (!v) throw new HttpError(401, "잠시 후 다시 시도해 주세요. (로그인 확인 중)");
  if (v.banned) throw new HttpError(403, "관리자에 의해 이용이 제한된 계정이에요.");
  return v;
}

export async function requireGoogle(req: Request): Promise<Viewer> {
  const v = await requireViewer(req);
  if (v.anonymous) throw new HttpError(401, "구글로 로그인하면 쓸 수 있어요.");
  return v;
}

export async function requireAdmin(req: Request): Promise<Viewer> {
  const v = await getViewer(req);
  if (!v?.admin) throw new HttpError(403, "관리자만 볼 수 있어요.");
  return v;
}

/** Creates or refreshes the user's profile row (shown in the admin user list). */
export async function touchUser(v: Viewer): Promise<void> {
  const ref = db().collection("users").doc(v.uid);
  const now = Date.now();
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const base = { uid: v.uid, name: v.name, photo: v.photo, provider: v.anonymous ? ("anonymous" as const) : ("google" as const), admin: v.admin, lastSeen: now };
    if (snap.exists) tx.update(ref, base);
    else tx.set(ref, { ...base, banned: false, plays: 0, createdAt: now } satisfies UserDoc);
  });
}

/** Calendar day in Korea, e.g. "20261201". Tickets reset at midnight KST. */
export function kstDay(ms = Date.now()): string {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10).replaceAll("-", "");
}

export function dailyLimit(v: Viewer): number {
  if (v.admin) return Infinity;
  return v.anonymous ? DAILY_LIMIT.guest : DAILY_LIMIT.google;
}

export async function ticketsUsed(uid: string): Promise<number> {
  const snap = await db().collection("quota").doc(`${uid}_${kstDay()}`).get();
  return (snap.get("count") as number | undefined) ?? 0;
}

/**
 * Uses one submission ticket for this doodle. Judge and transform both call this for the same doodle,
 * and retries reuse it, so one drawing costs one ticket.
 */
export async function spendTicket(v: Viewer, doodleHash: string): Promise<void> {
  const limit = dailyLimit(v);
  const ref = db().collection("quota").doc(`${v.uid}_${kstDay()}`);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const hashes = (snap.get("hashes") as string[] | undefined) ?? [];
    if (hashes.includes(doodleHash)) return;
    const count = (snap.get("count") as number | undefined) ?? 0;
    if (count >= limit) {
      throw new HttpError(
        429,
        v.anonymous ? `오늘 출품권 ${limit}장을 다 썼어요. 구글로 로그인하면 하루 ${DAILY_LIMIT.google}판까지 할 수 있어요.` : `오늘 출품권 ${limit}장을 다 썼어요. 내일 다시 만나요!`,
      );
    }
    tx.set(ref, { uid: v.uid, day: kstDay(), count: count + 1, hashes: [...hashes, doodleHash].slice(-20) }, { merge: true });
  });
}

/**
 * A guest who signs in with a Google account that already exists gets a new uid.
 * Their guest records move over to that account so nothing is lost.
 */
export async function mergeGuestInto(guestToken: string, target: Viewer): Promise<number> {
  const t = await adminAuth()
    .verifyIdToken(guestToken)
    .catch(() => null);
  if (!t || (t.firebase?.identities?.["google.com"] as unknown[] | undefined)?.length || t.uid === target.uid) return 0;
  const from = t.uid;
  const store = db();
  let moved = 0;
  for (const [col, field] of [
    ["plays", "uid"],
    ["arts", "ownerUid"],
    ["rescue", "ownerUid"],
  ] as const) {
    const snap = await store.collection(col).where(field, "==", from).get();
    for (const d of snap.docs) {
      await d.ref.update({ [field]: target.uid });
      if (col === "plays") moved++;
    }
  }
  if (moved) await store.collection("users").doc(target.uid).set({ plays: FieldValue.increment(moved) }, { merge: true });
  await store.collection("users").doc(from).delete();
  await adminAuth()
    .deleteUser(from)
    .catch(() => undefined);
  return moved;
}
