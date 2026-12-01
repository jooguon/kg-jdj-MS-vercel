import type { Metadata } from "next";
import { MyRecords } from "@/components/MyRecords";
import { TopBar } from "@/components/ui";

export const metadata: Metadata = { title: "내 경매 기록 · 발더비 경매장" };

export default function MePage() {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <MyRecords />
      </main>
    </div>
  );
}
