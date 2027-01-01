import { describe, expect, test } from "vitest";
import { authMode, oauthSettings } from "../src/config.js";
import { OAUTH_ENV } from "./helpers.js";

describe("authMode", () => {
  test("keeps the old defaults: dev outside production, proxy inside it", () => {
    expect(authMode({})).toBe("dev");
    expect(authMode({ NODE_ENV: "development" })).toBe("dev");
    expect(authMode({ NODE_ENV: "production" })).toBe("proxy");
  });

  test("takes an explicit mode, and refuses a typo rather than guessing", () => {
    expect(authMode({ AUTH_MODE: "oauth", NODE_ENV: "production" })).toBe("oauth");
    expect(authMode({ AUTH_MODE: "proxy" })).toBe("proxy");
    expect(() => authMode({ AUTH_MODE: "OAuth" })).toThrow("AUTH_MODE must be dev, proxy or oauth");
  });

  test("never allows the dev login in production", () => {
    expect(() => authMode({ AUTH_MODE: "dev", NODE_ENV: "production" })).toThrow("cannot be used");
  });
});

describe("oauthSettings", () => {
  test("derive the callback from APP_URL and keep cookies secure on https", () => {
    expect(oauthSettings(OAUTH_ENV)).toMatchObject({
      redirectUri: "https://app.example.test/api/auth/callback",
      loginPath: "/api/auth/login",
      secureCookies: true,
      sessionMs: 12 * 3_600_000,
      plainHttpIssuer: false,
    });
  });

  test("name every missing variable at once", () => {
    expect(() => oauthSettings({ AUTH_MODE: "oauth" })).toThrow("OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, AUTH_SESSION_SECRET, APP_URL");
  });

  test("refuse a short secret, a bad lifetime, a non-https url and a bad path", () => {
    expect(() => oauthSettings({ ...OAUTH_ENV, AUTH_SESSION_SECRET: "short" })).toThrow("at least 32");
    expect(() => oauthSettings({ ...OAUTH_ENV, AUTH_SESSION_HOURS: "0" })).toThrow("AUTH_SESSION_HOURS");
    expect(() => oauthSettings({ ...OAUTH_ENV, APP_URL: "http://app.example.test" })).toThrow("APP_URL must be https");
    expect(() => oauthSettings({ ...OAUTH_ENV, OIDC_ISSUER: "http://idp.example.test" })).toThrow("OIDC_ISSUER must be https");
    expect(() => oauthSettings({ ...OAUTH_ENV, APP_URL: "nope" })).toThrow("absolute URL");
    expect(() => oauthSettings({ ...OAUTH_ENV, AUTH_CALLBACK_PATH: "//evil.example.test" })).toThrow("AUTH_CALLBACK_PATH");
  });

  test("allow plain http on loopback only, for local work", () => {
    expect(oauthSettings({ ...OAUTH_ENV, APP_URL: "http://localhost:3000", OIDC_ISSUER: "http://127.0.0.1:9000" })).toMatchObject({
      secureCookies: false,
      plainHttpIssuer: true,
    });
  });
});
