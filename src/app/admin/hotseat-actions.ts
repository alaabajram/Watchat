"use server";

// Admin → Daily Hot Seat: settings, host characters (synopsis → Claude writes the character bible), episodes
// (create per day, generate with Claude in resumable steps, edit, regenerate a part, approve and schedule).

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { audit, requireAdmin } from "@/lib/admin/auth";
import { bool, done, int, str, uuid } from "@/lib/admin/forms";
import { cleanSettings } from "@/lib/hotseat/generate";
import { approveEpisode, buildHostBible, deleteUnplayedEpisode, rescheduleEpisode, ensureEpisode, episode, generateEpisode, isWriting, regenerate, saveDraft } from "@/lib/hotseat/store";
import { cleanPath } from "@/lib/play/home";
import { db } from "@/lib/supabase";

const BASE = "/admin/hotseat";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function settingsFrom(fd: FormData) {
  return cleanSettings({
    language: str(fd, "language"),
    audience: str(fd, "audience", 300),
    tone: str(fd, "tone", 300),
    stages: int(fd, "stages", 4),
    minutes: int(fd, "minutes", 4),
    variations: int(fd, "variations", 3),
  });
}

export async function saveHotSeatSettingsAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const row = {
    tenant_id: admin.tenantId,
    auto_generate: bool(fd, "auto_generate"),
    lead_days: Math.min(Math.max(int(fd, "lead_days", 2), 1), 14),
    publish_hour: Math.min(Math.max(int(fd, "publish_hour", 7), 0), 23),
    default_host: uuid(fd, "default_host"),
    settings: settingsFrom(fd),
    topic_queue: str(fd, "topic_queue", 8000),
    live_fallback: bool(fd, "live_fallback"),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("hs_settings").upsert(row);
  if (error) done(BASE, `Save failed: ${error.message}`, "err");
  await audit(admin, "hotseat.settings_saved", "hotseat", null, { auto: row.auto_generate, lead: row.lead_days });
  done(BASE, "Settings saved.");
}

export async function saveHostAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  const back = id ? `${BASE}?host=${id}` : BASE;
  let bible: unknown = undefined;
  const bibleText = str(fd, "bible", 20000);
  if (id && bibleText) {
    try {
      bible = JSON.parse(bibleText);
    } catch {
      done(back, "The character bible isn't valid JSON.", "err");
    }
  }
  const row = {
    name_ar: str(fd, "name_ar", 60),
    name_en: str(fd, "name_en", 60),
    synopsis: str(fd, "synopsis", 4000),
    language: ["ar", "en", "both"].includes(str(fd, "language")) ? str(fd, "language") : "both",
    image_path: cleanPath(str(fd, "image_path", 300)),
    status: str(fd, "status") === "retired" ? "retired" : "active",
    updated_at: new Date().toISOString(),
    ...(bible !== undefined ? { bible } : {}),
  };
  if (!row.synopsis || !(row.name_ar || row.name_en)) done(back, "A host needs a name and a synopsis.", "err");
  if (id) {
    const { error } = await db().from("hs_hosts").update(row).eq("id", id).eq("tenant_id", admin.tenantId);
    if (error) done(back, `Save failed: ${error.message}`, "err");
  } else {
    const slug = str(fd, "slug", 40).toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) done(BASE, "Address: 2–40 lowercase letters, numbers or dashes.", "err");
    const { error } = await db().from("hs_hosts").insert({ tenant_id: admin.tenantId, slug, ...row });
    if (error) done(BASE, error.code === "23505" ? "That address is taken." : `Save failed: ${error.message}`, "err");
  }
  await audit(admin, id ? "hotseat.host_saved" : "hotseat.host_created", "hs_host", id, {});
  done(back, "Host saved.");
}

export async function buildBibleAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Host not found.", "err");
  const r = await buildHostBible(admin.tenantId, admin.id, id);
  await audit(admin, "hotseat.bible_built", "hs_host", id, { ok: r.ok });
  done(`${BASE}?host=${id}`, r.ok ? "Character bible written. Read it, edit if needed, then save." : `AI: ${r.error}`, r.ok ? "ok" : "err");
}

export async function createEpisodeAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const day = str(fd, "day", 10);
  if (!DAY.test(day)) done(BASE, "Pick a day.", "err");
  const ep = await ensureEpisode(admin.tenantId, day, { hostId: uuid(fd, "host_id") ?? undefined, direction: str(fd, "direction", 500) });
  if (!ep) done(BASE, "Add a host first.", "err");
  // A day that already had an episode keeps it; a new direction / host only applies before it's generated.
  if (!ep.draft) {
    await db()
      .from("hs_episodes")
      .update({ topic_direction: str(fd, "direction", 500), ...(uuid(fd, "host_id") ? { host_id: uuid(fd, "host_id") } : {}), settings: settingsFrom(fd) })
      .eq("id", ep.id);
  }
  await audit(admin, "hotseat.episode_created", "hs_episode", ep.id, { day });
  done(`${BASE}/${ep.id}`, ep.draft ? "That day already has an episode — here it is." : "Episode created. Generate it with Claude, or paste a package.");
}

