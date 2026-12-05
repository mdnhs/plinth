import { beforeEach, describe, expect, it, vi } from "vitest";

const headersFn = vi.fn();
const redirectFn = vi.fn((url: string) => {
  throw Object.assign(new Error("NEXT_REDIRECT"), { url });
});
vi.mock("next/headers", () => ({ headers: () => headersFn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectFn(url) }));
const calls: string[] = [];
const connectionFn = vi.fn(async () => {
  calls.push("connection");
});
vi.mock("next/server", () => ({ connection: () => connectionFn() }));

const getSession = vi.fn();
const fakeAuth = {
  api: { getSession },
  $context: Promise.resolve({
    createAuthCookie: (name: string) => ({ name: `__Secure-better-auth.${name}` }),
  }),
};
// The access rule itself (AUTH-044) is tested in the auth feature; here a session "passes" when the fake user is
// flagged, so the guard's state mapping is what is under test.
vi.mock("@/features/auth", () => ({
  getAuth: () => fakeAuth,
  resolveOwnerSession: async (auth: typeof fakeAuth, headers: Headers) => {
    const session = await auth.api.getSession({ headers });
    return session?.user.twoFactorEnabled
      ? { owner: { id: session.user.id, email: session.user.email }, sessionId: "s1", headers }
      : null;
  },
}));

const {
  resolveAdminSession,
  getAdminSession,
  requireAdminPage,
  requireSignInPage,
  ADMIN_PATH_HEADER,
} = await import("../server/guard");

const user = (twoFactorEnabled: boolean) => ({
  user: { id: "u1", email: "o@example.test", twoFactorEnabled },
  session: { id: "s1" },
});

beforeEach(() => {
  calls.length = 0;
  connectionFn.mockClear();
  getSession.mockReset();
  headersFn.mockReset();
  redirectFn.mockClear();
});

describe("resolveAdminSession", () => {
  it("[ADM-004] no session and no challenge cookie is signed_out", async () => {
    getSession.mockResolvedValue(null);
    await expect(resolveAdminSession(new Headers(), fakeAuth as never)).resolves.toEqual({
      state: "signed_out",
    });
  });

  it("[ADM-004] a session that requireOwner would refuse (second factor not passed) is signed_out", async () => {
    getSession.mockResolvedValue(user(false));
    await expect(resolveAdminSession(new Headers(), fakeAuth as never)).resolves.toEqual({
      state: "signed_out",
    });
  });

  it("[ADM-005] the Better Auth two_factor cookie without a session is two_factor_pending", async () => {
    getSession.mockResolvedValue(null);
    const headers = new Headers({ cookie: "x=1; __Secure-better-auth.two_factor=abc.sig" });
    await expect(resolveAdminSession(headers, fakeAuth as never)).resolves.toEqual({
      state: "two_factor_pending",
    });
  });

  it("[ADM-005] an empty or differently named challenge cookie does not count", async () => {
    getSession.mockResolvedValue(null);
    for (const cookie of [
      "__Secure-better-auth.two_factor=",
      "better-auth.two_factor_x=1",
      "evil__Secure-better-auth.two_factor=1",
    ]) {
      await expect(
        resolveAdminSession(new Headers({ cookie }), fakeAuth as never),
      ).resolves.toEqual({ state: "signed_out" });
    }
  });

  it("[ADM-006] a valid owner session wins over a stale challenge cookie", async () => {
    getSession.mockResolvedValue(user(true));
    const headers = new Headers({ cookie: "__Secure-better-auth.two_factor=abc" });
    await expect(resolveAdminSession(headers, fakeAuth as never)).resolves.toEqual({
      state: "owner",
      owner: { id: "u1", email: "o@example.test" },
    });
    expect(getSession).toHaveBeenCalledWith({ headers });
  });

  it("[ADM-008] getAdminSession reads the request headers through next/headers", async () => {
    const headers = new Headers();
    headersFn.mockResolvedValue(headers);
    getSession.mockResolvedValue(user(true));
    await expect(getAdminSession()).resolves.toMatchObject({ state: "owner" });
    expect(getSession).toHaveBeenCalledWith({ headers });
  });
});

