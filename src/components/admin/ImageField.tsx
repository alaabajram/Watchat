"use client";

// A picture box for plain admin forms: uploads straight to storage (Cloudflare Images when set up) and keeps
// the stored path in a hidden input named `name`, so the server action saves a path it can check, never a URL.

import { useState } from "react";
import { createPlayUpload } from "@/app/admin/play-actions";
import { sendUpload } from "@/lib/storage/send";
import { mb, shrinkImage } from "@/lib/storage/shrink";

const MOTION_MAX = 15 * 1048576;

/**
 * Any size can be chosen: still pictures are made smaller in the browser first (longest side `maxSide`, WebP), and a
 * GIF / clip over 15 MB is turned into a light looping MP4 (ffmpeg in the browser). Voice notes stay under 5 MB.
 */
export function ImageField({ name, label, hint, path, url, ratio = "16 / 9", kind = "image", maxSide = 2000 }: { name: string; label: string; hint?: string; path: string | null; url: string | null; ratio?: string; kind?: "image" | "audio" | "motion"; maxSide?: number }) {
  const audio = kind === "audio";
  const motion = kind === "motion";
  const isVideo = (u: string | null, v: string) => /\.(mp4|webm)(\?|$)/i.test(v || u || "");
  const [value, setValue] = useState(path ?? "");
  const [preview, setPreview] = useState(url);
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 180 }}>
      <strong style={{ fontSize: 14 }}>{label}</strong>
      {hint ? <span className="muted" style={{ fontSize: 12 }}>{hint}</span> : null}
      <input type="hidden" name={name} value={value} />
      {audio ? (
        preview ? (
          <audio src={preview} controls preload="metadata" style={{ width: 240 }} />
        ) : (
          <span className="muted" style={{ fontSize: 12 }}>No voice note</span>
        )
      ) : (
      <div style={{ width: 200, aspectRatio: ratio, borderRadius: 12, overflow: "hidden", background: "#13101a", display: "grid", placeItems: "center", border: "1px solid var(--a-line, #ddd)" }}>
        {preview ? (
          isVideo(preview, value) ? (
            <video src={preview} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          )
        ) : (
          <span className="muted" style={{ fontSize: 12 }}>No picture (emoji shows)</span>
        )}
      </div>
      )}
      <div className="row">
        <label className="abtn secondary" style={{ cursor: "pointer" }}>
          Upload
          <input
            type="file"
            accept={audio ? "audio/mpeg,audio/mp4,audio/x-m4a,audio/wav" : motion ? "image/gif,image/webp,image/png,image/jpeg,video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}
            style={{ display: "none" }}
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (!picked) return;
              if (audio && picked.size > 5 * 1048576) {
                setStatus("Keep voice notes under 5 MB.");
                return;
              }
              try {
                let f = picked;
                if (!audio) {
                  const animated = /\.(gif|mp4|webm)$/i.test(picked.name) || /^(image\/gif|video\/)/.test(picked.type);
                  if (animated && picked.size > MOTION_MAX) {
                    const { loopForWeb } = await import("./compress");
                    f = await loopForWeb(picked, MOTION_MAX, (p) => setStatus(`${p.stage} ${p.pct ? `${p.pct}%` : ""}`));
                  } else if (!animated) {
                    setStatus("Making it lighter…");
                    f = await shrinkImage(picked, maxSide);
                  }
                }
                setStatus(f === picked ? "Uploading…" : `Uploading (${mb(picked.size)} → ${mb(f.size)})…`);
                const target = await createPlayUpload((f.name.split(".").pop() ?? "").toLowerCase());
                await sendUpload(target, f);
                setValue(target.path);
                setPreview(target.publicUrl);
                setStatus("Uploaded — save to apply.");
              } catch (err) {
                setStatus(err instanceof Error ? err.message : "Upload failed");
              }
            }}
          />
        </label>
        {value ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setValue("");
              setPreview(null);
              setStatus("Removed — save to apply.");
            }}
          >
            Remove
          </button>
        ) : null}
      </div>
      {status ? <span className="muted" style={{ fontSize: 12 }}>{status}</span> : null}
    </div>
  );
}
