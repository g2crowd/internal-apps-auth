export declare const SESSION_COOKIE = "g2_session";
export declare const FLOW_COOKIE = "g2_auth_flow";
/** A signed, expiring cookie value. The purpose is part of the signature, so one kind of cookie cannot stand in for another. */
export declare function seal(purpose: string, payload: object, secret: string, expiresAt: number): string;
export declare function unseal(purpose: string, token: string | null | undefined, secret: string, now: number): Record<string, unknown> | null;
export declare function readCookie(request: Request, name: string): string | null;
export declare const sessionToken: (email: string, secret: string, now: number, ttlMs: number) => string;
export declare function sessionEmail(token: string | null | undefined, secret: string, now: number): string | null;
export interface Flow {
    state: string;
    verifier: string;
    nonce: string;
    returnTo: string;
}
export declare const flowToken: (flow: Flow, secret: string, now: number) => string;
export declare function readFlow(token: string | null | undefined, secret: string, now: number): Flow | null;
/** Where to send a person after signing in: somewhere on this site, never an off-site address or the sign-in routes themselves. */
export declare function safeReturnPath(raw: string | null | undefined): string;
//# sourceMappingURL=session.d.ts.map