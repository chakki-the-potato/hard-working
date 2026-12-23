import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { getRuntimeSecret } from "@/lib/db/d1";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type AdminUser = Readonly<{
  id: string;
  role: "admin";
  label: string;
}>;

type SessionPayload = Readonly<{
  sub: string;
  role: "admin";
  iat: number;
  exp: number;
}>;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }

  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  try {
    const binary = atob(padded + "=".repeat(padLength));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signPayload(payload: SessionPayload, secret: string): Promise<string> {
  const payloadBytes = encoder.encode(JSON.stringify(payload));
  const payloadEncoded = toBase64Url(payloadBytes);
  const key = await importSigningKey(secret);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadEncoded),
  );
  return `${payloadEncoded}.${toBase64Url(new Uint8Array(signature))}`;
}

async function verifyToken(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
    return null;
  }

  const payloadEncoded = token.slice(0, dotIndex);
  const signatureEncoded = token.slice(dotIndex + 1);
  const signatureBytes = fromBase64Url(signatureEncoded);
  const payloadBytes = fromBase64Url(payloadEncoded);

  if (!signatureBytes || !payloadBytes) {
    return null;
  }

  const key = await importSigningKey(secret);
  const isValid = await crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes as BufferSource,
    encoder.encode(payloadEncoded),
  );

  if (!isValid) {
    return null;
  }

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<SessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      parsed.sub !== "admin" ||
      parsed.role !== "admin" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }

    return {
      sub: parsed.sub,
      role: parsed.role,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

async function isSecureCookieContext(): Promise<boolean> {
  const appEnv = await getRuntimeSecret("APP_ENV");
  if (appEnv === "production") {
    return true;
  }
  return process.env.NODE_ENV === "production";
}

export async function createAdminSessionCookie(): Promise<void> {
  const secret = await getRuntimeSecret("AUTH_SESSION_SECRET");
  if (!secret) {
    throw new Error("AUTH_SESSION_SECRET is not configured.");
  }

  const now = Math.floor(Date.now() / 1000);
  const token = await signPayload(
    {
      sub: "admin",
      role: "admin",
      iat: now,
      exp: now + SESSION_MAX_AGE_SECONDS,
    },
    secret,
  );

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureCookieContext(),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureCookieContext(),
    path: "/",
    maxAge: 0,
  });
}

export async function getAuthenticatedAdmin(): Promise<AdminUser | null> {
  const secret = await getRuntimeSecret("AUTH_SESSION_SECRET");
  if (!secret) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const payload = await verifyToken(token, secret);
  if (!payload) {
    return null;
  }

  return {
    id: payload.sub,
    role: "admin",
    label: "Admin",
  };
}