export async function generateAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  const ep = await episode(id, admin.tenantId);
  if (!ep) done(BASE, "Episode not found.", "err");
  if (isWriting(ep)) done(`${BASE}/${id}`, "Claude is already writing this episode — the page updates by itself.");
  await db().from("hs_episodes").update({ gen_error: null }).eq("id", id).eq("tenant_id", admin.tenantId);
  // Write in the background so the page stays usable; it refreshes itself while Claude works.
  after(async () => {
    await generateEpisode(admin.tenantId, id, admin.id, 130_000);
  });
  await audit(admin, "hotseat.generate_started", "hs_episode", id, {});
  done(`${BASE}/${id}?writing=1`, "Claude is writing — this takes a few minutes. The page updates by itself.");
}

export async function regenerateAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  const part = str(fd, "part", 40);
  if (!id || !part) done(BASE, "Pick what to regenerate.", "err");
  const ep = await episode(id, admin.tenantId);
  if (ep && isWriting(ep)) done(`${BASE}/${id}`, "Claude is still writing — wait until it finishes.", "err");
  after(async () => {
    await regenerate(admin.tenantId, id, admin.id, part);
  });
  await audit(admin, "hotseat.regenerated", "hs_episode", id, { part });
  done(`${BASE}/${id}?writing=1`, part === "outline" ? "Rewriting the whole episode — the page updates by itself." : `Rewriting the responses for “${part}” — the page updates by itself.`);
}

export async function saveDraftAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  let raw: unknown;
  try {
    raw = JSON.parse(str(fd, "package", 400000));
  } catch {
    done(`${BASE}/${id}`, "The package isn't valid JSON.", "err");
  }
  const issues = await saveDraft(admin.tenantId, id, raw);
  await audit(admin, "hotseat.draft_saved", "hs_episode", id, { errors: issues.filter((i) => i.level === "error").length });
  const errors = issues.filter((i) => i.level === "error").length;
  done(`${BASE}/${id}`, errors ? `Saved, with ${errors} error${errors === 1 ? "" : "s"} to fix before approving.` : "Saved. No errors.", errors ? "err" : "ok");
}

export async function approveAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  const day = str(fd, "publish_day", 10);
  const hour = int(fd, "publish_hour", 7);
  // Approving with a date moves the episode to that day (one episode per day).
  if (DAY.test(day)) {
    const moved = await rescheduleEpisode(admin.tenantId, id, day, hour, fd.get("swap") === "on");
    if (moved.error) done(`${BASE}/${id}`, moved.error, "err");
  }
  const r = await approveEpisode(admin.tenantId, id, admin.id);
  await audit(admin, "hotseat.approved", "hs_episode", id, { day: DAY.test(day) ? day : null });
  revalidatePath("/hotseat");
  done(`${BASE}/${id}`, r.error ?? "Approved and scheduled.", r.error ? "err" : "ok");
}

export async function unpublishAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  await db().from("hs_episodes").update({ status: "review" }).eq("id", id).eq("tenant_id", admin.tenantId);
  await audit(admin, "hotseat.unpublished", "hs_episode", id, {});
  revalidatePath("/hotseat");
  done(`${BASE}/${id}`, "Taken off the schedule (viewers who started keep their conversation).");
}

/** The episode's banner for the Home / Rooms card. Takes effect at once (no re-approval), also on a live episode. */
export async function bannerAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  const { error } = await db().from("hs_episodes").update({ banner_path: cleanPath(str(fd, "banner_path", 300)) }).eq("id", id).eq("tenant_id", admin.tenantId);
  if (error) done(`${BASE}/${id}`, "Couldn't save the banner (is the hot_seat_banner migration applied?).", "err");
  await audit(admin, "hotseat.banner_saved", "hs_episode", id, {});
  revalidatePath("/");
  revalidatePath("/rooms");
  done(`${BASE}/${id}`, "Banner saved. The Home and Rooms cards use it while this episode is live.");
}

/** Change when an episode goes live (also for approved / scheduled ones). */
export async function rescheduleAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  const day = str(fd, "publish_day", 10);
  const r = await rescheduleEpisode(admin.tenantId, id, day, int(fd, "publish_hour", 7), fd.get("swap") === "on");
  if (r.error) done(`${BASE}/${id}`, r.error, "err");
  await audit(admin, "hotseat.rescheduled", "hs_episode", id, { day, swapped: r.swapped ?? null });
  revalidatePath("/hotseat");
  revalidatePath("/");
  revalidatePath("/rooms");
  done(`${BASE}/${id}`, r.swapped ? `Moved to ${day} — the two episodes swapped days.` : `Moved to ${day}.`);
}

/** Delete an episode nobody has played (needs the confirm tick). */
export async function deleteEpisodeAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const id = uuid(fd, "id");
  if (!id) done(BASE, "Episode not found.", "err");
  if (fd.get("confirm") !== "on") done(`${BASE}/${id}`, "Tick the box to confirm the delete.", "err");
  const r = await deleteUnplayedEpisode(admin.tenantId, id);
  if (r.error) done(`${BASE}/${id}`, r.error, "err");
  await audit(admin, "hotseat.deleted", "hs_episode", id, {});
  revalidatePath("/hotseat");
  done(BASE, "Episode deleted.");
}
