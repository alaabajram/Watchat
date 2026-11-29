"use client";

// Upload the whole Tarot deck at once: drop or choose all the pictures; each file is matched to its card by name
// (the_fool.jpg, 00-fool.png, ace_of_cups.webp, queen-of-swords.jpg, m13.jpg / c01.jpg…). Unmatched files can be
// assigned by hand before uploading. Pictures go to Cloudflare Images (or the fallback storage) and are saved per card.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPlayUpload } from "@/app/admin/play-actions";
import { saveTarotImagesAction } from "@/app/admin/tarot-actions";
import { sendUpload } from "@/lib/storage/send";
import { shrinkImage } from "@/lib/storage/shrink";
import { CARDS } from "@/lib/tarot/cards";
import { cardFromFileName } from "@/lib/tarot/engine";

type Item = { file: File; card: string; status: "ready" | "shrinking" | "uploading" | "done" | "error"; error?: string; url: string };
/** Card pictures are stored at most this tall (about 0.62 : 1 → ~1000 × 1600), any size can be chosen. */
const CARD_MAX_SIDE = 1600;
const EXT = /\.(png|jpe?g|webp)$/i;

export function TarotDeckUpload({ have }: { have: string[] }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [drag, setDrag] = useState(false);

  const add = (files: FileList | File[]) => {
    const list = [...files].filter((f) => EXT.test(f.name));
    setMsg(list.length ? "" : "Choose JPG, PNG or WebP pictures.");
    setItems((cur) => {
      const next = [...cur];
      for (const file of list) {
        if (next.some((x) => x.file.name === file.name && x.file.size === file.size)) continue;
        next.push({ file, card: cardFromFileName(file.name) ?? "", status: "ready", url: URL.createObjectURL(file) });
      }
      return next.sort((a, b) => (a.card || "zz").localeCompare(b.card || "zz"));
    });
  };

  const dupes = new Set(items.map((i) => i.card).filter((c, i, all) => c && all.indexOf(c) !== i));
  const ready = items.filter((i) => i.card && !dupes.has(i.card) && i.status !== "done");
  const matched = new Set(items.filter((i) => i.card).map((i) => i.card));
  const missing = CARDS.filter((c) => !matched.has(c.id) && !have.includes(c.id));

  const upload = async () => {
    setBusy(true);
    setMsg("");
    const saved: { card: string; path: string }[] = [];
    // A few at a time keeps it quick without overwhelming the connection.
    const queue = [...ready];
    const work = async () => {
      for (let it = queue.shift(); it; it = queue.shift()) {
        const item = it;
        setItems((cur) => cur.map((x) => (x.file === item.file ? { ...x, status: "shrinking" } : x)));
        try {
          // Made smaller in the browser first, so a deck of large scans uploads quickly.
          const file = await shrinkImage(item.file, CARD_MAX_SIDE);
          setItems((cur) => cur.map((x) => (x.file === item.file ? { ...x, status: "uploading" } : x)));
          const ext = file.name.split(".").pop()!.toLowerCase();
          const target = await createPlayUpload(ext);
          await sendUpload(target, file);
          saved.push({ card: item.card, path: target.path });
          setItems((cur) => cur.map((x) => (x.file === item.file ? { ...x, status: "done" } : x)));
        } catch (e) {
          setItems((cur) => cur.map((x) => (x.file === item.file ? { ...x, status: "error", error: e instanceof Error ? e.message : "failed" } : x)));
        }
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    for (let i = 0; i < saved.length; i += 100) {
      const r = await saveTarotImagesAction(saved.slice(i, i + 100));
      if (r.error) setMsg(`Saved pictures couldn't be linked: ${r.error}`);
    }
    setBusy(false);
    if (saved.length) setMsg(`✅ ${saved.length} card picture${saved.length === 1 ? "" : "s"} saved.`);
    router.refresh();
  };

  return (
    <div className="card" style={{ display: "grid", gap: 10 }}>
      <label
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => (e.preventDefault(), setDrag(false), add(e.dataTransfer.files))}
        style={{ border: `2px dashed ${drag ? "#c9a45c" : "#bbb"}`, borderRadius: 14, padding: 22, textAlign: "center", cursor: "pointer", background: drag ? "#fbf5e8" : undefined }}
      >
        <b>Drop the whole deck here</b> or click to choose (you can select all 78 files at once)
        <br />
        <span className="muted" style={{ fontSize: 13 }}>
          Name files by card, e.g. <code>the_fool.jpg</code>, <code>00-fool.png</code>, <code>XIII Death.jpg</code>, <code>ace_of_cups.webp</code>, <code>queen-of-swords.jpg</code>, <code>m13.jpg</code> / <code>c01.jpg</code> / <code>s14.jpg</code>. Arabic names work too. Any file size: pictures are made lighter in your browser before they upload.
        </span>
        <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
      </label>

      {items.length ? (
        <>
          <p style={{ margin: 0 }}>
            {items.length} file{items.length === 1 ? "" : "s"} · <b>{ready.length}</b> ready to upload
            {items.some((i) => !i.card) ? <span style={{ color: "#c0392b" }}> · {items.filter((i) => !i.card).length} not matched — pick the card</span> : null}
            {dupes.size ? <span style={{ color: "#c0392b" }}> · {dupes.size} card{dupes.size === 1 ? "" : "s"} chosen twice</span> : null}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8, maxHeight: 420, overflow: "auto" }}>
            {items.map((it, i) => (
              <div key={i} style={{ display: "grid", gap: 4, fontSize: 12, padding: 6, borderRadius: 10, border: `1px solid ${!it.card || dupes.has(it.card) ? "#e0a39a" : it.status === "done" ? "#7fc79a" : "#ddd"}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.url} alt="" style={{ width: "100%", aspectRatio: "0.62", objectFit: "cover", borderRadius: 6 }} />
                <span className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.file.name}>
                  {it.file.name}
                </span>
                <select value={it.card} onChange={(e) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, card: e.target.value, status: "ready" } : x)))} disabled={busy || it.status === "done"}>
                  <option value="">— choose card —</option>
                  {CARDS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
                <span>{it.status === "done" ? "✅ saved" : it.status === "shrinking" ? "🗜 making it lighter…" : it.status === "uploading" ? "⏳ uploading…" : it.status === "error" ? `❌ ${it.error}` : ""}</span>
              </div>
            ))}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button type="button" onClick={upload} disabled={busy || !ready.length}>
              {busy ? "Uploading…" : `Upload ${ready.length} card picture${ready.length === 1 ? "" : "s"}`}
            </button>
            <button type="button" className="secondary" onClick={() => setItems([])} disabled={busy}>
              Clear
            </button>
          </div>
          {missing.length && missing.length < 78 ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Still without a picture after this upload ({missing.length}): {missing.slice(0, 20).map((c) => c.nameEn).join(", ")}
              {missing.length > 20 ? "…" : ""}
            </p>
          ) : null}
        </>
      ) : null}
      {msg ? <p style={{ margin: 0 }}>{msg}</p> : null}
    </div>
  );
}
