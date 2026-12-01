"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useAccount } from "@/lib/account";
import { formatPrice } from "@/lib/auction";
import type { RescueItem } from "@/lib/records";
import type { Artwork } from "@/lib/store";
import { getStyle } from "@/lib/styles";
import { Avatar } from "./AccountNav";

type Stats = {
  users: { google: number; guests: number };
  plays: { total: number; sold: number; today: number; perDay: { day: string; plays: number }[] };
  arts: { total: number; hidden: number; rescued: number };
  rescueWaiting: number;
  best: { title: string; artist: string; price: number; styleId: string } | null;
  perStyle: { id: string; name: string; plays: number }[];
};
type UserRow = { uid: string; name: string; photo: string | null; provider: "anonymous" | "google"; admin: boolean; banned: boolean; plays: number; lastSeen: number };
type CommentRow = { id: string; artId: string; name: string; photo: string | null; text: string; createdAt: number };

const TABS = [
  ["stats", "통계"],
  ["arts", "작품"],
  ["rescue", "유찰 창고"],
  ["comments", "방명록"],
  ["users", "사용자"],
] as const;
type Tab = (typeof TABS)[number][0];

const date = (ms: number) => new Date(ms).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

export function AdminDashboard() {
  const { ready, user } = useAccount();
  const [tab, setTab] = useState<Tab>("stats");

  if (!ready) return <div className="h-64 animate-pulse rounded-3xl bg-surface" />;
  if (!user?.admin)
    return (
      <div className="soft mx-auto mt-12 max-w-md rounded-[28px] bg-card px-6 py-14 text-center">
        <p className="text-xl font-black">관리자만 볼 수 있어요</p>
        <p className="mt-2 text-sm text-muted">관리자 계정으로 구글 로그인해 주세요.</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-primary px-6 py-3.5 font-semibold text-white">
          처음으로
        </Link>
      </div>
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          관리자 <span className="text-primary">대시보드</span>
        </h1>
        <div className="flex max-w-full overflow-x-auto rounded-full bg-surface p-1 text-sm font-semibold whitespace-nowrap [scrollbar-width:none]" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-3.5 py-1.5 sm:px-4 ${tab === k ? "bg-primary text-white" : "text-ink/60 hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6">
        {tab === "stats" && <StatsTab />}
        {tab === "arts" && <ArtsTab />}
        {tab === "rescue" && <RescueTab />}
        {tab === "comments" && <CommentsTab />}
        {tab === "users" && <UsersTab myUid={user.uid} />}
      </div>
    </>
  );
}

function useLoad<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<T>(url)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [url]);
  useEffect(load, [load]);
  return { data, error, reload: load, setData };
}

function Loading({ error }: { error: string }) {
  return error ? <p className="py-10 text-center text-sm text-accent">{error}</p> : <div className="h-48 animate-pulse rounded-3xl bg-surface" />;
}

