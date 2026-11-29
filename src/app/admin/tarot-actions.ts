"use server";

// Admin → Tarot: the reader's settings, the deck pictures (bulk, matched by file name in the browser and checked
// again here) and per-card meaning edits.

import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/admin/auth";
import { bool, done, int, str } from "@/lib/admin/forms";
import { cleanPath } from "@/lib/play/home";
import { db } from "@/lib/supabase";
import { isCardId, MEANING_FIELDS } from "@/lib/tarot/cards";
import { cleanTarotSettings, SPREAD_KEYS } from "@/lib/tarot/settings";

const BASE = "/admin/tarot";

export async function saveTarotSettingsAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const settings = cleanTarotSettings({
    readerNameAr: str(fd, "readerNameAr", 40),
    readerNameEn: str(fd, "readerNameEn", 40),
    greetingAr: str(fd, "greetingAr", 300),
    greetingEn: str(fd, "greetingEn", 300),
    styleNote: str(fd, "styleNote", 400),
    reversedPct: int(fd, "reversedPct", 50),
    price1: int(fd, "price1", 10),
    price3: int(fd, "price3", 20),
    price5: int(fd, "price5", 30),
    price10: int(fd, "price10", 45),
    followups: int(fd, "followups", 8),
    clarifiers: int(fd, "clarifiers", 2),
    model: str(fd, "model", 40),
    enabled: bool(fd, "enabled"),
    readerTitleAr: str(fd, "readerTitleAr", 40),
    readerTitleEn: str(fd, "readerTitleEn", 40),
    heroPath: str(fd, "heroPath", 300),
    readingBgPath: str(fd, "readingBgPath", 300),
    ritualTracks: (() => {
      try {
        return JSON.parse(str(fd, "ritualTracks", 20_000) || "[]");
      } catch {
        return [];
      }
    })(),
    heroKickerAr: str(fd, "heroKickerAr", 50),
    heroKickerEn: str(fd, "heroKickerEn", 50),
    heroTitleAr: str(fd, "heroTitleAr", 60),
    heroTitleEn: str(fd, "heroTitleEn", 60),
    heroTextAr: str(fd, "heroTextAr", 240),
    heroTextEn: str(fd, "heroTextEn", 240),
    heroCtaAr: str(fd, "heroCtaAr", 30),
    heroCtaEn: str(fd, "heroCtaEn", 30),
    deckNameAr: str(fd, "deckNameAr", 40),
    deckNameEn: str(fd, "deckNameEn", 40),
    spreadArt: Object.fromEntries(SPREAD_KEYS.map((k) => [k, str(fd, `art_${k}`, 300)])),
  });
  const { error } = await db()
    .from("tarot_settings")
    .upsert({ tenant_id: admin.tenantId, settings, back_path: cleanPath(str(fd, "back_path", 300)), reader_path: cleanPath(str(fd, "reader_path", 300)), updated_at: new Date().toISOString() });
  if (error) done(BASE, `Couldn't save: ${error.message}`, "err");
  await audit(admin, "tarot.settings_saved", "tarot", null, {});
  revalidatePath("/tarot");
  revalidatePath("/today");
  done(BASE, "Saved.");
}

/** Save pictures for many cards at once (from the bulk uploader). Returns how many were saved. */
export async function saveTarotImagesAction(pairs: { card: string; path: string }[]): Promise<{ saved: number; error?: string }> {
  const admin = await requireAdmin("play");
  const rows = (Array.isArray(pairs) ? pairs : [])
    .slice(0, 100)
    .map((p) => ({ card: String(p?.card ?? ""), path: cleanPath(p?.path) }))
    .filter((p) => isCardId(p.card) && p.path)
    .map((p) => ({ tenant_id: admin.tenantId, card_id: p.card, image_path: p.path, updated_at: new Date().toISOString() }));
  if (!rows.length) return { saved: 0 };
  const { error } = await db().from("tarot_deck").upsert(rows, { onConflict: "tenant_id,card_id" });
  if (error) return { saved: 0, error: error.message };
  await audit(admin, "tarot.deck_uploaded", "tarot", null, { cards: rows.length });
  revalidatePath(BASE);
  return { saved: rows.length };
}

/** One card: its picture and meaning edits (blank fields fall back to the built-in meaning). */
export async function saveTarotCardAction(fd: FormData) {
  const admin = await requireAdmin("play");
  const card = str(fd, "card", 20);
  if (!isCardId(card)) done(BASE, "Unknown card.", "err");
  const meaning: Record<string, string> = {};
  for (const f of MEANING_FIELDS) {
    const v = str(fd, f, 600);
    if (v) meaning[f] = v;
  }
  const { error } = await db()
    .from("tarot_deck")
    .upsert({ tenant_id: admin.tenantId, card_id: card, image_path: cleanPath(str(fd, "image_path", 300)), meaning, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,card_id" });
  if (error) done(`${BASE}/${card}`, `Couldn't save: ${error.message}`, "err");
  await audit(admin, "tarot.card_saved", "tarot", null, { card, edits: Object.keys(meaning).length });
  revalidatePath(BASE);
  done(`${BASE}/${card}`, "Card saved.");
}
