import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { FLOW_COOKIE, SESSION_COOKIE, flowToken } from "../src/session.js";
import { OAUTH_ENV, SECRET, useEnv } from "./helpers.js";

const grant = vi.fn();
const userinfo = vi.fn();

vi.mock("openid-client", async (original) => ({
  ...(await original<typeof import("openid-client")>()),
  discovery: async () => ({}),
  buildAuthorizationUrl: (_c: unknown, p: Record<string, string>) => new URL(`https://idp.example.test/authorize?${new URLSearchParams(p)}`),
  authorizationCodeGrant: grant,
  fetchUserInfo: userinfo,
}));

beforeEach(() => {
  useEnv(OAUTH_ENV);
  grant.mockReset();
  userinfo.mockReset();
});
afterEach(() => useEnv({}));

const handlers = () => import("../src/handlers/index.js");
const flow = () => `${FLOW_COOKIE}=${flowToken({ state: "st", verifier: "ver", nonce: "non", returnTo: "/reports?range=7d" }, SECRET, Date.now())}`;
const callback = (cookie?: string, query = "?code=abc&state=st") =>
  new Request(`https://app.example.test/api/auth/callback${query}`, { headers: cookie ? { cookie } : {} });

describe("login", () => {
  test("sends the visitor to the provider with PKCE, state and nonce, and keeps the flow in a cookie that only goes to the callback", async () => {
    const { oauthLoginHandler } = await handlers();
    const res = await oauthLoginHandler(new Request("https://app.example.test/api/auth/login?returnTo=%2Freports%3Frange%3D7d"));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!);
    expect(to.searchParams.get("redirect_uri")).toBe("https://app.example.test/api/auth/callback");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(to.searchParams.get("scope")).toBe("openid email");
    for (const p of ["state", "nonce", "code_challenge"]) expect(to.searchParams.get(p)).toBeTruthy();
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(new RegExp(`${FLOW_COOKIE}=`));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/Path=\/api\/auth\/callback/);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  test("a return path that leaves the site is replaced by /", async () => {
    const { oauthLoginHandler } = await handlers();
    const res = await oauthLoginHandler(new Request("https://app.example.test/api/auth/login?returnTo=https%3A%2F%2Fevil.example.test"));
    const { readFlow } = await import("../src/session.js");
    const token = /g2_auth_flow=([^;]+)/.exec(res.headers.get("set-cookie")!)![1];
    expect(readFlow(token, SECRET, Date.now())?.returnTo).toBe("/");
  });
});

describe("callback", () => {
  test("exchanges the code with the stored state, nonce and verifier, then sets a session and returns where the person was going", async () => {
    grant.mockResolvedValue({ access_token: "at", claims: () => ({ sub: "1", email: "Real@G2.com" }) });
    const { oauthCallbackHandler } = await handlers();
    const res = await oauthCallbackHandler(callback(flow()));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.example.test/reports?range=7d");
    const [, url, checks] = grant.mock.calls[0]!;
    expect((url as URL).href).toBe("https://app.example.test/api/auth/callback?code=abc&state=st");
    expect(checks).toMatchObject({ pkceCodeVerifier: "ver", expectedState: "st", expectedNonce: "non", idTokenExpected: true });
    const cookies = res.headers.getSetCookie().join("\n");
    expect(cookies).toMatch(new RegExp(`${SESSION_COOKIE}=[^;]+;.*Path=/;.*HttpOnly`, "is"));
    expect(cookies).toMatch(new RegExp(`${FLOW_COOKIE}=;`));
    const { sessionEmail } = await import("../src/session.js");
    expect(sessionEmail(new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(cookies)![1], SECRET, Date.now())).toBe("real@g2.com");
  });

  test("reads the email from userinfo when the id token has none, checking the subject", async () => {
    grant.mockResolvedValue({ access_token: "at-1", claims: () => ({ sub: "sub-9" }) });
    userinfo.mockResolvedValue({ sub: "sub-9", email: "real@g2.com", email_verified: true });
    const { oauthCallbackHandler } = await handlers();
    expect((await oauthCallbackHandler(callback(flow()))).status).toBe(307);
    expect(userinfo.mock.calls[0]!.slice(1)).toEqual(["at-1", "sub-9"]);
  });

  test("does not call userinfo when the id token already has the email", async () => {
    grant.mockResolvedValue({ access_token: "at", claims: () => ({ sub: "1", email: "a@g2.com" }) });
    const { oauthCallbackHandler } = await handlers();
    await oauthCallbackHandler(callback(flow()));
    expect(userinfo).not.toHaveBeenCalled();
  });

  test.each([
    ["no flow cookie", undefined],
    ["a flow cookie that is not ours", `${FLOW_COOKIE}=junk.junk`],
  ])("%s is refused without calling the provider", async (_n, cookie) => {
    const { oauthCallbackHandler } = await handlers();
    const res = await oauthCallbackHandler(callback(cookie));
    expect(res.status).toBe(403);
    expect(grant).not.toHaveBeenCalled();
    expect(res.headers.getSetCookie().join("\n")).not.toMatch(new RegExp(`${SESSION_COOKIE}=[^;]+\\.`));
  });

  test("a failed exchange, a missing email or an unverified one sets no session", async () => {
    const { oauthCallbackHandler } = await handlers();
    userinfo.mockResolvedValue({ sub: "1" });
    for (const outcome of [
      () => Promise.reject(new Error("state mismatch")),
      async () => ({ access_token: "at", claims: () => ({ sub: "1" }) }),
      async () => ({ access_token: "at", claims: () => ({ sub: "1", email: "a@g2.com", email_verified: false }) }),
    ]) {
      grant.mockImplementation(outcome);
      const res = await oauthCallbackHandler(callback(flow()));
      expect(res.status).toBe(403);
      expect(res.headers.getSetCookie().join("\n")).not.toMatch(new RegExp(`${SESSION_COOKIE}=[^;]+\\.`));
    }
  });
});

describe("logout", () => {
  test("oauth: clears the session and goes home", async () => {
    const { devLogoutHandler } = await handlers();
    const res = await devLogoutHandler(new Request("https://app.example.test/api/logout"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://app.example.test/");
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`${SESSION_COOKIE}=;`));
  });
});

describe("dev login", () => {
  test("is only available in dev mode", async () => {
    const { devLoginHandler } = await handlers();
    const post = () => new Request("https://app.example.test/api/dev-login", { method: "POST", body: JSON.stringify({ email: "a@g2.com" }) });
    expect((await devLoginHandler(post())).status).toBe(404);
    useEnv({ NODE_ENV: "production" });
    expect((await devLoginHandler(post())).status).toBe(404);
    useEnv({});
    expect((await devLoginHandler(post())).status).toBe(200);
  });
});
