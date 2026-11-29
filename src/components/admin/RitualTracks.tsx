"use client";

// The pre-reading ritual's music list (Admin → Tarot reader): upload several tracks; one plays each day in a shuffled
// order (`trackOfDay`), never the same two days running. Saved with the settings form as JSON in `ritualTracks`.

import { useState } from "react";
import { createPlayUpload } from "@/app/admin/play-actions";
import { gulfDay } from "@/lib/economy/pricing";
import { sendUpload } from "@/lib/storage/send";
import { dayNumber, MAX_RITUAL_TRACKS, trackOfDay } from "@/lib/tarot/settings";

type Track = { path: string; name: string; url: string | null };
const AUDIO = /\.(mp3|m4a|wav)$/i;
const MAX_MB = 20;

export function RitualTracks({ initial }: { initial: Track[] }) {
  const [tracks, setTracks] = useState<Track[]>(initial);
  const [status, setStatus] = useState("");
  const today = trackOfDay(tracks.length, dayNumber(gulfDay(Date.now())));

  const add = async (files: FileList) => {
    const list = [...files].filter((f) => AUDIO.test(f.name));
    if (!list.length) return setStatus("Choose MP3, M4A or WAV files.");
    const room = MAX_RITUAL_TRACKS - tracks.length;
    let done = 0;
    for (const f of list.slice(0, room)) {
      if (f.size > MAX_MB * 1048576) {
        setStatus(`${f.name} is over ${MAX_MB} MB — export it as an MP3 (128–192 kbps) first.`);
        continue;
      }
      setStatus(`Uploading ${f.name}…`);
      try {
        const target = await createPlayUpload(f.name.split(".").pop()!.toLowerCase());
        await sendUpload(target, f);
        const name = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 80);
        setTracks((cur) => [...cur, { path: target.path, name, url: target.publicUrl }]);
        done++;
      } catch (e) {
        setStatus(e instanceof Error ? e.message : "Upload failed");
        return;
      }
    }
    setStatus(`${done} track${done === 1 ? "" : "s"} added${list.length > room ? ` (the list holds ${MAX_RITUAL_TRACKS})` : ""} — save to apply.`);
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <input type="hidden" name="ritualTracks" value={JSON.stringify(tracks.map(({ path, name }) => ({ path, name })))} />
      {tracks.length ? (
        <ol style={{ margin: 0, paddingInlineStart: 20, display: "grid", gap: 6 }}>
          {tracks.map((t, i) => (
            <li key={t.path}>
              <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <input value={t.name} maxLength={80} onChange={(e) => setTracks((cur) => cur.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ width: 220 }} aria-label="Track name" />
                {t.url ? <audio src={t.url} controls preload="none" style={{ height: 32 }} /> : null}
                {today === i ? <span className="pill" style={{ background: "#e6f7ee", color: "#17663b", padding: "2px 8px", borderRadius: 999, fontSize: 12 }}>Plays today</span> : null}
                <button type="button" className="secondary" onClick={() => setTracks((cur) => cur.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <span className="muted" style={{ fontSize: 13 }}>No music yet — the ritual uses a soft built-in drone.</span>
      )}
      <label className="abtn secondary" style={{ cursor: "pointer", justifySelf: "start" }}>
        ＋ Add music
        <input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav" multiple hidden onChange={(e) => (e.target.files && void add(e.target.files), (e.target.value = ""))} />
      </label>
      {status ? <span className="muted" style={{ fontSize: 12 }}>{status}</span> : null}
    </div>
  );
}
