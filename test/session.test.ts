import { describe, expect, test } from "vitest";
import { flowToken, readCookie, readFlow, safeReturnPath, seal, sessionEmail, sessionToken, unseal } from "../src/session.js";
import { SECRET, req } from "./helpers.js";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;

describe("session cookies", () => {
  test("round-trip until they expire, with the email normalised", () => {
    const token = sessionToken(" Real@G2.com ", SECRET, NOW, HOUR);
    expect(sessionEmail(token, SECRET, NOW + 1)).toBe("real@g2.com");
    expect(sessionEmail(token, SECRET, NOW + HOUR - 1)).toBe("real@g2.com");
    expect(sessionEmail(token, SECRET, NOW + HOUR)).toBeNull();
  });

  test("a tampered, truncated, extended or foreign-secret token is no session", () => {
    const token = sessionToken("a@g2.com", SECRET, NOW, HOUR);
    const [body, sig] = token.split(".") as [string, string];
    const forged = Buffer.from(JSON.stringify({ email: "boss@g2.com", exp: NOW + 1e9 })).toString("base64url");
    expect(sessionEmail(`${forged}.${sig}`, SECRET, NOW)).toBeNull();
    expect(sessionEmail(`${body}.${sig.slice(0, -2)}AA`, SECRET, NOW)).toBeNull();
    expect(sessionEmail(body, SECRET, NOW)).toBeNull();
    expect(sessionEmail(`${token}.x`, SECRET, NOW)).toBeNull();
    expect(sessionEmail(null, SECRET, NOW)).toBeNull();
    expect(sessionEmail(token, "y".repeat(40), NOW)).toBeNull();
  });

  test("the purpose is part of the signature, so a flow cookie is not a session", () => {
    const flow = { state: "s", verifier: "v", nonce: "n", returnTo: "/" };
    expect(sessionEmail(flowToken(flow, SECRET, NOW), SECRET, NOW)).toBeNull();
    expect(readFlow(sessionToken("a@g2.com", SECRET, NOW, HOUR), SECRET, NOW)).toBeNull();
    expect(unseal("flow", seal("session", { a: 1 }, SECRET, NOW + 1000), SECRET, NOW)).toBeNull();
  });

  test("a flow lasts ten minutes and re-checks where it returns to", () => {
    const flow = flowToken({ state: "s", verifier: "v", nonce: "n", returnTo: "/reports?range=7d" }, SECRET, NOW);
    expect(readFlow(flow, SECRET, NOW + 1000)).toEqual({ state: "s", verifier: "v", nonce: "n", returnTo: "/reports?range=7d" });
    expect(readFlow(flow, SECRET, NOW + 10 * 60_000)).toBeNull();
    expect(readFlow(seal("flow", { state: "s", verifier: "v", nonce: "n", returnTo: "https://evil.example.test" }, SECRET, NOW + 1000), SECRET, NOW)?.returnTo).toBe("/");
    expect(readFlow(seal("flow", { state: "s" }, SECRET, NOW + 1000), SECRET, NOW)).toBeNull();
  });
});

describe("safeReturnPath", () => {
  test.each(["/", "/admin", "/admin?range=7d", "/a/b?c=d"])("%s is kept", (p) => expect(safeReturnPath(p)).toBe(p));
  test.each([null, undefined, "", "admin", "//evil.example.test", "https://evil.example.test", "/\\evil.example.test", "/x\n/y", "/api/auth/callback?code=1", "/api/auth/login"])(
    "%p becomes /",
    (p) => expect(safeReturnPath(p)).toBe("/"),
  );
});

describe("readCookie", () => {
  test("finds a cookie by exact name among several", () => {
    expect(readCookie(req({ cookie: "a=1; g2_session=abc; b=2" }), "g2_session")).toBe("abc");
    expect(readCookie(req({ cookie: "xg2_session=nope" }), "g2_session")).toBeNull();
    expect(readCookie(req(), "g2_session")).toBeNull();
  });
});
