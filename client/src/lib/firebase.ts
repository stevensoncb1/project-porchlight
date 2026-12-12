import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
  type User,
} from "firebase/auth";
import { normalizePhoneE164 } from "@shared/engine";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || "",
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let activeConfirmation: ConfirmationResult | null = null;
let activeRecaptcha: RecaptchaVerifier | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

export function isPhoneAuthPreferred(): boolean {
  return import.meta.env.VITE_FIREBASE_PHONE_ENABLED !== "false";
}

function getFirebaseAuth(): Auth {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured in this build.");
  }
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  return authInstance;
}

function resetRecaptcha() {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore DOM cleanup errors
    }
    activeRecaptcha = null;
  }
}

export async function sendFirebasePhoneOtp(rawPhone: string, containerId: string): Promise<string> {
  const auth = getFirebaseAuth();
  const phoneE164 = normalizePhoneE164(rawPhone);
  if (phoneE164.length < 11) {
    throw new Error("Enter a valid 10-digit US phone number.");
  }

  resetRecaptcha();
  const container = document.getElementById(containerId);
  if (!container) {
    throw new Error("Verification container not ready. Please try again.");
  }
  container.innerHTML = "";

  activeRecaptcha = new RecaptchaVerifier(auth, containerId, {
    size: "invisible",
  });

  try {
    activeConfirmation = await signInWithPhoneNumber(auth, phoneE164, activeRecaptcha);
    return phoneE164;
  } catch (err) {
    resetRecaptcha();
    const message = err instanceof Error ? err.message : "Could not send SMS code.";
    if (message.includes("billing-not-enabled") || message.includes("operation-not-allowed")) {
      throw new Error(
        "SMS Phone OTP requires Firebase Blaze (10 free SMS/day) or a Firebase Test Phone Number. You can also sign in with Email ($0 Spark) below."
      );
    }
    throw new Error(message);
  }
}

export async function confirmFirebasePhoneOtp(code: string): Promise<{
  uid: string;
  phoneNumber: string | null;
  email: string | null;
  idToken: string;
}> {
  if (!activeConfirmation) {
    throw new Error("Please request an SMS verification code first.");
  }
  const cred = await activeConfirmation.confirm(code.trim());
  activeConfirmation = null;
  resetRecaptcha();
  const idToken = await cred.user.getIdToken();
  return {
    uid: cred.user.uid,
    phoneNumber: cred.user.phoneNumber,
    email: cred.user.email,
    idToken,
  };
}

export async function authenticateFirebaseEmail(
  email: string,
  password: string,
  mode: "signup" | "signin"
): Promise<{
  uid: string;
  phoneNumber: string | null;
  email: string | null;
  idToken: string;
}> {
  const auth = getFirebaseAuth();
  const cleanEmail = email.trim().toLowerCase();
  const cred =
    mode === "signup"
      ? await createUserWithEmailAndPassword(auth, cleanEmail, password)
      : await signInWithEmailAndPassword(auth, cleanEmail, password);
  const idToken = await cred.user.getIdToken();
  return {
    uid: cred.user.uid,
    phoneNumber: cred.user.phoneNumber,
    email: cred.user.email,
    idToken,
  };
}

export async function getFirebaseIdToken(): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  const auth = getFirebaseAuth();
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export function getCurrentFirebaseUser(): User | null {
  if (!isFirebaseConfigured()) return null;
  try {
    return getFirebaseAuth().currentUser;
  } catch {
    return null;
  }
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}

export async function signOutFirebase(): Promise<void> {
  resetRecaptcha();
  activeConfirmation = null;
  if (!isFirebaseConfigured()) return;
  const auth = getFirebaseAuth();
  await signOut(auth);
}
