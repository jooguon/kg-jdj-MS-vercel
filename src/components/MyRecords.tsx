"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ACCOUNTS, api, signInWithGoogle, signOut, useAccount } from "@/lib/account";
import { formatPrice } from "@/lib/auction";
import { getStyle } from "@/lib/styles";
import { Avatar, GoogleMark } from "./AccountNav";

type MyPlay = {
  id: string;
  title: string;
  word: string;
  styleId: string;
  price: number;
  shill: "won" | "lost" | null;
  createdAt: number;
  placed: "gallery" | "rescue" | null;
  rescued?: boolean;
  likes?: number;
  comments?: number;
  hidden?: boolean;
  votes?: number;
};

const when = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return d.toDateString() === today.toDateString() ? `오늘 ${time}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
};

export function MyRecords() {
  const { ready, user, busy } = useAccount();
  const [plays, setPlays] = useState<MyPlay[] | null>(null);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"new" | "price">("new");
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    api<{ plays: MyPlay[] }>("/api/me/plays")
      .then((r) => alive && setPlays(r.plays))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [uid]);

  if (!ACCOUNTS) return <Notice title="준비 중이에요" body="내 경매 기록은 곧 열려요." />;
  if (!ready || !user) return <Skeleton />;

  const list = plays ?? [];
  const sold = list.filter((p) => p.price > 0);
  const total = sold.reduce((s, p) => s + p.price, 0);
  const likes = list.reduce((s, p) => s + (p.likes ?? 0), 0);
  const sorted = [...list].sort((a, b) => (sort === "price" ? b.price - a.price : b.createdAt - a.createdAt));

  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar name={user.name} photo={user.photo} className="size-16 text-2xl" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-black tracking-tight sm:text-3xl">{user.anonymous ? "내 경매 기록" : `${user.name}님의 기록`}</h1>
          <p className="text-sm text-muted">{user.anonymous ? "임시 계정 · 이 브라우저에만 저장돼요" : "구글 계정 연결됨"}</p>
        </div>
        {!user.anonymous && (
          <button type="button" onClick={() => signOut()} className="shrink-0 rounded-full bg-surface px-3.5 py-2 text-[13px] font-semibold text-muted hover:text-ink">
            로그아웃
          </button>
        )}
      </div>

      {user.anonymous && (
        <div className="mt-6 flex flex-col gap-3 rounded-3xl border-2 border-ink bg-card p-5 shadow-[4px_4px_0_var(--ink)] sm:flex-row sm:items-center">
          <p className="flex-1 text-sm leading-relaxed">
            <b className="text-base">구글로 로그인하면 기록을 지킬 수 있어요.</b>
            <br />
            <span className="text-muted">지금까지 기록이 그대로 옮겨지고, 출품권도 하루 10판으로 늘어나요.</span>
          </p>
          <button type="button" onClick={() => signInWithGoogle()} disabled={busy} className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-white disabled:opacity-50">
            <span className="flex size-6 items-center justify-center rounded-full bg-white">
              <GoogleMark />
            </span>
            구글로 로그인
          </button>
        </div>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["출품", `${list.length}`, "판", "var(--sky)"],
          ["낙찰률", list.length ? `${Math.round((sold.length / list.length) * 100)}` : "0", "%", "var(--pink)"],
          ["총 낙찰액", total ? formatPrice(total) : "0", total ? "원" : "", "var(--yellow)"],
          ["받은 ♥", `${likes}`, "", "var(--mint)"],
        ].map(([label, value, unit, color]) => (
          <div key={label} className="rounded-2xl px-3 py-3" style={{ backgroundColor: color }}>
            <dt className="eyebrow text-ink/60">{label}</dt>
            <dd className="mt-1 truncate text-xl font-semibold tabular-nums sm:text-2xl">
              {value}
              <span className="text-sm text-ink/50">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex items-baseline justify-between">
        <h2 className="text-lg font-black">모든 경매</h2>
        <div className="flex gap-1 text-xs font-semibold">
          {(
            [
              ["new", "최신순"],
              ["price", "낙찰가순"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setSort(k)} className={`rounded-full px-2.5 py-1 ${sort === k ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="mt-6 text-center text-sm text-accent">{error}</p>
      ) : plays === null ? (
        <Skeleton rows />
      ) : list.length === 0 ? (
        <Notice title="아직 경매 기록이 없어요" body="첫 작품을 출품하면 여기에 차곡차곡 쌓여요." />
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {sorted.map((p) => (
            <li key={p.id}>
              <Row play={p} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">전시 부적합작과 빈 캔버스는 그림 없이 기록만 남아요.</p>
    </>
  );
}

function Row({ play: p }: { play: MyPlay }) {
  const sold = p.price > 0;
  const href = p.placed === "gallery" && !p.hidden ? `/gallery?art=${p.id}` : p.placed === "rescue" ? `/rescue?art=${p.id}` : undefined;
  const body = (
    <div className={`flex items-center gap-3 py-3 ${href ? "transition hover:bg-surface/60" : ""}`}>
      {p.placed ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by our image route
        <img src={`/api/art/${p.id}/painting`} alt="" loading="lazy" className="size-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-surface text-xl" aria-hidden>
          🖼
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{p.title}</p>
        <p className="truncate text-xs text-muted">
          {p.word} · {getStyle(p.styleId)?.name ?? "회화"} · {when(p.createdAt)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`font-semibold tabular-nums ${sold ? "text-primary" : "text-muted"}`}>{sold ? formatPrice(p.price) : "유찰"}</p>
        <Badge play={p} />
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Badge({ play: p }: { play: MyPlay }) {
  const cls = "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold";
  if (p.placed === "gallery" && p.hidden) return <span className={`${cls} bg-surface text-muted`}>관리자가 내림</span>;
  if (p.placed === "gallery")
    return (
      <span className={`${cls} ${p.rescued ? "bg-mint/40" : "bg-pink/30"}`}>
        {p.rescued ? "구제작" : "전시 중"} · ♥ {p.likes ?? 0} · 💬 {p.comments ?? 0}
      </span>
    );
  if (p.placed === "rescue") return <span className={`${cls} bg-sky/40`}>유찰 창고 · 구제 {p.votes ?? 0}/3</span>;
  if (p.shill === "lost") return <span className="text-[11px] text-muted">바람잡이 들통</span>;
  return null;
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="soft mx-auto mt-8 flex max-w-md flex-col items-center rounded-[28px] bg-card px-6 py-12 text-center">
      <p className="text-xl font-black">{title}</p>
      <p className="mt-2 text-sm text-muted">{body}</p>
      <Link href="/" className="mt-6 rounded-full bg-primary px-6 py-3.5 font-semibold text-white">
        작품 출품하러 가기
      </Link>
    </div>
  );
}

function Skeleton({ rows = false }: { rows?: boolean }) {
  return (
    <div className="mt-6 animate-pulse space-y-3">
      {!rows && <div className="h-16 w-64 rounded-2xl bg-surface" />}
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-16 rounded-2xl bg-surface" />
      ))}
    </div>
  );
}
