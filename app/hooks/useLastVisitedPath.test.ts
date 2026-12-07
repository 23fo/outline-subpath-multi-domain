import { getCookie, removeCookie } from "tiny-cookie";
import sharedEnv from "@shared/env";
import { setPostLoginPath } from "./useLastVisitedPath";

const originalBasePath = sharedEnv.BASE_PATH;
const key = "postLoginRedirectPath";

describe("setPostLoginPath", () => {
  beforeEach(() => {
    sharedEnv.BASE_PATH = originalBasePath;
    window.history.replaceState({}, "", "/");
    sessionStorage.clear();
    removeCookie(key);
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/settings/");
    document.cookie = `${key}=; Max-Age=0; Path=/settings`;
    window.history.replaceState({}, "", "/");
    sharedEnv.BASE_PATH = originalBasePath;
  });

  it("stores the path in session storage and the shared cookie", () => {
    setPostLoginPath("/doc/a");

    expect(sessionStorage.getItem(key)).toBe("/doc/a");
    expect(getCookie(key)).toBe("/doc/a");
  });

  it("does not change the shared cookie when tabOnly is set", () => {
    setPostLoginPath("/doc/a");
    setPostLoginPath("/doc/b", { tabOnly: true });

    expect(sessionStorage.getItem(key)).toBe("/doc/b");
    expect(getCookie(key)).toBe("/doc/a");
  });

  it("ignores paths that are not allowed as a login redirect", () => {
    setPostLoginPath("/home", { tabOnly: true });

    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it("stores tab-only redirects under a subpath without overwriting the shared cookie", () => {
    sharedEnv.BASE_PATH = "/settings";
    window.history.replaceState({}, "", "/settings/");
    setPostLoginPath("/search?query=shared");

    setPostLoginPath("/doc/private?query=test", { tabOnly: true });

    expect(sessionStorage.getItem(key)).toBe("/doc/private?query=test");
    expect(getCookie(key)).toBe("/search?query=shared");
  });

  it("preserves an application route that begins with the base path", () => {
    sharedEnv.BASE_PATH = "/settings";
    window.history.replaceState({}, "", "/settings/authentication");

    setPostLoginPath("/settings/authentication?connected=true");

    expect(sessionStorage.getItem(key)).toBe(
      "/settings/authentication?connected=true"
    );
    expect(getCookie(key)).toBe("/settings/authentication?connected=true");

    window.history.replaceState({}, "", "/");
    expect(getCookie(key)).toBeNull();
  });
});
