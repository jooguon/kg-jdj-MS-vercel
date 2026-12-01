import "server-only";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/** On App Hosting the runtime's own service account is used; locally, GOOGLE_APPLICATION_CREDENTIALS. */
function app() {
  return getApps()[0] ?? initializeApp();
}

export const db = () => getFirestore(app());
export const adminAuth = () => getAuth(app());

/**
 * Accounts (Google login, tickets, records, likes, guestbook, rescue, admin) run only on the
 * Firebase deployment, where Firestore is available. Elsewhere the game works as before.
 */
export const ACCOUNTS = process.env.NEXT_PUBLIC_ACCOUNTS === "1";
