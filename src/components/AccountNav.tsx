"use client";

import Link from "next/link";
import { ACCOUNTS, signInWithGoogle, ticketsLeft, useAccount } from "@/lib/account";

export function GoogleMark({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-4z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-4z" />
    </svg>
  );
}

export function Avatar({ name, photo, className = "size-7" }: { name: string; photo: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- Google profile photo
  if (photo) return <img src={photo} alt="" referrerPolicy="no-referrer" className={`shrink-0 rounded-full object-cover ${className}`} />;
  return <span className={`flex shrink-0 items-center justify-center rounded-full bg-lilac text-xs font-bold text-white ${className}`}>{[...name][0] ?? "?"}</span>;
}

/** Tickets left today, login or my records, and the admin link. */
export function AccountNav() {
  const { ready, user, tickets, busy } = useAccount();
  if (!ACCOUNTS || !ready) return null;
  const left = ticketsLeft(tickets);
  return (
    <>
      {left !== null && tickets && (
        <span className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1.5 text-[13px] font-semibold sm:px-3" title="오늘 남은 출품권">
          🎟 <span className="hidden md:inline">출품권</span> <b className="tabular-nums">{left}</b>
          <span className="hidden text-muted sm:inline">/{tickets.limit}</span>
        </span>
      )}
      {user?.admin && (
        <Link href="/admin" className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-semibold text-white">
          관리자
        </Link>
      )}
      {user && !user.anonymous ? (
        <Link href="/me" className="flex items-center gap-1.5 rounded-full bg-surface py-1 pr-3 pl-1 text-[13px] font-semibold transition hover:bg-line" aria-label="내 경매 기록">
          <Avatar name={user.name} photo={user.photo} />
          <span className="hidden sm:inline">내 기록</span>
        </Link>
      ) : (
        <>
          <Link href="/me" className="hidden text-[13px] font-semibold text-muted hover:text-ink sm:inline">
            내 기록
          </Link>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-3 py-1 text-[13px] font-semibold transition hover:bg-yellow disabled:opacity-50"
          >
            <GoogleMark />
            <span className="hidden min-[400px]:inline">로그인</span>
          </button>
        </>
      )}
    </>
  );
}
