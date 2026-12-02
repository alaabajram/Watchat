// Today: the daily ritual page (neon look). The Tarot reading room hero (an animated GIF / video loop set in
// Admin → Tarot reader), the card of the day, the daily spark poll, the horoscope, the streak and alerts.

import { BottomNav } from "@/components/home/BottomNav";
import { PlayHeader } from "@/components/play/PlayHeader";
import { SignedOut } from "@/components/play/PlayShell";
import { TodayPanel } from "@/components/play/TodayPanel";
import { StreakCard, TarotHero } from "@/components/play/TodayParts";
import { playDay } from "@/lib/daily/daily";
import { todayFor, touchHabit } from "@/lib/play/store";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId, db } from "@/lib/supabase";
import { tarotConfig, tarotDeck } from "@/lib/tarot/store";
import { getBalance } from "@/lib/wallet";
import { dirFor } from "@/lib/web-copy";

export const dynamic = "force-dynamic";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const viewer = await getSessionViewer();
  if (!viewer) return <SignedOut path="/today" lang={(await searchParams).lang} />;
  const tenantId = await currentTenantId();
  await touchHabit(viewer.id);
  const locale = viewer.uiLocale;
  const day = playDay();
  const [balance, today, cfg, deck, { count: readingsToday }, { data: myDaily }] = await Promise.all([
    getBalance(viewer.id),
    todayFor(tenantId, viewer.id),
    tarotConfig(tenantId),
    tarotDeck(tenantId),
    db().from("tarot_sessions").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("day", day),
    db().from("tarot_sessions").select("id").eq("viewer_id", viewer.id).eq("spread", "daily").eq("day", day).limit(1),
  ]);
  // The card of the day uses the team's uploaded picture for that Major Arcana card when there is one.
  const cardImage = deck.get(`major-${String(today.card.card).padStart(2, "0")}`)?.image ?? null;

  return (
    <div className="wc wc-app hm" dir={dirFor(locale)} lang={locale}>
      <PlayHeader locale={locale} balance={balance} />
      <main className="pl-page td-page">
        <TarotHero locale={locale} settings={cfg.settings} hero={cfg.hero} heroIsVideo={cfg.heroIsVideo} reader={cfg.reader} readingsToday={readingsToday ?? 0} dailyFree={!myDaily?.length} />

        <TodayPanel initial={today} locale={locale} cardImage={cardImage} backImage={cfg.back} />

        <StreakCard locale={locale} today={today} />
      </main>
      <BottomNav locale={locale} current="today" />
    </div>
  );
}
