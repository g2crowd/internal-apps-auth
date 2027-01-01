export type AuthMode = "dev" | "proxy" | "oauth";

type Env = Record<string, string | undefined>;

/** `AUTH_MODE` picks where identity comes from. Unset keeps the old behaviour: dev outside production, proxy inside it. */
export function authMode(env: Env = process.env): AuthMode {
  const production = env.NODE_ENV === "production";
  const mode = env.AUTH_MODE || (production ? "proxy" : "dev");
  if (mode !== "dev" && mode !== "proxy" && mode !== "oauth") throw new Error(`AUTH_MODE must be dev, proxy or oauth, got "${mode}"`);
  if (mode === "dev" && production) throw new Error("AUTH_MODE=dev cannot be used when NODE_ENV=production");
  return mode;
}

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

const REQUIRED = {
  OIDC_ISSUER: "issuer",
  OIDC_CLIENT_ID: "clientId",
  OIDC_CLIENT_SECRET: "clientSecret",
  AUTH_SESSION_SECRET: "sessionSecret",
  APP_URL: "appUrl",
} as const;

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

function absoluteUrl(value: string, name: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute URL`);
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK.includes(url.hostname))) throw new Error(`${name} must be https`);
  return url;
}

function path(value: string | undefined, fallback: string, name: string): string {
  const p = value || fallback;
  if (!/^\/(?!\/)[^\\\s?#]*$/.test(p)) throw new Error(`${name} must be a path starting with a single /`);
  return p;
}

export function oauthSettings(env: Env = process.env): OAuthSettings {
  const missing = Object.keys(REQUIRED).filter((name) => !env[name]);
  if (missing.length) throw new Error(`AUTH_MODE=oauth needs ${missing.join(", ")}`);
  const sessionSecret = env.AUTH_SESSION_SECRET as string;
  if (sessionSecret.length < 32) throw new Error("AUTH_SESSION_SECRET must be at least 32 characters");
  const hours = Number(env.AUTH_SESSION_HOURS ?? 12);
  if (!Number.isFinite(hours) || hours <= 0) throw new Error("AUTH_SESSION_HOURS must be a positive number");
  const app = absoluteUrl(env.APP_URL as string, "APP_URL");
  const issuer = absoluteUrl(env.OIDC_ISSUER as string, "OIDC_ISSUER");
  const callbackPath = path(env.AUTH_CALLBACK_PATH, "/api/auth/callback", "AUTH_CALLBACK_PATH");
  return {
    issuer: env.OIDC_ISSUER as string,
    clientId: env.OIDC_CLIENT_ID as string,
    clientSecret: env.OIDC_CLIENT_SECRET as string,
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
