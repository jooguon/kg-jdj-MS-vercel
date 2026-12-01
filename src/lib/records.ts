import "server-only";
import { FieldValue, type Query, type Transaction } from "firebase-admin/firestore";
import { roundPrice } from "./auction";
import { BIDDERS } from "./bidders";
import { db } from "./firebaseAdmin";
import { HttpError } from "./server";
import type { Artwork, ImageKind } from "./store";
import { ART_STYLES } from "./styles";
import type { Ticket } from "./ticket";
import { kstDay, type UserDoc, type Viewer } from "./accounts";

/** One auction, sold or not. Kept for "내 경매 기록" and admin stats. */
export type Play = {
  id: string;
  uid: string;
  artist: string;
  title: string;
  word: string;
  styleId: string;
  total: number;
  price: number;
  winner: string;
  comment: string;
  shill: "won" | "lost" | null;
  createdAt: number;
  day: string;
  /** "gallery": hanging in the gallery, "rescue": waiting in the unsold storeroom, null: not kept */
  placed: "gallery" | "rescue" | null;
  rescued?: boolean;
};

/** An unsold work waiting for rescue votes. */
export type RescueItem = Omit<Artwork, "price" | "winner"> & { votes: number; shill: "won" | "lost" | null };

export const RESCUE_VOTES = 3;

export type Comment = { id: string; artId: string; uid: string; name: string; photo: string | null; text: string; createdAt: number };

const plays = () => db().collection("plays");
const arts = () => db().collection("arts");
const rescue = () => db().collection("rescue");

function saveImages(id: string, images: Record<ImageKind, Buffer>) {
  const batch = db().batch();
  for (const kind of ["painting", "doodle"] as const) batch.set(db().collection("artImages").doc(`${id}_${kind}`), { data: images[kind] });
  return batch.commit();
}

/**
 * Called when an auction ends. Records the play, then hangs a sold work in the gallery
 * or moves an unsold one to the rescue storeroom. Safe to call again for the same ticket.
 */
export async function finishPlay(v: Viewer, t: Ticket, artist: string, images: Record<ImageKind, Buffer> | null) {
  const now = Date.now();
  const sold = t.price > 0;
  const keep = t.exhibitable && t.total > 0 && images;
  const placed: Play["placed"] = keep ? (sold ? "gallery" : "rescue") : null;

  const ref = plays().doc(t.n);
  const play: Play = {
    id: t.n,
    uid: v.uid,
    artist,
    title: t.title,
    word: t.word,
    styleId: t.styleId,
    total: t.total,
    price: t.price,
    winner: t.winner,
    comment: t.comment,
    shill: t.shill ?? null,
    createdAt: now,
    day: kstDay(now),
    placed,
  };
  try {
    await ref.create(play);
  } catch (err) {
    if ((err as { code?: number }).code !== 6) throw err;
    // Already recorded: a retry. Report where it went.
    const prev = (await ref.get()).data() as Play;
    return { placed: prev.placed, id: t.n, again: true };
  }
  await db()
    .collection("users")
    .doc(v.uid)
    .set({ plays: FieldValue.increment(1) }, { merge: true });

  if (!placed || !images) return { placed, id: t.n, again: false };
  await saveImages(t.n, images);
  const common = { id: t.n, artist, title: t.title, word: t.word, styleId: t.styleId, total: t.total, comment: t.comment, createdAt: now, ownerUid: v.uid };
  if (placed === "gallery") {
    await arts().doc(t.n).set({ ...common, price: t.price, winner: t.winner, likes: 0, comments: 0 } satisfies Artwork);
  } else {
    await rescue().doc(t.n).set({ ...common, votes: 0, shill: t.shill ?? null } satisfies RescueItem);
  }
  return { placed, id: t.n, again: false };
}

export async function myPlays(uid: string) {
  const snap = await plays().where("uid", "==", uid).limit(300).get();
  const list = snap.docs.map((d) => d.data() as Play).sort((a, b) => b.createdAt - a.createdAt);
  // Likes and guestbook counts for works still hanging
  const hanging = list.filter((p) => p.placed === "gallery");
  const artDocs = hanging.length ? await db().getAll(...hanging.map((p) => arts().doc(p.id))) : [];
  const social = new Map(artDocs.filter((d) => d.exists).map((d) => [d.id, { likes: (d.get("likes") as number) ?? 0, comments: (d.get("comments") as number) ?? 0, hidden: d.get("hidden") === true }]));
  const waiting = list.filter((p) => p.placed === "rescue");
  const rescueDocs = waiting.length ? await db().getAll(...waiting.map((p) => rescue().doc(p.id))) : [];
  const votes = new Map(rescueDocs.filter((d) => d.exists).map((d) => [d.id, (d.get("votes") as number) ?? 0]));
  return list.map((p) => ({ ...p, ...(social.get(p.id) ?? {}), votes: votes.get(p.id) }));
}

