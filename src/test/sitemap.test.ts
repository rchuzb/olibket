import { createRouter } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { sitemapStaticPaths, sitemapXML } from "@/lib/sitemap";

describe("Public sitemap", () => {
  it("includes the public overview and guide, not account or integration screens", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(sitemapStaticPaths(router)).toEqual(["/", "/yoriqnoma"]);
  });
  it("uses the public domain without fabricated modification dates", () => {
    const xml = sitemapXML("https://olibket.com", [{ path: "/yoriqnoma" }]);
    expect(xml).toContain("<loc>https://olibket.com/yoriqnoma</loc>");
    expect(xml).not.toContain("lastmod");
  });
  it.each(["//outside.invalid", "/../private", "/uy?account=1", "/guide#step", "/\\outside.invalid"])("rejects unsafe path %s", path => {
    expect(() => sitemapXML("https://olibket.com", [{ path }])).toThrow("Invalid sitemap path");
  });
});