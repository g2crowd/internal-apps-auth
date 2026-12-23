import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { PROXY_EMAIL_HEADERS, DEV_SESSION_COOKIE } from "./auth.js";
import { authMode, oauthSettings } from "./config.js";
import { SESSION_COOKIE, sessionEmail } from "./session.js";
/**
 * Server-component auth gate. Call at the top of any page that requires auth.
 * Returns the authenticated email, or redirects to dev-login (dev), the sign-in route (oauth) or home (proxy).
 */
export async function requireAuth(devLoginPath = "/dev-login") {
    const mode = authMode();
    if (mode === "dev") {
        const cookieStore = await cookies();
        const devCookie = cookieStore.get(DEV_SESSION_COOKIE);
        if (devCookie?.value)
            return devCookie.value;
        redirect(devLoginPath);
    }
    if (mode === "oauth") {
        const settings = oauthSettings();
        const email = sessionEmail((await cookies()).get(SESSION_COOKIE)?.value, settings.sessionSecret, Date.now());
        if (email)
            return email;
        redirect(settings.loginPath);
    }
    const headerStore = await headers();
    for (const h of PROXY_EMAIL_HEADERS) {
        const email = headerStore.get(h);
        if (email)
            return email;
    }
    redirect("/");
}
//# sourceMappingURL=gate.js.map