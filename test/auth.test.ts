import { afterEach, describe, expect, test, vi } from "vitest";
import { getApiAuth, getSession } from "../src/auth.js";
import { SESSION_COOKIE, flowToken, sessionToken } from "../src/session.js";
import { OAUTH_ENV, SECRET, req, useEnv } from "./helpers.js";

const NOW = Date.now();
const session = (email: string) => `${SESSION_COOKIE}=${sessionToken(email, SECRET, NOW, 3_600_000)}`;

afterEach(() => useEnv({}));

describe("dev mode", () => {
  test("reads the dev cookie, and ignores the proxy header", () => {
    useEnv({ AUTH_MODE: "dev" });
    expect(getSession(req({ cookie: "g2_dev_session=a%40g2.com" }))).toEqual({ email: "a@g2.com" });
    expect(getSession(req({ "x-authentik-email": "a@g2.com" }))).toBeNull();
  });

  test("is the default outside production, so existing apps keep working", () => {
    useEnv({});
    expect(getSession(req({ cookie: "g2_dev_session=a%40g2.com" }))).toEqual({ email: "a@g2.com" });
  });

  test("getApiAuth still accepts the proxy header in dev, as before", async () => {
    useEnv({});
    expect(await getApiAuth(req({ "x-auth-request-email": "p@g2.com" }))).toEqual({ email: "p@g2.com" });
  });
});

describe("proxy mode", () => {
  test("reads either proxy header and ignores cookies, and is the default in production", () => {
    useEnv({ NODE_ENV: "production" });
    expect(getSession(req({ "x-authentik-email": "a@g2.com" }))).toEqual({ email: "a@g2.com" });
    expect(getSession(req({ "x-auth-request-email": "b@g2.com" }))).toEqual({ email: "b@g2.com" });
    expect(getSession(req({ cookie: "g2_dev_session=a%40g2.com" }))).toBeNull();
    expect(getSession(req({ cookie: session("a@g2.com") }))).toBeNull();
  });
});

describe("oauth mode", () => {
  test("reads the signed session cookie", async () => {
    useEnv(OAUTH_ENV);
    expect(getSession(req({ cookie: session("Real@g2.com") }))).toEqual({ email: "real@g2.com" });
    expect(await getApiAuth(req({ cookie: session("real@g2.com") }))).toEqual({ email: "real@g2.com" });
  });

  test("never trusts a proxy header, the dev cookie, or a forged session", async () => {
    useEnv(OAUTH_ENV);
    const forged = `${SESSION_COOKIE}=${Buffer.from(JSON.stringify({ email: "boss@g2.com", exp: NOW + 1e9 })).toString("base64url")}.AAAA`;
    for (const headers of [{ "x-authentik-email": "boss@g2.com" }, { "x-auth-request-email": "boss@g2.com" }, { cookie: "g2_dev_session=boss%40g2.com" }, { cookie: forged }]) {
      expect(getSession(req(headers))).toBeNull();
      expect(await getApiAuth(req(headers))).toBeNull();
    }
  });

  test("a sign-in flow cookie is not a session", () => {
    useEnv(OAUTH_ENV);
    const flow = flowToken({ state: "s", verifier: "v", nonce: "n", returnTo: "/" }, SECRET, NOW);
    expect(getSession(req({ cookie: `${SESSION_COOKIE}=${flow}` }))).toBeNull();
  });

  test("a bearer token still works through verifyToken", async () => {
    useEnv(OAUTH_ENV);
    const verifyToken = vi.fn(async (t: string) => (t === "good" ? "svc@g2.com" : null));
    expect(await getApiAuth(req({ authorization: "Bearer good" }), { verifyToken })).toEqual({ email: "svc@g2.com" });
    expect(await getApiAuth(req({ authorization: "Bearer bad" }), { verifyToken })).toBeNull();
  });

  test("is refused loudly when it is not configured, not silently signed out", () => {
    useEnv({ AUTH_MODE: "oauth" });
    expect(() => getSession(req())).toThrow("AUTH_MODE=oauth needs");
  });
});
