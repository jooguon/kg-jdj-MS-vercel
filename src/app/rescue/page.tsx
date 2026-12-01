import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RescueView } from "@/components/RescueView";
import { TopBar } from "@/components/ui";
import { ACCOUNTS } from "@/lib/firebaseAdmin";
import { rescueList } from "@/lib/records";

export const metadata: Metadata = {
  title: "유찰 창고 · 발더비 경매장",
  description: "아무도 사지 않은 발그림들이 구제를 기다려요. 3표가 모이면 자선 경매로 전시관에 걸려요.",
};

export default function RescuePage({ searchParams }: PageProps<"/rescue">) {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <h1 className="text-center text-4xl font-black tracking-[-0.05em] sm:text-[52px]">
          유찰 <span className="text-primary">창고</span>
        </h1>
        <p className="mt-2 text-center text-base font-semibold text-muted sm:text-lg">아무도 사지 않은 발그림들. 구제 3표를 받으면 자선 경매로 전시관에 걸려요.</p>
        <Suspense fallback={<div className="mt-10 h-64 animate-pulse rounded-3xl bg-surface" />}>
          <RescueData searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function RescueData({ searchParams }: { searchParams: PageProps<"/rescue">["searchParams"] }) {
  await connection();
  const items = ACCOUNTS ? await rescueList() : [];
  const { art } = await searchParams;
  return <RescueView items={items} focusId={typeof art === "string" ? art : undefined} />;
}
