import type { OAuthSettings } from "./config.js";
export declare function beginSignIn(s: OAuthSettings, returnTo: string, now?: number): Promise<{
    location: string;
    flowCookie: string;
}>;
export type SignIn = {
    email: string;
    returnTo: string;
} | {
    failure: string;
};
export declare function finishSignIn(s: OAuthSettings, search: string, flowCookie: string | null, now?: number): Promise<SignIn>;
//# sourceMappingURL=oauth.d.ts.map