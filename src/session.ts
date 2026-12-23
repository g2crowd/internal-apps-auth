import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "g2_session";
export const FLOW_COOKIE = "g2_auth_flow";
const FLOW_MS = 10 * 60_000;

const mac = (purpose: string, body: string, secret: string) => createHmac("sha256", secret).update(`${purpose}.${body}`).digest();

/** A signed, expiring cookie value. The purpose is part of the signature, so one kind of cookie cannot stand in for another. */
export function seal(purpose: string, payload: object, secret: string, expiresAt: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: expiresAt })).toString("base64url");
  return `${body}.${mac(purpose, body, secret).toString("base64url")}`;
}

export function unseal(purpose: string, token: string | null | undefined, secret: string, now: number): Record<string, unknown> | null {
  const [body, signature, extra] = (token ?? "").split(".");
  if (!body || !signature || extra !== undefined) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = mac(purpose, body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as Record<string, unknown>;
    return typeof payload.exp === "number" && payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

export const sessionToken = (email: string, secret: string, now: number, ttlMs: number) =>
  seal("session", { email: email.trim().toLowerCase() }, secret, now + ttlMs);

export function sessionEmail(token: string | null | undefined, secret: string, now: number): string | null {
  const email = unseal("session", token, secret, now)?.email;
  return typeof email === "string" && email ? email : null;
}

export interface Flow {
  state: string;
  verifier: string;
  nonce: string;
  returnTo: string;
}

export const flowToken = (flow: Flow, secret: string, now: number) => seal("flow", flow, secret, now + FLOW_MS);

export function readFlow(token: string | null | undefined, secret: string, now: number): Flow | null {
  const p = unseal("flow", token, secret, now);
  if (!p || typeof p.state !== "string" || typeof p.verifier !== "string" || typeof p.nonce !== "string" || typeof p.returnTo !== "string") return null;
  return { state: p.state, verifier: p.verifier, nonce: p.nonce, returnTo: safeReturnPath(p.returnTo) };
}

/** Where to send a person after signing in: somewhere on this site, never an off-site address or the sign-in routes themselves. */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw || !/^\/(?!\/)/.test(raw) || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return "/";
  return raw.startsWith("/api/auth") ? "/" : raw;
}