// ---------- likes ----------

export async function toggleLike(v: Viewer, artId: string) {
  const art = arts().doc(artId);
  const like = db().collection("likes").doc(`${artId}_${v.uid}`);
  return db().runTransaction(async (tx) => {
    const [a, l] = await Promise.all([tx.get(art), tx.get(like)]);
    if (!a.exists || a.get("hidden")) throw new HttpError(404, "작품을 찾을 수 없어요.");
    const likes = (a.get("likes") as number | undefined) ?? 0;
    if (l.exists) {
      tx.delete(like);
      tx.update(art, { likes: Math.max(0, likes - 1) });
      return { liked: false, likes: Math.max(0, likes - 1) };
    }
    tx.set(like, { artId, uid: v.uid, createdAt: Date.now() });
    tx.update(art, { likes: likes + 1 });
    return { liked: true, likes: likes + 1 };
  });
}

export async function social(artId: string, viewer: Viewer | null) {
  const [art, liked, list] = await Promise.all([
    arts().doc(artId).get(),
    viewer ? db().collection("likes").doc(`${artId}_${viewer.uid}`).get() : null,
    db().collection("comments").where("artId", "==", artId).limit(200).get(),
  ]);
  const comments = list.docs.map((d) => d.data() as Comment).sort((a, b) => b.createdAt - a.createdAt);
  return { likes: (art.get("likes") as number | undefined) ?? 0, liked: !!liked?.exists, comments };
}

// ---------- guestbook ----------

export const COMMENT_MAX = 40;

export async function addComment(v: Viewer, artId: string, text: string): Promise<Comment> {
  const art = arts().doc(artId);
  const ref = db().collection("comments").doc();
  const comment: Comment = { id: ref.id, artId, uid: v.uid, name: v.name, photo: v.photo, text, createdAt: Date.now() };
  await db().runTransaction(async (tx) => {
    const a = await tx.get(art);
    if (!a.exists || a.get("hidden")) throw new HttpError(404, "작품을 찾을 수 없어요.");
    tx.set(ref, comment);
    tx.update(art, { comments: FieldValue.increment(1) });
  });
  return comment;
}

export async function deleteComment(v: Viewer, id: string) {
  const ref = db().collection("comments").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return;
  const c = snap.data() as Comment;
  if (c.uid !== v.uid && !v.admin) throw new HttpError(403, "내가 쓴 글만 지울 수 있어요.");
  await ref.delete();
  await arts()
    .doc(c.artId)
    .update({ comments: FieldValue.increment(-1) })
    .catch(() => undefined);
}

export async function recentComments(limit = 60): Promise<Comment[]> {
  const snap = await db().collection("comments").orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map((d) => d.data() as Comment);
}

// ---------- rescue ----------

export async function rescueList(): Promise<RescueItem[]> {
  const snap = await rescue().orderBy("createdAt", "desc").limit(200).get();
  return snap.docs.map((d) => d.data() as RescueItem);
}

/**
 * One Google account, one vote per work, never your own. At RESCUE_VOTES the work is sold at a
 * charity auction and hung in the gallery with a "구제작" badge.
 */
export async function voteRescue(v: Viewer, id: string) {
  const item = rescue().doc(id);
  const vote = db().collection("rescueVotes").doc(`${id}_${v.uid}`);
  return db().runTransaction(async (tx) => {
    const [r, already] = await Promise.all([tx.get(item), tx.get(vote)]);
    if (!r.exists) throw new HttpError(404, "이미 구제됐거나 사라진 작품이에요.");
    const data = r.data() as RescueItem;
    if (data.ownerUid === v.uid) throw new HttpError(400, "내 작품에는 투표할 수 없어요. 친구에게 구제를 부탁해 보세요!");
    if (already.exists) throw new HttpError(400, "이미 구제 투표를 했어요.");
    const votes = data.votes + 1;
    tx.set(vote, { rescueId: id, uid: v.uid, createdAt: Date.now() });
    if (votes < RESCUE_VOTES) {
      tx.update(item, { votes });
      return { votes, rescued: false as const };
    }
    return { votes, rescued: true as const, price: charitySale(tx, data, votes) };
  });
}

