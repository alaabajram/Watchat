// Admin → Daily Hot Seat: the show settings and scheduler, host characters (synopsis → Claude's character bible)
// and the episode calendar. Claude creates each episode ahead; viewers' conversations never call the AI.

import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { ImageField } from "@/components/admin/ImageField";
import { requireAdmin } from "@/lib/admin/auth";
import { addDays, playDay } from "@/lib/daily/daily";
import { costEstimate } from "@/lib/hotseat/generate";
import { ensureHotSeatStarter, hosts, hsSettings, toEpisode } from "@/lib/hotseat/store";
import { db } from "@/lib/supabase";
import { buildBibleAction, createEpisodeAction, saveHostAction, saveHotSeatSettingsAction } from "../../hotseat-actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const STATUS: Record<string, string> = { draft: "Not written", generating: "Writing…", review: "Ready for review", approved: "Approved", archived: "Archived" };

export default async function AdminHotSeat({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; host?: string }> }) {
  const admin = await requireAdmin("play");
  const sp = await searchParams;
  await ensureHotSeatStarter(admin.tenantId);
  const today = playDay();
  const [s, hostList, { data: eps }] = await Promise.all([
    hsSettings(admin.tenantId),
    hosts(admin.tenantId),
    db().from("hs_episodes").select("*").eq("tenant_id", admin.tenantId).gte("day", addDays(today, -14)).order("day", { ascending: false }),
  ]);
  const episodes = (eps ?? []).map(toEpisode);
  const ids = episodes.map((e) => e.id);
  const { data: sess } = ids.length ? await db().from("hs_sessions").select("episode_id, status").in("episode_id", ids).limit(100000) : { data: [] };
  const counts = new Map<string, { started: number; done: number }>();
  for (const x of sess ?? []) {
    const c = counts.get(x.episode_id as string) ?? { started: 0, done: 0 };
    c.started += 1;
    if (x.status === "done") c.done += 1;
    counts.set(x.episode_id as string, c);
  }
  const hostName = (id: string) => hostList.find((h) => h.id === id)?.nameEn ?? "—";
  const open = hostList.find((h) => h.id === sp.host);
  const now = Date.now();

  return (
    <>
      <h1>Daily Hot Seat</h1>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="muted">
        Claude creates the show, Watchat runs it: each episode (opening, questions, branches, a response library with variations, verdicts) is written
        ahead, checked, and approved here. Viewers chat at <a href="/hotseat" target="_blank" rel="noreferrer">/hotseat</a> on the stored package — no AI call per message.
      </p>

      <h2>Episodes</h2>
      <table>
        <thead>
          <tr>
            <th>Day</th>
            <th>Topic</th>
            <th>Host</th>
            <th>Status</th>
            <th>Played</th>
            <th>AI cost</th>
          </tr>
        </thead>
        <tbody>
          {episodes.map((e) => {
            const c = counts.get(e.id);
            const live = e.status === "approved" && Date.parse(e.publishAt) <= now;
            return (
              <tr key={e.id}>
                <td>
                  <Link href={`/admin/hotseat/${e.id}`}>{e.day}</Link>
                  {e.day === today ? " (today)" : ""}
                </td>
                <td>{e.draft?.topic.en || e.draft?.topic.ar || <span className="muted">{e.topicDirection || "—"}</span>}</td>
                <td>{hostName(e.hostId)}</td>
                <td>
                  {live ? "Live" : e.status === "approved" ? `Scheduled ${new Date(e.publishAt).toLocaleString("en-GB", { timeZone: "Asia/Dubai", dateStyle: "short", timeStyle: "short" })}` : STATUS[e.status]}
                  {e.genError ? <span style={{ color: "#c0392b" }}> · {e.genError}</span> : null}
                  {e.issues.some((i) => i.level === "error") ? <span style={{ color: "#c0392b" }}> · has errors</span> : null}
                </td>
                <td>{c ? `${c.started} started · ${c.done} finished` : "—"}</td>
                <td>{e.aiInputTokens ? `≈ $${costEstimate(e.aiModel ?? "", e.aiInputTokens, e.aiOutputTokens).toFixed(3)}` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3>New episode</h3>
      <form action={createEpisodeAction} className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="row">
          <label>
            Day
            <input type="date" name="day" defaultValue={addDays(today, 1)} required />
          </label>
          <label>
            Host
            <select name="host_id" defaultValue={s.defaultHost ?? ""}>
              {hostList.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nameEn || h.nameAr}
                </option>
              ))}
            </select>
          </label>
          <label style={{ flex: 1 }}>
            Topic direction (optional)
            <input name="direction" placeholder="e.g. Is money more important than love?" />
          </label>
        </div>
        <SettingsFields s={s.settings} />
        <div>
          <button type="submit">Create episode</button>
        </div>
      </form>

      <h2>Show settings &amp; scheduler</h2>
      <form action={saveHotSeatSettingsAction} className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="auto_generate" defaultChecked={s.autoGenerate} />
            Write episodes automatically
          </label>
          <label>
            Days ahead
            <input type="number" name="lead_days" min={1} max={14} defaultValue={s.leadDays} style={{ width: 70 }} />
          </label>
          <label>
            Goes live at (Gulf time)
            <select name="publish_hour" defaultValue={String(s.publishHour)}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <label>
            Default host
            <select name="default_host" defaultValue={s.defaultHost ?? ""}>
              {hostList.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nameEn || h.nameAr}
                </option>
              ))}
            </select>
          </label>
        </div>
        <SettingsFields s={s.settings} />
        <label>
          Topic directions, one per line (the scheduler uses them in order; empty = Claude picks a fresh topic)
          <textarea name="topic_queue" rows={4} defaultValue={s.topicQueue.join("\n")} placeholder={"What's the biggest lie people tell?\nWould you rather be rich and unhappy or poor and happy?"} />
        </label>
        <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <input type="checkbox" name="live_fallback" defaultChecked={s.liveFallback} />
          Live AI fallback for unclear typed answers (off by default; only classifies the answer, never writes the host&apos;s lines; counts toward the
          daily viewer AI cap)
        </label>
        <p className="muted" style={{ margin: 0 }}>
          With automatic writing on, the 15-minute schedule creates each coming day once and writes it in small steps. Episodes always wait for your
          approval before they go live.
        </p>
        <div>
          <button type="submit">Save settings</button>
        </div>
      </form>

      <h2>Hosts</h2>
      <table>
        <thead>
          <tr>
            <th>Host</th>
            <th>Language</th>
            <th>Character bible</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {hostList.map((h) => (
            <tr key={h.id}>
              <td>
                {h.nameEn} <span dir="rtl">{h.nameAr}</span>
                {h.status === "retired" ? <span className="muted"> · retired</span> : null}
              </td>
              <td>{h.language}</td>
              <td>{h.bible ? "Written" : <span className="muted">Not yet</span>}</td>
              <td>
                <Link href={`/admin/hotseat?host=${h.id}`}>Edit</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {open ? (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 style={{ margin: 0 }}>
            {open.nameEn} · {open.nameAr}
          </h3>
          <form action={buildBibleAction}>
            <input type="hidden" name="id" value={open.id} />
            <button type="submit">✨ {open.bible ? "Rewrite" : "Write"} the character bible with Claude</button>
          </form>
          <HostForm h={open} />
        </div>
      ) : null}

      <h3>New host</h3>
      <div className="card">
        <HostForm />
      </div>
    </>
  );
}

function SettingsFields({ s }: { s: { language: string; audience: string; tone: string; stages: number; minutes: number; variations: number } }) {
  return (
    <div className="row" style={{ alignItems: "flex-end" }}>
      <label>
        Language
        <select name="language" defaultValue={s.language}>
          <option value="both">Arabic + English</option>
          <option value="ar">Arabic</option>
          <option value="en">English</option>
        </select>
      </label>
      <label style={{ flex: 1 }}>
        Audience
        <input name="audience" defaultValue={s.audience} />
      </label>
      <label style={{ flex: 1 }}>
        Tone
        <input name="tone" defaultValue={s.tone} />
      </label>
      <label>
        Questions
        <input type="number" name="stages" min={3} max={6} defaultValue={s.stages} style={{ width: 60 }} />
      </label>
      <label>
        Minutes
        <input type="number" name="minutes" min={2} max={15} defaultValue={s.minutes} style={{ width: 60 }} />
      </label>
      <label>
        Variations
        <input type="number" name="variations" min={1} max={5} defaultValue={s.variations} style={{ width: 60 }} />
      </label>
    </div>
  );
}

function HostForm({ h }: { h?: { id: string; slug: string; nameAr: string; nameEn: string; synopsis: string; language: string; bible: unknown; imagePath: string | null; image: string | null; status: string } }) {
  return (
    <form action={saveHostAction} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {h ? <input type="hidden" name="id" value={h.id} /> : null}
      <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
        <ImageField name="image_path" label="Avatar" hint="Square. Shown in the chat." path={h?.imagePath ?? null} url={h?.image ?? null} ratio="1 / 1" />
        <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
          <div className="row">
            {!h ? (
              <label>
                Address
                <input name="slug" pattern="[a-z0-9-]{2,40}" required dir="ltr" placeholder="e.g. sami-host" />
              </label>
            ) : null}
            <label>
              Name (Arabic)
              <input name="name_ar" defaultValue={h?.nameAr} dir="rtl" />
            </label>
            <label>
              Name (English)
              <input name="name_en" defaultValue={h?.nameEn} />
            </label>
            <label>
              Language
              <select name="language" defaultValue={h?.language ?? "both"}>
                <option value="both">Arabic + English</option>
                <option value="ar">Arabic</option>
                <option value="en">English</option>
              </select>
            </label>
            {h ? (
              <label>
                Status
                <select name="status" defaultValue={h.status}>
                  <option value="active">Active</option>
                  <option value="retired">Retired</option>
                </select>
              </label>
            ) : null}
          </div>
          <label>
            Character synopsis
            <textarea name="synopsis" rows={4} defaultValue={h?.synopsis} required placeholder="Layla is a 32-year-old Lebanese woman. She's funny, sarcastic, brutally honest…" />
          </label>
        </div>
      </div>
      {h ? (
        <label>
          Character bible (JSON, written by Claude — edit freely)
          <textarea name="bible" rows={10} defaultValue={h.bible ? JSON.stringify(h.bible, null, 2) : ""} dir="ltr" style={{ fontFamily: "monospace", fontSize: 12 }} />
        </label>
      ) : null}
      <div>
        <button type="submit">{h ? "Save host" : "Create host"}</button>
      </div>
    </form>
  );
}
