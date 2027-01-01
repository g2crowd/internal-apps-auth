import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SESSION_COOKIE, sessionToken } from "../src/session.js";
import { OAUTH_ENV, SECRET, useEnv } from "./helpers.js";

const jar = new Map<string, string>();
const incoming = new Headers();
const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT ${to}`);
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined) }),
  headers: async () => incoming,
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

beforeEach(() => {
  jar.clear();
  for (const k of [...incoming.keys()]) incoming.delete(k);
  redirect.mockClear();
});
afterEach(() => useEnv({}));

const gate = async (path?: string) => (await import("../src/gate.js")).requireAuth(path);

describe("requireAuth", () => {
  test("dev: returns the dev cookie email, else redirects to the dev login", async () => {
    useEnv({});
    jar.set("g2_dev_session", "a@g2.com");
    expect(await gate()).toBe("a@g2.com");
    jar.clear();
    await expect(gate("/dev-login")).rejects.toThrow("REDIRECT /dev-login");
  });

  test("proxy: returns the header email, else redirects home", async () => {
    useEnv({ NODE_ENV: "production" });
    incoming.set("x-authentik-email", "a@g2.com");
    expect(await gate()).toBe("a@g2.com");
    incoming.delete("x-authentik-email");
    await expect(gate()).rejects.toThrow("REDIRECT /");
  });

  test("oauth: returns the session email, else redirects to the sign-in route", async () => {
    useEnv(OAUTH_ENV);
    jar.set(SESSION_COOKIE, sessionToken("real@g2.com", SECRET, Date.now(), 3_600_000));
    expect(await gate()).toBe("real@g2.com");
    jar.clear();
    incoming.set("x-authentik-email", "boss@g2.com");
    await expect(gate()).rejects.toThrow("REDIRECT /api/auth/login");
  });
});
