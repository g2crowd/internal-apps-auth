/** `AUTH_MODE` picks where identity comes from. Unset keeps the old behaviour: dev outside production, proxy inside it. */
export function authMode(env = process.env) {
    const production = env.NODE_ENV === "production";
    const mode = env.AUTH_MODE || (production ? "proxy" : "dev");
    if (mode !== "dev" && mode !== "proxy" && mode !== "oauth")
        throw new Error(`AUTH_MODE must be dev, proxy or oauth, got "${mode}"`);
    if (mode === "dev" && production)
        throw new Error("AUTH_MODE=dev cannot be used when NODE_ENV=production");
    return mode;
}
const REQUIRED = {
    OIDC_ISSUER: "issuer",
    OIDC_CLIENT_ID: "clientId",
    OIDC_CLIENT_SECRET: "clientSecret",
    AUTH_SESSION_SECRET: "sessionSecret",
    APP_URL: "appUrl",
};
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
function absoluteUrl(value, name) {
    let url;
    try {
        url = new URL(value);
    }
    catch {
        throw new Error(`${name} must be an absolute URL`);
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK.includes(url.hostname)))
        throw new Error(`${name} must be https`);
    return url;
}
function path(value, fallback, name) {
    const p = value || fallback;
    if (!/^\/(?!\/)[^\\\s?#]*$/.test(p))
        throw new Error(`${name} must be a path starting with a single /`);
    return p;
}
export function oauthSettings(env = process.env) {
    const missing = Object.keys(REQUIRED).filter((name) => !env[name]);
    if (missing.length)
        throw new Error(`AUTH_MODE=oauth needs ${missing.join(", ")}`);
    const sessionSecret = env.AUTH_SESSION_SECRET;
    if (sessionSecret.length < 32)
        throw new Error("AUTH_SESSION_SECRET must be at least 32 characters");
    const hours = Number(env.AUTH_SESSION_HOURS ?? 12);
    if (!Number.isFinite(hours) || hours <= 0)
        throw new Error("AUTH_SESSION_HOURS must be a positive number");
    const app = absoluteUrl(env.APP_URL, "APP_URL");
    const issuer = absoluteUrl(env.OIDC_ISSUER, "OIDC_ISSUER");
    const callbackPath = path(env.AUTH_CALLBACK_PATH, "/api/auth/callback", "AUTH_CALLBACK_PATH");
    return {
        issuer: env.OIDC_ISSUER,
        clientId: env.OIDC_CLIENT_ID,
        clientSecret: env.OIDC_CLIENT_SECRET,
        sessionSecret,
        origin: app.origin,
        loginPath: path(env.AUTH_LOGIN_PATH, "/api/auth/login", "AUTH_LOGIN_PATH"),
        callbackPath,
        redirectUri: `${app.origin}${callbackPath}`,
        secureCookies: app.protocol === "https:",
        sessionMs: hours * 3_600_000,
        plainHttpIssuer: issuer.protocol === "http:",
    };
}
//# sourceMappingURL=config.js.map