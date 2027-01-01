import { NextResponse } from "next/server";
/** `GET` for the login route: sends the visitor to the provider. Only for `AUTH_MODE=oauth`. */
export declare function oauthLoginHandler(request: Request): Promise<NextResponse>;
/** `GET` for the callback route: checks the response, sets the session cookie and returns the person to where they were going. */
export declare function oauthCallbackHandler(request: Request): Promise<NextResponse>;
//# sourceMappingURL=oauth.d.ts.map