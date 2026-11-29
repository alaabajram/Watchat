import { describe, expect, it } from "vitest";
import { extOf, findSupabaseMediaUrls, imageUrl, isImageExt, providerOf, r2Url, supabaseMediaPath } from "./refs";
import { fitWithin, shrunkName } from "./shrink";

const SB = "https://onllrmoysncxdmbznmqk.supabase.co/storage/v1/object/public/media/TEST02/artwork-1-ab12.png";

describe("storage refs", () => {
  it("knows which provider holds a saved path", () => {
    expect(providerOf("cfimg:2cdc28f0-017a-49c4-9ed7-87056c83901")).toBe("images");
    expect(providerOf("r2:TEST02/clip-1.mp4")).toBe("r2");
    expect(providerOf("TEST02/clip-1.mp4")).toBe("supabase");
  });
  it("builds public links", () => {
    expect(imageUrl("HASH", "abc")).toBe("https://imagedelivery.net/HASH/abc/watchat");
    expect(r2Url("https://media.watchat.pro/", "TEST02/clip 1.mp4")).toBe("https://media.watchat.pro/TEST02/clip%201.mp4");
  });
  it("reads Supabase media links", () => {
    expect(supabaseMediaPath(SB)).toBe("TEST02/artwork-1-ab12.png");
    expect(supabaseMediaPath("https://imagedelivery.net/x/y/watchat")).toBeNull();
    const blob = JSON.stringify({ nodes: [{ media: { url: SB } }, { media: { url: SB } }, { url: "https://x.supabase.co/storage/v1/object/public/media/a/b.mp4" }] });
    expect(findSupabaseMediaUrls(blob)).toEqual([SB, "https://x.supabase.co/storage/v1/object/public/media/a/b.mp4"]);
  });
  it("sends pictures to Images and the rest to R2", () => {
    expect(isImageExt(extOf(SB))).toBe(true);
    expect(isImageExt(extOf("a/b.mp4"))).toBe(false);
    expect(isImageExt(extOf("a/b.vtt"))).toBe(false);
  });
});

describe("shrinking pictures before upload", () => {
  it("brings the longest side down and never enlarges", () => {
    expect(fitWithin(4000, 6472, 1600)).toEqual({ w: 989, h: 1600 });
    expect(fitWithin(6000, 3000, 2000)).toEqual({ w: 2000, h: 1000 });
    expect(fitWithin(800, 1294, 1600)).toEqual({ w: 800, h: 1294 });
  });
  it("renames to the new format", () => {
    expect(shrunkName("The Fool.PNG", "image/webp")).toBe("The Fool.webp");
    expect(shrunkName("ace_of_cups.jpeg", "image/jpeg")).toBe("ace_of_cups.jpg");
    expect(shrunkName("m13", "image/webp")).toBe("m13.webp");
  });
});
