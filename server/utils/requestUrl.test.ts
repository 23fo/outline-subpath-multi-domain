import env from "@server/env";
import {
  getAllowedOrigins,
  getRequestAppUrl,
  getTeamUrlForRequest,
  isAllowedOrigin,
  localizeAppUrl,
  matchConfiguredAppUrl,
} from "./requestUrl";

const originalUrl = env.URL;

afterEach(() => {
  env.URL = originalUrl;
});

describe("requestUrl", () => {
  beforeEach(() => {
    env.URL =
      "https://pub.example.com/outline,http://10.0.0.5:3000/outline,https://alt.example.com:8443/outline";
  });

  it("returns all allowed origins without duplicates", () => {
    expect(getAllowedOrigins()).toEqual([
      "https://pub.example.com",
      "http://10.0.0.5:3000",
      "https://alt.example.com:8443",
    ]);
  });

  it("validates origins strictly by exact match", () => {
    expect(isAllowedOrigin("https://pub.example.com")).toBe(true);
    expect(isAllowedOrigin("http://10.0.0.5:3000")).toBe(true);
    expect(isAllowedOrigin("https://alt.example.com:8443")).toBe(true);
    expect(isAllowedOrigin("https://pub")).toBe(false);
    expect(isAllowedOrigin("http://pub.example.com")).toBe(false);
    expect(isAllowedOrigin("https://evil.example.com")).toBe(false);
    expect(isAllowedOrigin(undefined)).toBe(false);
  });

  it("matches exact origin and falls back to unique protocol+hostname when proxy strips port", () => {
    expect(
      matchConfiguredAppUrl({
        protocol: "http",
        host: "10.0.0.5:3000",
        hostname: "10.0.0.5",
      })
    ).toBe("http://10.0.0.5:3000/outline");

    expect(
      matchConfiguredAppUrl({
        protocol: "https",
        host: "alt.example.com",
        hostname: "alt.example.com",
      })
    ).toBe("https://alt.example.com:8443/outline");

    expect(
      matchConfiguredAppUrl({
        protocol: "http",
        host: "pub.example.com",
        hostname: "pub.example.com",
      })
    ).toBeUndefined();
  });

  it("does not guess a port when multiple entries share protocol and hostname", () => {
    env.URL = "https://same.example.com:8443,https://same.example.com:9443";

    expect(
      matchConfiguredAppUrl({
        protocol: "https",
        host: "same.example.com",
        hostname: "same.example.com",
      })
    ).toBeUndefined();
  });

  it("falls back to primary env.URL for untrusted hosts", () => {
    expect(
      getRequestAppUrl({
        protocol: "https",
        host: "untrusted.example.com",
        hostname: "untrusted.example.com",
      })
    ).toBe("https://pub.example.com/outline");
  });

  it("keeps self-hosted redirects on the matched entry URL unless team.domain is set", () => {
    const ctx = {
      protocol: "http",
      host: "10.0.0.5:3000",
      hostname: "10.0.0.5",
    };

    expect(
      getTeamUrlForRequest(ctx, {
        domain: null,
        url: "https://pub.example.com/outline",
      })
    ).toBe("http://10.0.0.5:3000/outline");

    expect(
      getTeamUrlForRequest(ctx, {
        domain: "custom.example.com",
        url: "https://custom.example.com/outline",
      })
    ).toBe("https://custom.example.com/outline");
  });

  it("localizes primary-prefixed URLs while leaving external URLs unchanged", () => {
    const ctx = {
      protocol: "http",
      host: "10.0.0.5:3000",
      hostname: "10.0.0.5",
    };

    expect(
      localizeAppUrl(
        "https://pub.example.com/outline/api/files.get?sig=abc",
        ctx
      )
    ).toBe("http://10.0.0.5:3000/outline/api/files.get?sig=abc");

    expect(
      localizeAppUrl(
        "https://s3.amazonaws.com/bucket/key?X-Amz-Signature=1",
        ctx
      )
    ).toBe("https://s3.amazonaws.com/bucket/key?X-Amz-Signature=1");
  });
});
