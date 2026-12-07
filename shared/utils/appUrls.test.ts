import env from "../env";
import { getAppUrl, getAppUrls, parseAppUrls } from "./appUrls";

const originalUrl = env.URL;
const originalUrls = env.URLS;

afterEach(() => {
  if (originalUrl === undefined) {
    delete env.URL;
  } else {
    env.URL = originalUrl;
  }
  if (originalUrls === undefined) {
    delete env.URLS;
  } else {
    env.URLS = originalUrls;
  }
});

describe("appUrls", () => {
  describe("parseAppUrls", () => {
    it("parses comma-separated URLs and strips trailing slashes", () => {
      expect(
        parseAppUrls(
          " https://pub.example.com/outline/ , http://10.0.0.5:3000/outline "
        )
      ).toEqual([
        "https://pub.example.com/outline",
        "http://10.0.0.5:3000/outline",
      ]);
    });

    it("deduplicates entries while preserving order", () => {
      expect(
        parseAppUrls([
          "https://a.example.com/",
          "https://b.example.com",
          "https://a.example.com",
        ])
      ).toEqual(["https://a.example.com", "https://b.example.com"]);
    });

    it("returns an empty array for empty input", () => {
      expect(parseAppUrls(undefined)).toEqual([]);
      expect(parseAppUrls("")).toEqual([]);
    });
  });

  describe("getAppUrls & getAppUrl", () => {
    it("reads multiple URLs from a comma-separated env.URL", () => {
      delete env.URLS;
      env.URL = "https://pub.example.com/outline,http://10.0.0.5:3000/outline";

      expect(getAppUrls()).toEqual([
        "https://pub.example.com/outline",
        "http://10.0.0.5:3000/outline",
      ]);
      expect(getAppUrl()).toBe("https://pub.example.com/outline");
    });

    it("returns all URLs from env.URLS when active env.URL is part of it", () => {
      env.URL = "http://10.0.0.5:3000/outline";
      env.URLS = [
        "https://pub.example.com/outline",
        "http://10.0.0.5:3000/outline",
      ];

      expect(getAppUrls()).toEqual([
        "https://pub.example.com/outline",
        "http://10.0.0.5:3000/outline",
      ]);
      expect(getAppUrl()).toBe("http://10.0.0.5:3000/outline");
    });

    it("prefers env.URL when mutated independently of env.URLS", () => {
      env.URLS = ["https://pub.example.com"];
      env.URL = "https://override.example.com";

      expect(getAppUrls()).toEqual(["https://override.example.com"]);
      expect(getAppUrl()).toBe("https://override.example.com");
    });
  });
});
