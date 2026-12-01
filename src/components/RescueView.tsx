"use client";

import Link from "next/link";
import { useState } from "react";
import { api, signInWithGoogle, useAccount } from "@/lib/account";
import { formatPrice } from "@/lib/auction";
import type { RescueItem } from "@/lib/records";
import { getStyle } from "@/lib/styles";

const NEED = 3;

type Outcome = { votes: number; rescued: boolean; price?: number };

export function RescueView({ items, focusId }: { items: RescueItem[]; focusId?: string }) {
  if (!items.length)
    return (
      <div className="soft mx-auto mt-12 flex max-w-md flex-col items-center rounded-[28px] bg-card px-6 py-14 text-center">
        <span className="text-5xl" aria-hidden>
          📦
        </span>
        <p className="mt-4 text-xl font-black">창고가 비어 있어요</p>
        <p className="mt-2 text-sm font-medium text-muted">유찰된 작품이 들어오면 여기서 구제할 수 있어요.</p>
        <Link href="/gallery" className="mt-6 rounded-full bg-primary px-6 py-3.5 font-semibold text-white">
          전시관 구경하기
        </Link>
      </div>
    );
  // The work someone just sent here comes first.
  const sorted = focusId ? [...items].sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId)) : items;
  return (
    <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {sorted.map((item) => (
        <li key={item.id}>
          <Card item={item} focus={item.id === focusId} />
        </li>
      ))}
    </ul>
  );
}

function Card({ item, focus }: { item: RescueItem; focus: boolean }) {
  const { user } = useAccount();
  const [votes, setVotes] = useState(item.votes);
  const [state, setState] = useState<{ status: "idle" | "busy" } | { status: "error"; error: string } | { status: "voted" } | { status: "rescued"; price: number }>({ status: "idle" });
  const mine = user?.uid === item.ownerUid;

  const vote = async () => {
    setState({ status: "busy" });
    try {
      if (!user || user.anonymous) {
        const ok = await signInWithGoogle();
        if (!ok) return setState({ status: "idle" });
      }
      const r = await api<Outcome>(`/api/rescue/${item.id}/vote`, { body: {} });
      setVotes(r.votes);
      setState(r.rescued ? { status: "rescued", price: r.price ?? 0 } : { status: "voted" });
    } catch (e) {
      setState({ status: "error", error: (e as Error).message });
    }
  };

  const rescued = state.status === "rescued";
  return (
    <div className={`soft flex h-full flex-col overflow-hidden rounded-3xl bg-card ${focus ? "ring-4 ring-primary/50" : ""}`}>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by our image route */}
        <img src={`/api/art/${item.id}/painting`} alt={item.title} loading="lazy" className={`aspect-square w-full object-cover ${rescued ? "" : "grayscale-[35%]"}`} />
        <span className="absolute top-2.5 left-2.5 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-bold text-white">{rescued ? "구제 완료" : "유찰"}</span>
        {mine && <span className="absolute top-2.5 right-2.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-white">내 작품</span>}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <p className="truncate text-[15px] font-black">{item.title}</p>
        <p className="truncate text-xs font-semibold text-muted">
          {item.artist} · {getStyle(item.styleId)?.name ?? "회화"}
        </p>
        <div className="mt-3 flex items-center gap-1" aria-label={`구제 ${votes}/${NEED}표`}>
          {Array.from({ length: NEED }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i < votes ? "bg-mint" : "bg-surface"}`} />
          ))}
          <span className="ml-1.5 text-xs font-semibold tabular-nums">
            {Math.min(votes, NEED)}/{NEED}
          </span>
        </div>
        <div className="mt-auto pt-3">
          {rescued ? (
            <Link href={`/gallery?art=${item.id}`} className="block rounded-full bg-mint py-2.5 text-center text-sm font-semibold">
              {formatPrice(state.price)}원에 구제! 전시관 보기 →
            </Link>
          ) : mine ? (
            <p className="rounded-full bg-surface py-2.5 text-center text-xs font-semibold text-muted">내 작품 · 친구에게 부탁해 보세요</p>
          ) : (
            <button
              type="button"
              onClick={vote}
              disabled={state.status === "busy" || state.status === "voted"}
              className="w-full rounded-full bg-ink py-2.5 text-sm font-semibold text-white transition hover:brightness-125 disabled:bg-surface disabled:text-muted"
            >
              {state.status === "voted" ? "구제 투표 완료 ✓" : state.status === "busy" ? "투표 중…" : "🛟 구제하기"}
            </button>
          )}
          {state.status === "error" && <p className="mt-2 text-center text-xs text-accent">{state.error}</p>}
        </div>
      </div>
    </div>
  );
}
