"use client";

import { getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { useSyncExternalStore } from "react";

/** Accounts run only on the Firebase deployment (see src/lib/firebaseAdmin.ts). */
export const ACCOUNTS = process.env.NEXT_PUBLIC_ACCOUNTS === "1";

// Public web config: identifies the project, grants nothing by itself (Firestore rules deny all
// direct access; every read and write goes through our API).
const CONFIG = {
  apiKey: "AIzaSyDR6iBsNiTE3oL9Vi9M9be3YKsbPnn9FeI",
  authDomain: "kg-jdj-deploy.firebaseapp.com",
  projectId: "kg-jdj-deploy",
  appId: "1:946400510166:web:59204b547ea0f0973a4977",
};

export type Me = { uid: string; anonymous: boolean; name: string; photo: string | null; admin: boolean; banned: boolean };
export type Tickets = { used: number; limit: number | null };
export type AccountState = { ready: boolean; user: Me | null; tickets: Tickets | null; busy: boolean };

let state: AccountState = { ready: !ACCOUNTS, user: null, tickets: null, busy: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<AccountState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

let auth: Auth | null = null;
let firstUser: Promise<User> | null = null;

function start() {
  if (auth || !ACCOUNTS || typeof window === "undefined") return;
  auth = getAuth(getApps()[0] ?? initializeApp(CONFIG));
  let resolveFirst: (u: User) => void;
  firstUser = new Promise((r) => (resolveFirst = r));
  onAuthStateChanged(auth, (u) => {
    // Everyone gets a quiet guest account so their records start right away.
    if (!u) {
      signInAnonymously(auth!).catch(() => set({ ready: true }));
      return;
    }
    resolveFirst(u);
    // Fresh token on each visit, so a newly granted admin role shows up without signing out.
    u.getIdToken(true).then(refresh, refresh);
  });
}

async function currentUser(): Promise<User | null> {
  start();
  if (!auth) return null;
  return auth.currentUser ?? (await firstUser);
}

export async function authHeaders(): Promise<Record<string, string>> {
  if (!ACCOUNTS) return {};
  const u = await currentUser();
  return u ? { authorization: `Bearer ${await u.getIdToken()}` } : {};
}

/** Fetch our API as the signed-in visitor. Throws an Error carrying the server's message. */
export async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: { ...(init.body === undefined ? {} : { "content-type": "application/json" }), ...(await authHeaders()) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || "경매장에 문제가 생겼어요. 다시 시도해 주세요."), { status: res.status });
  return json as T;
}

/** Reloads the profile and today's tickets. */
export async function refresh() {
  if (!ACCOUNTS) return;
  try {
    const me = await api<{ user: Me | null; tickets?: Tickets }>("/api/me");
    set({ ready: true, user: me.user, tickets: me.tickets ?? null });
  } catch {
    set({ ready: true });
  }
}

/**
 * Google sign-in. A guest links Google to the same account, so every record stays.
 * If that Google account already exists, we sign into it and move the guest's records over.
 */
export async function signInWithGoogle(): Promise<boolean> {
  start();
  if (!auth) return false;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  set({ busy: true });
  try {
    const u = auth.currentUser;
    if (u?.isAnonymous) {
      try {
        const res = await linkWithPopup(u, provider);
        const g = res.user.providerData.find((p) => p.providerId === "google.com");
        if (g && (!res.user.displayName || !res.user.photoURL)) await updateProfile(res.user, { displayName: res.user.displayName || g.displayName, photoURL: res.user.photoURL || g.photoURL });
        await res.user.getIdToken(true);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code !== "auth/credential-already-in-use" && code !== "auth/email-already-in-use") throw e;
        const cred = GoogleAuthProvider.credentialFromError(e as never);
        if (!cred) throw e;
        const guestToken = await u.getIdToken();
        await signInWithCredential(auth, cred);
        await api("/api/me/merge", { body: { guestToken } }).catch(() => undefined);
      }
    } else {
      await signInWithPopup(auth, provider);
    }
    await refresh();
    return true;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (!/popup-closed|cancelled-popup/.test(code)) alert("구글 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.");
    return false;
  } finally {
    set({ busy: false });
  }
}

export async function signOut() {
  if (!auth) return;
  set({ user: null, tickets: null });
  await fbSignOut(auth);
}

function subscribe(cb: () => void) {
  start();
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const serverState: AccountState = { ready: !ACCOUNTS, user: null, tickets: null, busy: false };

export function useAccount(): AccountState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

export const ticketsLeft = (t: Tickets | null) => (t && t.limit !== null ? Math.max(0, t.limit - t.used) : null);