/** Sells a storeroom work at a charity auction and hangs it in the gallery. Returns the price. */
function charitySale(tx: Transaction, data: RescueItem, votes: number): number {
  // Modest, but not nothing.
  const price = roundPrice(100_000 * Math.max(votes, RESCUE_VOTES) * (1 + Math.random() * 3));
  const winner = BIDDERS[Math.floor(Math.random() * BIDDERS.length)].id;
  const rest: Omit<RescueItem, "votes" | "shill"> = { ...data };
  delete (rest as Partial<RescueItem>).votes;
  delete (rest as Partial<RescueItem>).shill;
  tx.set(arts().doc(data.id), { ...rest, price, winner, likes: 0, comments: 0, rescued: true, createdAt: Date.now() } satisfies Artwork);
  tx.delete(rescue().doc(data.id));
  tx.update(plays().doc(data.id), { placed: "gallery", rescued: true, price, winner });
  return price;
}

/** Admin: rescue straight away, without waiting for votes. */
export async function adminRescue(id: string) {
  return db().runTransaction(async (tx) => {
    const r = await tx.get(rescue().doc(id));
    if (!r.exists) throw new HttpError(404, "이미 구제됐거나 사라진 작품이에요.");
    const data = r.data() as RescueItem;
    return { price: charitySale(tx, data, data.votes) };
  });
}

// ---------- admin ----------

export async function adminArts(): Promise<Artwork[]> {
  const snap = await arts().orderBy("createdAt", "desc").limit(300).get();
  return snap.docs.map((d) => d.data() as Artwork);
}

export async function setHidden(id: string, hidden: boolean) {
  await arts().doc(id).update({ hidden });
}

/** Removes a gallery or storeroom work with its images, likes, guestbook and rescue votes. The play record stays (marked not kept). */
export async function deleteArt(id: string) {
  const store = db();
  const [likes, comments, votes] = await Promise.all([
    store.collection("likes").where("artId", "==", id).get(),
    store.collection("comments").where("artId", "==", id).get(),
    store.collection("rescueVotes").where("rescueId", "==", id).get(),
  ]);
  const refs = [
    arts().doc(id),
    rescue().doc(id),
    store.collection("artImages").doc(`${id}_painting`),
    store.collection("artImages").doc(`${id}_doodle`),
    ...[likes, comments, votes].flatMap((q) => q.docs.map((d) => d.ref)),
  ];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = store.batch();
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  await plays()
    .doc(id)
    .update({ placed: null })
    .catch(() => undefined);
}

export async function adminUsers(): Promise<UserDoc[]> {
  const snap = await db().collection("users").orderBy("lastSeen", "desc").limit(300).get();
  return snap.docs.map((d) => d.data() as UserDoc);
}

export async function setBanned(uid: string, banned: boolean) {
  await db().collection("users").doc(uid).set({ banned }, { merge: true });
}

const count = async (q: Query) => (await q.count().get()).data().count;

export async function stats() {
  const store = db();
  const today = kstDay();
  const days = Array.from({ length: 7 }, (_, i) => kstDay(Date.now() - (6 - i) * 86_400_000));
  const [google, guests, totalPlays, soldPlays, artCount, hiddenCount, rescueCount, rescuedCount, top, perDay, perStyle] = await Promise.all([
    count(store.collection("users").where("provider", "==", "google")),
    count(store.collection("users").where("provider", "==", "anonymous")),
    count(plays()),
    count(plays().where("price", ">", 0)),
    count(arts()),
    count(arts().where("hidden", "==", true)),
    count(rescue()),
    count(arts().where("rescued", "==", true)),
    arts().orderBy("price", "desc").limit(1).get(),
    Promise.all(days.map(async (day) => ({ day, plays: await count(plays().where("day", "==", day)) }))),
    Promise.all(ART_STYLES.map(async (s) => ({ id: s.id, name: s.name, plays: await count(plays().where("styleId", "==", s.id)) }))),
  ]);
  const best = top.docs[0]?.data() as Artwork | undefined;
  return {
    users: { google, guests },
    plays: { total: totalPlays, sold: soldPlays, today: perDay.find((d) => d.day === today)?.plays ?? 0, perDay },
    arts: { total: artCount, hidden: hiddenCount, rescued: rescuedCount },
    rescueWaiting: rescueCount,
    best: best ? { title: best.title, artist: best.artist, price: best.price, styleId: best.styleId } : null,
    perStyle: perStyle.sort((a, b) => b.plays - a.plays),
  };
}
