export declare const PROXY_EMAIL_HEADERS: readonly ["x-authentik-email", "x-auth-request-email"];
export declare const PROXY_EMAIL_HEADER: "x-authentik-email";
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
/**
 * Get the authenticated user from the request. `AUTH_MODE` decides where identity comes from:
 *
 * - `dev`: the dev session cookie (set via the dev login form). The default outside production.
 * - `proxy`: the header set by the authentik / oauth2-proxy forward-auth in front of the app. The default in production.
 * - `oauth`: a signed session cookie from this app's own sign-in against an OpenID provider. Proxy headers are never read.
 *
 * Returns null if no session is found.
 */
export declare function getSession(request: Request): Session | null;
/**
 * Authenticate API requests. Checks (in order):
 * 1. The browser session for the current `AUTH_MODE`
 * 2. In `dev`, the proxy header too, as before
 * 3. Bearer token (if verifyToken provided)
 */
export declare function getApiAuth(request: Request, config?: AuthConfig): Promise<Session | null>;
//# sourceMappingURL=auth.d.ts.map