describe("requireAdminPage", () => {
  it("[ADM-008] returns the owner and redirects nothing for a signed-in request", async () => {
    headersFn.mockResolvedValue(new Headers());
    getSession.mockResolvedValue(user(true));
    await expect(requireAdminPage("/admin/settings")).resolves.toEqual({
      id: "u1",
      email: "o@example.test",
    });
    expect(redirectFn).not.toHaveBeenCalled();
  });

  it("[ADM-004] redirects a signed-out request to sign-in with next, before any data is read", async () => {
    headersFn.mockResolvedValue(new Headers());
    getSession.mockResolvedValue(null);
    await expect(requireAdminPage("/admin/settings?x=1")).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/sign-in?next=%2Fadmin%2Fsettings%3Fx%3D1");
  });

  it("[ADM-004] an unsafe next given to the guard is replaced by /admin", async () => {
    headersFn.mockResolvedValue(new Headers());
    getSession.mockResolvedValue(null);
    await expect(requireAdminPage("//evil.example")).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/sign-in?next=%2Fadmin");
  });

  it("[ADM-005] redirects a pending challenge to the code page", async () => {
    headersFn.mockResolvedValue(new Headers({ cookie: "__Secure-better-auth.two_factor=a" }));
    getSession.mockResolvedValue(null);
    await expect(requireAdminPage("/admin")).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/sign-in/code?next=%2Fadmin");
  });

  it("[ADM-008] falls back to the path the proxy forwarded when no next is given", async () => {
    headersFn.mockResolvedValue(new Headers({ [ADMIN_PATH_HEADER]: "/admin/seo" }));
    getSession.mockResolvedValue(null);
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/sign-in?next=%2Fadmin%2Fseo");
  });
});

describe("requireSignInPage", () => {
  it("[ADM-006] a signed-in owner on sign-in goes to the forwarded next", async () => {
    headersFn.mockResolvedValue(
      new Headers({ [ADMIN_PATH_HEADER]: "/admin/sign-in?next=%2Fadmin%2Fseo" }),
    );
    getSession.mockResolvedValue(user(true));
    await expect(requireSignInPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/seo");
  });

  it("[ADM-005] the code page without a challenge goes to sign-in", async () => {
    headersFn.mockResolvedValue(new Headers({ [ADMIN_PATH_HEADER]: "/admin/sign-in/code" }));
    getSession.mockResolvedValue(null);
    await expect(requireSignInPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectFn).toHaveBeenCalledWith("/admin/sign-in");
  });

  it("[ADM-005] signed-out sign-in renders (no redirect) and returns the session state", async () => {
    headersFn.mockResolvedValue(new Headers({ [ADMIN_PATH_HEADER]: "/admin/sign-in" }));
    getSession.mockResolvedValue(null);
    await expect(requireSignInPage()).resolves.toEqual({ state: "signed_out" });
    expect(redirectFn).not.toHaveBeenCalled();
  });
});

describe("request-time rendering (ADM-009)", () => {
  it("[ADM-009] the page guards opt into request-time rendering before the uncached session read", async () => {
    headersFn.mockResolvedValue(new Headers({ [ADMIN_PATH_HEADER]: "/admin" }));
    getSession.mockImplementation(async () => {
      calls.push("getSession");
      return user(true);
    });
    await requireAdminPage();
    expect(calls).toEqual(["connection", "getSession"]);
    calls.length = 0;
    await getAdminSession();
    expect(calls).toEqual(["connection", "getSession"]);
    calls.length = 0;
    getSession.mockImplementation(async () => {
      calls.push("getSession");
      return null;
    });
    headersFn.mockResolvedValue(new Headers({ [ADMIN_PATH_HEADER]: "/admin/sign-in" }));
    await requireSignInPage();
    expect(calls).toEqual(["connection", "getSession"]);
  });
});
