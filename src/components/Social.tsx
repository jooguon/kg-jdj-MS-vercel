"use client";

import { useEffect, useState } from "react";
import { api, signInWithGoogle, useAccount } from "@/lib/account";
import { Avatar } from "./AccountNav";

type Comment = { id: string; uid: string; name: string; photo: string | null; text: string; createdAt: number };

const MAX = 40;

function ago(ms: number) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}

/** Heart button and guestbook for a gallery work. Reading is open to all; writing needs Google. */
export function Social({ artId, initialLikes, onLikes }: { artId: string; initialLikes: number; onLikes: (n: number) => void }) {
  const { user } = useAccount();
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "like" | "post">("");
  const [error, setError] = useState("");
  const uid = user?.uid;

  useEffect(() => {
    let alive = true;
    api<{ likes: number; liked: boolean; comments: Comment[] }>(`/api/arts/${artId}/social`)
      .then((r) => {
        if (!alive) return;
        setLikes(r.likes);
        setLiked(r.liked);
        setComments(r.comments);
      })
      .catch(() => alive && setComments([]));
    return () => {
      alive = false;
    };
  }, [artId, uid]);

  const ensureGoogle = async () => (user && !user.anonymous ? true : signInWithGoogle());

  const like = async () => {
    setError("");
    setBusy("like");
    try {
      if (!(await ensureGoogle())) return;
      const r = await api<{ likes: number; liked: boolean }>(`/api/arts/${artId}/like`, { body: {} });
      setLikes(r.likes);
      setLiked(r.liked);
      onLikes(r.likes);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const post = async () => {
    const t = text.trim();
    if (!t) return;
    setError("");
    setBusy("post");
    try {
      if (!(await ensureGoogle())) return;
      const c = await api<Comment>(`/api/arts/${artId}/comments`, { body: { text: t } });
      setComments((list) => [c, ...(list ?? [])]);
      setText("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (id: string) => {
    if (!confirm("이 한줄평을 지울까요?")) return;
    try {
      await api(`/api/comments/${id}`, { method: "DELETE" });
      setComments((list) => list?.filter((c) => c.id !== id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={like}
        disabled={busy === "like"}
        aria-pressed={liked}
        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[15px] font-semibold transition hover:-translate-y-0.5 ${liked ? "bg-pink" : "border-2 border-ink bg-card"}`}
      >
        <span aria-hidden>{liked ? "♥" : "♡"}</span> 좋아요 <b className="tabular-nums">{likes}</b>
      </button>

      <div className="mt-4 rounded-3xl bg-surface p-4">
        <p className="font-black">
          방명록 <span className="text-muted">{comments?.length ?? ""}</span>
        </p>
        <form
          className="mt-3 flex items-center gap-2 rounded-full border-2 border-ink bg-card p-1 pl-4"
          onSubmit={(e) => {
            e.preventDefault();
            post();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX}
            placeholder={user && !user.anonymous ? `한줄평을 남겨 주세요 (${MAX}자)` : "구글 로그인 후 한줄평을 남길 수 있어요"}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none placeholder:text-muted"
            aria-label="한줄평"
          />
          <button type="submit" disabled={busy === "post" || !text.trim()} className="shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white disabled:bg-primary/30">
            {busy === "post" ? "남기는 중…" : "남기기"}
          </button>
        </form>
        {error && <p className="mt-2 text-xs text-accent">{error}</p>}
        <ul className="mt-3 max-h-56 space-y-3 overflow-y-auto text-sm">
          {comments === null ? (
            <li className="h-8 animate-pulse rounded-xl bg-line/60" />
          ) : comments.length === 0 ? (
            <li className="text-muted">첫 한줄평을 남겨 주세요.</li>
          ) : (
            comments.map((c) => (
              <li key={c.id} className="flex gap-2.5">
                <Avatar name={c.name} photo={c.photo} />
                <p className="min-w-0 flex-1 break-words">
                  <b>{c.name}</b> <span className="text-xs text-muted">· {ago(c.createdAt)}</span>
                  {(c.uid === uid || user?.admin) && (
                    <button type="button" onClick={() => remove(c.id)} className="ml-1.5 text-xs text-muted hover:text-accent">
                      지우기
                    </button>
                  )}
                  <br />
                  {c.text}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
