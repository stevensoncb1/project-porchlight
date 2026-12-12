import type { VerifiedAuthIdentity } from "./engine";

interface GoogleJwk extends JsonWebKey {
  kid: string;
  alg?: string;
}

interface JwksCache {
  keys: GoogleJwk[];
  expiresAtMs: number;
}

const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks: JwksCache | null = null;

function base64UrlToUint8Array(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (segment.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function decodeJsonSegment<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function loadFirebaseJwks(nowMs: number = Date.now()): Promise<GoogleJwk[]> {
  if (cachedJwks && nowMs < cachedJwks.expiresAtMs) {
    return cachedJwks.keys;
  }

  const res = await fetch(FIREBASE_JWKS_URL, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase JWKS (${res.status})`);
  }
  const body = (await res.json()) as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Firebase JWKS returned empty key set");
  }

  const cc = res.headers.get("cache-control") || "";
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 21_600) : 3600;
  cachedJwks = {
    keys: body.keys,
    expiresAtMs: nowMs + ttlSec * 1000,
  };
  return body.keys;
}

interface FirebaseJwtHeader {
  alg: string;
  kid?: string;
  typ?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  phone_number?: string;
  email?: string;
  email_verified?: boolean;
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Web Crypto (RS256)
 * against Google's official Secure Token JWKS. Zero Node-only dependencies —
 * runs natively on Cloudflare Pages Functions, Node 22+, and Netlify Functions.
 */
export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
  nowMs: number = Date.now()
): Promise<VerifiedAuthIdentity | null> {
  if (!token || !projectId) return null;
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: FirebaseJwtHeader;
  let payload: FirebaseJwtPayload;
  try {
    header = decodeJsonSegment<FirebaseJwtHeader>(headerB64);
    payload = decodeJsonSegment<FirebaseJwtPayload>(payloadB64);
  } catch {
    return null;
  }

  if (header.alg !== "RS256" || !header.kid) return null;

  const nowSec = Math.floor(nowMs / 1000);
  const expectedIss = `https://securetoken.google.com/${projectId}`;
  if (payload.iss !== expectedIss) return null;
  if (payload.aud !== projectId) return null;
  if (!payload.sub || typeof payload.sub !== "string" || payload.sub.length > 128) return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;
  if (typeof payload.auth_time === "number" && payload.auth_time > nowSec + 300) return null;

  const keys = await loadFirebaseJwks(nowMs);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToUint8Array(signatureB64);

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    signature as unknown as BufferSource,
    signingInput
  );
  if (!valid) return null;

  return {
    uid: payload.sub,
    phoneNumber: typeof payload.phone_number === "string" ? payload.phone_number : undefined,
    email: typeof payload.email === "string" ? payload.email : undefined,
  };
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
