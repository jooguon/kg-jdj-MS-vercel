import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { TopBar } from "@/components/ui";

export const metadata: Metadata = { title: "관리자 · 발더비 경매장", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <AdminDashboard />
      </main>
    </div>
  );
}
