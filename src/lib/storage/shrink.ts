// Pictures are made smaller in the browser before upload, so any size can be chosen: the longest side is brought
// down to `maxSide` and the file re-encoded as WebP (JPEG where the browser can't write WebP). Nothing leaves the
// computer until upload. `fitWithin` / `shrunkName` are pure (tests in storage.test.ts).

/** The size a picture is drawn at so its longest side is at most `max` (never enlarged). */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** The file name after re-encoding: same name, new extension. */
export function shrunkName(name: string, type: string): string {
  const ext = type === "image/webp" ? "webp" : "jpg";
  const base = name.replace(/\.[^./\\]+$/, "") || "picture";
  return `${base}.${ext}`;
}

/** Already fine as it is: small enough and not larger than allowed. */
const SMALL = 1.5 * 1024 * 1024;
/** Cloudflare Images refuses pictures over 10 MB; stay well below. */
const CEILING = 9 * 1024 * 1024;

const STILL = /^image\/(png|jpeg|webp)$/i;
const STILL_EXT = /\.(png|jpe?g|webp)$/i;

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * A smaller copy of a still picture (PNG / JPEG / WebP), or the file itself when it's already small and not over
 * `maxSide`, or when the browser can't read it. GIFs and other files are returned untouched.
 */
export async function shrinkImage(file: File, maxSide = 2000, quality = 0.86): Promise<File> {
  if (!STILL.test(file.type) && !STILL_EXT.test(file.name)) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  try {
    const { w, h } = fitWithin(bmp.width, bmp.height, maxSide);
    if (w === bmp.width && h === bmp.height && file.size <= SMALL) return file;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    let q = quality;
    for (let attempt = 0; attempt < 4; attempt++, q -= 0.12) {
      let blob = await encode(canvas, "image/webp", q);
      // Some browsers (older Safari) quietly write PNG when asked for WebP: use JPEG there.
      if (!blob || blob.type !== "image/webp") blob = await encode(canvas, "image/jpeg", q);
      if (!blob) return file;
      if (blob.size <= CEILING) {
        if (w === bmp.width && blob.size >= file.size) return file;
        return new File([blob], shrunkName(file.name, blob.type), { type: blob.type, lastModified: Date.now() });
      }
    }
    throw new Error("This picture is too detailed to make small enough. Try a smaller copy.");
  } finally {
    bmp.close();
  }
}

/** "4.2 MB" for messages. */
export const mb = (bytes: number) => `${(bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 1 : 0)} MB`;
