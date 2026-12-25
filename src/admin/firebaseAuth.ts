import {
  browserSessionPersistence, GoogleAuthProvider, onIdTokenChanged, setPersistence,
  signInWithPopup, signInWithRedirect, signOut,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { membershipAccess, modules, type Membership, type Module } from "./access";
import { auth, db } from "./firebase";

const OWNER_EMAIL = "norvingarcia220@gmail.com";

export type AdminIdentity = {
  role: "owner" | "viewer" | "staff";
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  read: Module[];
  write: Module[];
};

export type AdminAuthSnapshot =
  | { status: "unconfigured" | "signed-out" | "forbidden" }
  | { status: "authorized"; user: AdminIdentity };

export async function observeAdminAuth(observer: (snapshot: AdminAuthSnapshot) => void) {
  await setPersistence(auth, browserSessionPersistence);
  let stopMembership: (() => void) | undefined;
  let revision = 0;
  const stop = onIdTokenChanged(auth, async (user) => {
    const check = ++revision;
    stopMembership?.();
    if (!user) {
      observer({ status: "signed-out" });
      return;
    }
    const email = user.email?.toLowerCase();
    try {
      const token = await user.getIdTokenResult();
      if (revision !== check) return;
      if (!email || token.claims.email_verified !== true || token.signInProvider !== "google.com") {
        observer({ status: "forbidden" });
        return;
      }
      const identity = {
        uid: user.uid, email, displayName: user.displayName?.trim() || email, photoURL: user.photoURL,
      };
      if (email === OWNER_EMAIL) {
        const permissions = Object.keys(modules) as Module[];
        observer({ status: "authorized", user: { ...identity, role: "owner", read: permissions, write: permissions } });
        return;
      }
      stopMembership = onSnapshot(doc(db, "adminMembers", email), (snapshot) => {
        if (revision !== check || snapshot.metadata.fromCache) return;
        const member = snapshot.data() as Membership | undefined;
        if (!member || member.active === false || !["viewer", "staff"].includes(member.role)) {
          observer({ status: "forbidden" });
          return;
        }
        observer({ status: "authorized", user: { ...identity, role: member.role, ...membershipAccess(member) } });
      }, () => { if (revision === check) observer({ status: "forbidden" }); });
    } catch {
      if (revision === check) observer({ status: "forbidden" });
    }
  });
  return () => {
    revision++;
    stop();
    stopMembership?.();
  };
}

export async function signInAdminWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if ((error as { code?: string }).code !== "auth/popup-blocked") throw error;
    await signInWithRedirect(auth, provider);
  }
}

export const signOutAdmin = () => signOut(auth);
