export const SECRET = "x".repeat(40);

export const OAUTH_ENV = {
  AUTH_MODE: "oauth",
  OIDC_ISSUER: "https://idp.example.test/application/o/app/",
  OIDC_CLIENT_ID: "client",
  OIDC_CLIENT_SECRET: "shh",
  AUTH_SESSION_SECRET: SECRET,
  APP_URL: "https://app.example.test",
} as const;

export function useEnv(env: Record<string, string>) {
  for (const key of Object.keys(process.env)) if (/^(AUTH_|OIDC_|APP_URL|NODE_ENV)/.test(key)) delete process.env[key];
  Object.assign(process.env, env);
}

export const req = (headers: Record<string, string> = {}, url = "https://app.example.test/x") => new Request(url, { headers });
