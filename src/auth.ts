import { authMode, oauthSettings } from "./config.js";
import { SESSION_COOKIE, readCookie, sessionEmail } from "./session.js";

export const PROXY_EMAIL_HEADERS = [
  "x-authentik-email",
  "x-auth-request-email",
] as const;
export const PROXY_EMAIL_HEADER = PROXY_EMAIL_HEADERS[0];
import { DEV_SESSION_COOKIE } from "./dev-cookie.js";
export { DEV_SESSION_COOKIE };

export interface Session {
  email: string;
}

export interface AuthConfig {
  /**
   * Verify a Bearer token and return the associated email.
   * If your app doesn't use API tokens, omit this.
   */
  verifyToken?: (token: string) => Promise<string | null>;
}

function oauthEmail(request: Request): string | null {
  return sessionEmail(readCookie(request, SESSION_COOKIE), oauthSettings().sessionSecret, Date.now());
}

function getEmailFromProxy(request: Request): string | null {
  for (const header of PROXY_EMAIL_HEADERS) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return null;
}

function getDevCookieEmail(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const match = cookieHeader.match(new RegExp(`${DEV_SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

/**
 * Get the authenticated user from the request. `AUTH_MODE` decides where identity comes from:
 *
 * - `dev`: the dev session cookie (set via the dev login form). The default outside production.
 * - `proxy`: the header set by the authentik / oauth2-proxy forward-auth in front of the app. The default in production.
 * - `oauth`: a signed session cookie from this app's own sign-in against an OpenID provider. Proxy headers are never read.
 *
 * Returns null if no session is found.
 */
export function getSession(request: Request): Session | null {
  const mode = authMode();
  const email = mode === "dev" ? getDevCookieEmail(request) : mode === "oauth" ? oauthEmail(request) : getEmailFromProxy(request);
  return email ? { email } : null;
}

/**
 * Authenticate API requests. Checks (in order):
 * 1. The browser session for the current `AUTH_MODE`
 * 2. In `dev`, the proxy header too, as before
 * 3. Bearer token (if verifyToken provided)
 */
export async function getApiAuth(
  request: Request,
  config?: AuthConfig,
): Promise<Session | null> {
  const session = getSession(request);
  if (session) return session;

  if (authMode() === "dev") {
    const proxyEmail = getEmailFromProxy(request);
    if (proxyEmail) return { email: proxyEmail };
  }

  if (config?.verifyToken) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const email = await config.verifyToken(token);
      if (email) return { email };
    }
  }

  return null;
}