function StatsTab() {
  const { data: s, error } = useLoad<Stats>("/api/admin/stats");
  if (!s) return <Loading error={error} />;
  const maxStyle = Math.max(1, ...s.perStyle.map((p) => p.plays));
  const maxDay = Math.max(1, ...s.plays.perDay.map((p) => p.plays));
  const yesterday = s.plays.perDay.at(-2)?.plays ?? 0;
  const diff = s.plays.today - yesterday;
  const cards = [
    ["구글 가입자", s.users.google.toLocaleString("ko-KR"), `임시 계정 ${s.users.guests.toLocaleString("ko-KR")}`],
    ["오늘 출품", s.plays.today.toLocaleString("ko-KR"), `어제보다 ${diff >= 0 ? "+" : ""}${diff}`],
    ["누적 출품", s.plays.total.toLocaleString("ko-KR"), `낙찰률 ${s.plays.total ? Math.round((s.plays.sold / s.plays.total) * 100) : 0}%`],
    ["전시 작품", s.arts.total.toLocaleString("ko-KR"), `숨김 ${s.arts.hidden} · 구제작 ${s.arts.rescued} · 창고 ${s.rescueWaiting}`],
    ["최고 낙찰가", s.best ? formatPrice(s.best.price) : "-", s.best ? `${s.best.title} · ${s.best.artist}` : ""],
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map(([label, value, sub], i) => (
          <div key={label} className="soft rounded-2xl bg-card p-4">
            <p className="eyebrow">{label}</p>
            <p className={`mt-1 truncate text-3xl font-semibold tabular-nums ${i === 4 ? "text-primary" : ""}`}>{value}</p>
            <p className="truncate text-xs text-muted">{sub}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="soft rounded-3xl bg-card p-5">
          <p className="font-black">화풍별 출품</p>
          <ul className="mt-3 space-y-2 text-sm">
            {s.perStyle.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="w-16 shrink-0">{p.name}</span>
                <span className="h-3 rounded-full bg-primary" style={{ width: `${(p.plays / maxStyle) * 70}%`, opacity: 0.4 + 0.6 * (p.plays / maxStyle) }} />
                <span className="text-muted tabular-nums">{p.plays}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="soft rounded-3xl bg-card p-5">
          <p className="font-black">최근 7일 출품</p>
          <div className="mt-4 flex h-40 items-end gap-2">
            {s.plays.perDay.map((d, i) => (
              <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold tabular-nums">{d.plays}</span>
                <span className={`w-full rounded-t-lg ${i === 6 ? "bg-primary" : "bg-sky"}`} style={{ height: `${Math.max(2, (d.plays / maxDay) * 100)}%` }} />
                <span className="text-[11px] text-muted">{Number(d.day.slice(6))}일</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function ArtsTab() {
  const { data, error, setData } = useLoad<{ arts: Artwork[] }>("/api/admin/arts");
  const [busy, setBusy] = useState("");
  if (!data) return <Loading error={error} />;
  const act = async (a: Artwork, action: "hide" | "show" | "delete") => {
    if (action === "delete" && !confirm(`‘${a.title}’을 삭제할까요? 그림·좋아요·방명록까지 지워지고 되돌릴 수 없어요.`)) return;
    setBusy(a.id);
    try {
      await api(`/api/admin/arts/${a.id}`, { body: { action } });
      setData({ arts: action === "delete" ? data.arts.filter((x) => x.id !== a.id) : data.arts.map((x) => (x.id === a.id ? { ...x, hidden: action === "hide" } : x)) });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="soft rounded-3xl bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-black">전시 작품 {data.arts.length}점</p>
        <p className="text-xs text-muted">숨기면 전시관에서만 내려가고, 삭제는 그림까지 지워요</p>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {data.arts.map((a) => (
          <li key={a.id} className={`flex items-center gap-3 py-2.5 ${a.hidden ? "opacity-60" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our image route */}
            <img src={`/api/art/${a.id}/painting`} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-semibold">
                {a.title}
                {a.hidden && <span className="ml-1.5 rounded-full bg-ink px-1.5 py-0.5 text-[10px] text-white">숨김</span>}
                {a.rescued && <span className="ml-1.5 rounded-full bg-mint px-1.5 py-0.5 text-[10px]">구제작</span>}
              </p>
              <p className="truncate text-xs text-muted">
                {a.artist} · {getStyle(a.styleId)?.name} · {formatPrice(a.price)}원 · ♥{a.likes ?? 0} · 💬{a.comments ?? 0} · {date(a.createdAt)}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5 text-xs font-semibold">
              <button type="button" disabled={busy === a.id} onClick={() => act(a, a.hidden ? "show" : "hide")} className="rounded-full border border-ink px-3 py-1.5 disabled:opacity-40">
                {a.hidden ? "다시 걸기" : "숨기기"}
              </button>
              <button type="button" disabled={busy === a.id} onClick={() => act(a, "delete")} className="rounded-full bg-accent px-3 py-1.5 text-white disabled:opacity-40">
                삭제
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RescueTab() {
  const { data, error, setData } = useLoad<{ items: RescueItem[] }>("/api/admin/rescue");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<Record<string, number>>({});
  if (!data) return <Loading error={error} />;
  const act = async (item: RescueItem, action: "rescue" | "delete") => {
    const ask =
      action === "rescue"
        ? `‘${item.title}’을 표 없이 바로 구제할까요? 자선 경매로 낙찰돼 ‘구제작’으로 전시관에 걸려요.`
        : `‘${item.title}’을 삭제할까요? 그림과 구제 표까지 지워지고 되돌릴 수 없어요.`;
    if (!confirm(ask)) return;
    setBusy(item.id);
    try {
      const r = await api<{ price?: number }>(`/api/admin/rescue/${item.id}`, { body: { action } });
      if (action === "rescue") setDone((m) => ({ ...m, [item.id]: r.price ?? 0 }));
      else setData({ items: data.items.filter((x) => x.id !== item.id) });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="soft rounded-3xl bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-black">유찰 창고 {data.items.length}점</p>
        <p className="text-xs text-muted">구제 3표가 모이면 자동으로 전시관에 걸려요. ‘바로 구제’는 표 없이 걸어요.</p>
      </div>
      {data.items.length === 0 && <p className="mt-3 text-sm text-muted">창고가 비어 있어요. 유찰된 작품이 들어오면 여기에 보여요.</p>}
      <ul className="mt-3 divide-y divide-line">
        {data.items.map((item) => {
          const price = done[item.id];
          return (
            <li key={item.id} className="flex items-center gap-3 py-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- served by our image route */}
              <img src={`/api/art/${item.id}/painting`} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{item.title}</p>
                <p className="truncate text-xs text-muted">
                  {item.artist} · {getStyle(item.styleId)?.name} · 감정 {item.total}점{item.shill === "lost" ? " · 바람잡이 들통" : ""} · {date(item.createdAt)}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums">구제 {item.votes}/3</span>
              {price !== undefined ? (
                <Link href={`/gallery?art=${item.id}`} className="shrink-0 rounded-full bg-mint px-3 py-1.5 text-xs font-semibold">
                  {formatPrice(price)}원에 구제됨 →
                </Link>
              ) : (
                <div className="flex shrink-0 gap-1.5 text-xs font-semibold">
                  <button type="button" disabled={busy === item.id} onClick={() => act(item, "rescue")} className="rounded-full bg-mint px-3 py-1.5 disabled:opacity-40">
                    바로 구제
                  </button>
                  <button type="button" disabled={busy === item.id} onClick={() => act(item, "delete")} className="rounded-full bg-accent px-3 py-1.5 text-white disabled:opacity-40">
                    삭제
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CommentsTab() {
  const { data, error, setData } = useLoad<{ comments: CommentRow[] }>("/api/admin/comments");
  if (!data) return <Loading error={error} />;
  const remove = async (c: CommentRow) => {
    if (!confirm(`“${c.text}”을 지울까요?`)) return;
    try {
      await api(`/api/comments/${c.id}`, { method: "DELETE" });
      setData({ comments: data.comments.filter((x) => x.id !== c.id) });
    } catch (e) {
      alert((e as Error).message);
    }
  };
  return (
    <div className="soft rounded-3xl bg-card p-5">
      <p className="font-black">최근 방명록</p>
      {data.comments.length === 0 && <p className="mt-3 text-sm text-muted">아직 방명록이 없어요.</p>}
      <ul className="mt-3 divide-y divide-line">
        {data.comments.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
            <Avatar name={c.name} photo={c.photo} />
            <p className="min-w-0 flex-1">
              <b>{c.name}</b> <span className="text-xs text-muted">· {date(c.createdAt)} · </span>
              <Link href={`/gallery?art=${c.artId}`} className="text-xs text-primary hover:underline">
                작품 보기
              </Link>
              <br />
              {c.text}
            </p>
            <button type="button" onClick={() => remove(c)} className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-white">
              삭제
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function UsersTab({ myUid }: { myUid: string }) {
  const { data, error, setData } = useLoad<{ users: UserRow[] }>("/api/admin/users");
  const [showGuests, setShowGuests] = useState(false);
  if (!data) return <Loading error={error} />;
  const toggle = async (u: UserRow) => {
    if (!u.banned && !confirm(`${u.name} 계정의 출품·좋아요·방명록을 막을까요?`)) return;
    try {
      await api(`/api/admin/users/${u.uid}`, { body: { banned: !u.banned } });
      setData({ users: data.users.map((x) => (x.uid === u.uid ? { ...x, banned: !u.banned } : x)) });
    } catch (e) {
      alert((e as Error).message);
    }
  };
  const list = data.users.filter((u) => showGuests || u.provider === "google");
  return (
    <div className="soft rounded-3xl bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="font-black">사용자 {list.length}명</p>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <input type="checkbox" checked={showGuests} onChange={(e) => setShowGuests(e.target.checked)} />
          임시 계정도 보기
        </label>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {list.map((u) => (
          <li key={u.uid} className="flex items-center gap-3 py-2.5 text-sm">
            <Avatar name={u.name} photo={u.photo} />
            <p className="min-w-0 flex-1">
              <b>{u.name}</b>
              {u.admin && <span className="ml-1.5 rounded-full bg-ink px-1.5 py-0.5 text-[10px] text-white">관리자</span>}
              {u.banned && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">차단됨</span>}
              <br />
              <span className="text-xs text-muted">
                {u.provider === "google" ? "구글" : "임시"} · 출품 {u.plays ?? 0} · 최근 {date(u.lastSeen)}
              </span>
            </p>
            {u.uid !== myUid && (
              <button type="button" onClick={() => toggle(u)} className="shrink-0 rounded-full border border-ink px-3 py-1.5 text-xs font-semibold">
                {u.banned ? "차단 풀기" : "출품 금지"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
