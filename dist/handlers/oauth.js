import { NextResponse } from "next/server";
import { oauthSettings } from "../config.js";
import { beginSignIn, finishSignIn } from "../oauth.js";
import { FLOW_COOKIE, SESSION_COOKIE, readCookie, safeReturnPath, sessionToken } from "../session.js";
const refuse = (status, message) => new NextResponse(message, { status, headers: { "cache-control": "no-store" } });
/** `GET` for the login route: sends the visitor to the provider. Only for `AUTH_MODE=oauth`. */
export async function oauthLoginHandler(request) {
    const s = oauthSettings();
    const returnTo = safeReturnPath(new URL(request.url).searchParams.get("returnTo"));
    const { location, flowCookie } = await beginSignIn(s, returnTo);
    const response = NextResponse.redirect(location);
    response.cookies.set(FLOW_COOKIE, flowCookie, { httpOnly: true, sameSite: "lax", secure: s.secureCookies, path: s.callbackPath, maxAge: 600 });
    response.headers.set("cache-control", "no-store");
    return response;
}
/** `GET` for the callback route: checks the response, sets the session cookie and returns the person to where they were going. */
export async function oauthCallbackHandler(request) {
    const s = oauthSettings();
    const result = await finishSignIn(s, new URL(request.url).search, readCookie(request, FLOW_COOKIE));
    if ("failure" in result) {
        console.error(`sign-in failed: ${result.failure}`);
        const refused = refuse(403, `Sign-in failed. Open ${s.loginPath} to try again.`);
        refused.cookies.delete({ name: FLOW_COOKIE, path: s.callbackPath });
        return refused;
    }
    const response = NextResponse.redirect(new URL(result.returnTo, s.origin));
    response.cookies.set(SESSION_COOKIE, sessionToken(result.email, s.sessionSecret, Date.now(), s.sessionMs), {
        httpOnly: true,
        sameSite: "lax",
        secure: s.secureCookies,
        path: "/",
        maxAge: Math.floor(s.sessionMs / 1000),
    });
    response.cookies.delete({ name: FLOW_COOKIE, path: s.callbackPath });
    response.headers.set("cache-control", "no-store");
    return response;
}
//# sourceMappingURL=oauth.js.map