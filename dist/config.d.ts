export type AuthMode = "dev" | "proxy" | "oauth";
type Env = Record<string, string | undefined>;
/** `AUTH_MODE` picks where identity comes from. Unset keeps the old behaviour: dev outside production, proxy inside it. */
export declare function authMode(env?: Env): AuthMode;
export interface OAuthSettings {
    issuer: string;
    clientId: string;
    clientSecret: string;
    sessionSecret: string;
    origin: string;
    loginPath: string;
    callbackPath: string;
    redirectUri: string;
    secureCookies: boolean;
    sessionMs: number;
    plainHttpIssuer: boolean;
}
export declare function oauthSettings(env?: Env): OAuthSettings;
export {};
//# sourceMappingURL=config.d.ts.map