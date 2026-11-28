// Admin → Daily Hot Seat → one episode: generate / continue with Claude, the validation report, a live preview on
// the viewer engine, the structure at a glance, regenerate a part, edit the package, approve & schedule, and
// how viewers played it.

import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { Flash } from "@/components/admin/Flash";
import { ImageField } from "@/components/admin/ImageField";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { HotSeatPreview } from "@/components/admin/HotSeatPreview";
import { requireAdmin } from "@/lib/admin/auth";
import { costEstimate, langsOf, nextStep } from "@/lib/hotseat/generate";
import { episode, episodeStats, gulfHour, isWriting } from "@/lib/hotseat/store";
import { playDay } from "@/lib/daily/daily";
import { pickLang, REACTION_KEYS } from "@/lib/hotseat/types";
import { approveAction, bannerAction, deleteEpisodeAction, generateAction, rescheduleAction, regenerateAction, saveDraftAction, unpublishAction } from "../../../hotseat-actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function AdminHotSeatEpisode({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; writing?: string }> }) {
  const admin = await requireAdmin("play");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sp = await searchParams;
  const ep = await episode(id, admin.tenantId);
  if (!ep) notFound();
  const stats = await episodeStats(ep);
  const pkg = ep.draft;
  const step = nextStep(pkg);
  const errors = ep.issues.filter((i) => i.level === "error");
  const warnings = ep.issues.filter((i) => i.level === "warning");
  const langs = langsOf(ep.settings.language);
  const live = ep.status === "approved" && Date.parse(ep.publishAt) <= Date.now();
  const publishLocal = new Date(ep.publishAt).toLocaleString("en-GB", { timeZone: "Asia/Dubai" });
  const changed = ep.status === "approved" && JSON.stringify(ep.draft) !== JSON.stringify(ep.published);
  const writing = isWriting(ep);
  const today = playDay();
  // Keep refreshing while Claude writes (and briefly after a start, until the writer has claimed the episode).
  const watch = writing || (sp.writing === "1" && Boolean(step) && !ep.genError);
  const left = pkg ? pkg.stages.filter((s) => !Object.values(s.reactions).some((r) => r && r.length)).length : null;

  return (
    <>
      <p>
        <Link href="/admin/hotseat">← Daily Hot Seat</Link>
      </p>
      <h1>
        {ep.day} · {pkg ? pkg.title.en || pkg.title.ar : "Not written yet"}
      </h1>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="muted">
        {live ? "Live" : ep.status === "approved" ? `Scheduled for ${publishLocal} (Gulf)` : ep.status} · version {ep.version} · {ep.settings.language} · {ep.settings.stages} questions · {ep.settings.variations} variations
        {ep.topicDirection ? ` · direction: “${ep.topicDirection}”` : ""}
        {ep.aiInputTokens ? ` · AI ${ep.aiInputTokens.toLocaleString()} in / ${ep.aiOutputTokens.toLocaleString()} out tokens ≈ $${costEstimate(ep.aiModel ?? "", ep.aiInputTokens, ep.aiOutputTokens).toFixed(3)}` : ""}
      </p>
      {ep.genError ? <p style={{ color: "#c0392b" }}>Last generation error: {ep.genError}</p> : null}

      <details className="card" open={!ep.bannerPath}>
        <summary>
          <b>🖼 Banner</b> <span className="muted">— the picture on the Home and Rooms hot seat card while this episode is live{ep.bannerPath ? "" : " (none yet: the card uses the host's picture)"}</span>
        </summary>
        <form action={bannerAction} style={{ display: "grid", gap: 8, maxWidth: 520, marginTop: 8 }}>
          <input type="hidden" name="id" value={ep.id} />
          <ImageField name="banner_path" label="Banner" hint="Wide (16:9). The card shows this episode's title on it." path={ep.bannerPath} url={ep.banner} ratio="16 / 9" />
          <button type="submit">Save banner</button>
        </form>
      </details>
      {watch ? <AutoRefresh /> : null}
      {writing ? (
        <p className="card" style={{ background: "#eafaf2" }}>
          ✍️ <b>Claude is writing</b> {pkg ? `— ${left} question${left === 1 ? "" : "s"} left to write` : "the outline"}. You can keep using this page; it updates by itself.
        </p>
      ) : null}

      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        {step && !writing ? (
          <form action={generateAction}>
            <input type="hidden" name="id" value={ep.id} />
            <SubmitButton pending="Starting…">✨ {pkg ? "Continue writing" : "Write this episode with Claude"}</SubmitButton>
          </form>
        ) : null}
        {pkg && ep.status !== "approved" ? (
          <form action={approveAction} className="row">
            <input type="hidden" name="id" value={ep.id} />
            <label>
              Goes live
              <input type="date" name="publish_day" defaultValue={ep.day} />
            </label>
            <select name="publish_hour" defaultValue={new Date(ep.publishAt).toLocaleString("en-GB", { timeZone: "Asia/Dubai", hour: "2-digit", hour12: false }).slice(0, 2)}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={String(h).padStart(2, "0")}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
            <label className="muted">
              <input type="checkbox" name="swap" /> Swap days if that day is taken
            </label>
            <button type="submit" disabled={errors.length > 0 || Boolean(step)}>
              Approve &amp; schedule
            </button>
            {step ? <span className="muted">{writing ? "Approve once Claude finishes." : `Finish writing first (${left ?? "all"} question${left === 1 ? "" : "s"} left).`}</span> : errors.length ? <span className="muted">Fix the errors first.</span> : null}
          </form>
        ) : null}
        {ep.status === "approved" ? (
          <>
            {changed ? (
              <form action={approveAction}>
                <input type="hidden" name="id" value={ep.id} />
                <button type="submit" disabled={errors.length > 0}>
                  Publish my edits (new version)
                </button>
              </form>
            ) : null}
            <form action={unpublishAction}>
              <input type="hidden" name="id" value={ep.id} />
              <button type="submit" className="secondary">
                Take off the schedule
              </button>
            </form>
          </>
        ) : null}
      </div>

      <details className="card" style={{ marginTop: 12 }} open={ep.status === "approved" && !live}>
        <summary>
          <b>📅 Schedule</b>{" "}
          <span className="muted">
            — {live ? "live now" : ep.status === "approved" ? `goes live ${publishLocal} (Gulf)` : `planned for ${ep.day}`}. Change the day or hour, or delete it if it was a mistake.
          </span>
        </summary>
        <form action={rescheduleAction} className="row" style={{ gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <input type="hidden" name="id" value={ep.id} />
          <label>
            Day
            <input type="date" name="publish_day" defaultValue={ep.day} min={today} required />
          </label>
          <label>
            Hour (Gulf)
            <select name="publish_hour" defaultValue={String(gulfHour(ep.publishAt)).padStart(2, "0")}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={String(h).padStart(2, "0")}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <label className="muted">
            <input type="checkbox" name="swap" /> Swap days if that day is taken
          </label>
          <SubmitButton pending="Moving…">Move</SubmitButton>
        </form>
        {live ? <p className="muted">It&apos;s live now: moving it to a later day takes it off until then (viewers who started keep their chat).</p> : null}
        <form action={deleteEpisodeAction} className="row" style={{ gap: 10, marginTop: 10, flexWrap: "wrap" }}>
          <input type="hidden" name="id" value={ep.id} />
          <label className="muted">
            <input type="checkbox" name="confirm" /> Delete this episode for good (only while nobody has played it)
          </label>
          <SubmitButton className="secondary" pending="Deleting…">🗑 Delete</SubmitButton>
        </form>
      </details>

      {pkg ? (
        <>
          <h2>Report</h2>
          {errors.length === 0 && warnings.length === 0 ? <p>✅ No problems found.</p> : null}
          {errors.length ? (
            <ul style={{ color: "#c0392b" }}>
              {errors.map((i, n) => (
                <li key={n}>
                  <b>{i.where}:</b> {i.message}
                </li>
              ))}
            </ul>
          ) : null}
          {warnings.length ? (
            <details>
              <summary>{warnings.length} warnings</summary>
              <ul>
                {warnings.map((i, n) => (
                  <li key={n}>
                    <b>{i.where}:</b> {i.message}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <h2>Preview</h2>
          <p className="muted">Plays the draft on the same engine viewers use. Try different replies and typed answers to find thin paths.</p>
          <HotSeatPreview pkg={pkg} langs={langs} />

          <h2>Structure</h2>
          <table>
            <thead>
              <tr>
                <th>Stage</th>
                <th>Question</th>
                <th>Replies → next</th>
                <th>Reactions (variations)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pkg.stages.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.id}</b>
                    <div className="muted">{s.kind}</div>
                  </td>
                  <td style={{ maxWidth: 260 }}>{pickLang(s.ask[0], "en")}</td>
                  <td style={{ fontSize: 13 }}>
                    {s.options.map((o) => (
                      <div key={o.id}>
                        {pickLang(o.label, "en")} <span className="muted">({o.intent})</span>
                      </div>
                    ))}
                    <div className="muted">default → {s.next}</div>
                  </td>
                  <td style={{ fontSize: 12 }}>
                    {REACTION_KEYS.map((k) => (
                      <span key={k} style={{ marginInlineEnd: 6, color: s.reactions[k]?.length ? undefined : "#c0392b" }}>
                        {k}:{s.reactions[k]?.length ?? 0}
                      </span>
                    ))}
                  </td>
                  <td>
                    <form action={regenerateAction}>
                      <input type="hidden" name="id" value={ep.id} />
                      <input type="hidden" name="part" value={s.id} />
                      <SubmitButton className="secondary" pending="Starting…">✨ Rewrite responses</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Verdicts: {pkg.verdicts.map((v) => `${v.emoji} ${pickLang(v.name, "en")}`).join(" · ")}
          </p>
          <form action={regenerateAction}>
            <input type="hidden" name="id" value={ep.id} />
            <input type="hidden" name="part" value="outline" />
            <SubmitButton className="secondary" pending="Starting…">✨ Rewrite the whole episode</SubmitButton>
          </form>

          <h2>Edit the package</h2>
          <form action={saveDraftAction} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <input type="hidden" name="id" value={ep.id} />
            <textarea name="package" rows={24} defaultValue={JSON.stringify(pkg, null, 2)} dir="ltr" style={{ fontFamily: "monospace", fontSize: 12 }} />
            <div>
              <button type="submit">Save &amp; re-check</button>
            </div>
          </form>
        </>
      ) : null}

      <h2>How viewers played it</h2>
      <div className="row" style={{ gap: 18, flexWrap: "wrap" }}>
        <span>
          <b>{stats.started}</b> started
        </span>
        <span>
          <b>{stats.completed}</b> finished ({Math.round(stats.completionRate * 100)}%)
        </span>
        <span>
          <b>{stats.avgMessages.toFixed(1)}</b> answers per viewer
        </span>
        <span>
          <b>{Math.round(stats.avgSeconds)}s</b> average time
        </span>
        <span>
          <b>{Math.round(stats.freeTextShare * 100)}%</b> typed answers
        </span>
        <span>
          <b>{stats.votes}</b> poll votes
        </span>
        <span>
          <b>{stats.shares}</b> shares
        </span>
      </div>
      {Object.keys(stats.dropOff).length ? <p className="muted">Stopped at: {Object.entries(stats.dropOff).map(([k, n]) => `${k} ${n}`).join(" · ")}</p> : null}
      {Object.keys(stats.verdicts).length ? <p className="muted">Verdicts: {Object.entries(stats.verdicts).map(([k, n]) => `${k} ${n}`).join(" · ")}</p> : null}
    </>
  );
}
