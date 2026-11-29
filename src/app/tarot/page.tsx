// AI Tarot Reader: the private reading room. The daily card is free once a day; full readings cost Ping.
// ?r=<id> reopens one of the viewer's own readings.

import { SignedOut } from "@/components/play/PlayShell";
import { TarotRoom } from "@/components/tarot/TarotRoom";
import { playDay } from "@/lib/daily/daily";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId, db } from "@/lib/supabase";
import { getReading, tarotConfig } from "@/lib/tarot/store";
import { todayFor } from "@/lib/play/store";
import { cardById } from "@/lib/daily/tarot";
import { getBalance } from "@/lib/wallet";
import { dirFor } from "@/lib/web-copy";
import "./tarot.css";

export const dynamic = "force-dynamic";

export default async function TarotPage({ searchParams }: { searchParams: Promise<{ lang?: string; r?: string }> }) {
  const sp = await searchParams;
  const viewer = await getSessionViewer();
  if (!viewer) return <SignedOut path="/tarot" lang={sp.lang} />;
  const tenantId = await currentTenantId();
  const locale = viewer.uiLocale;
  const [cfg, balance, initial, { data: daily }, today] = await Promise.all([
    tarotConfig(tenantId),
    getBalance(viewer.id),
    sp.r ? getReading(tenantId, viewer, sp.r) : Promise.resolve(null),
    db().from("tarot_sessions").select("id").eq("viewer_id", viewer.id).eq("spread", "daily").eq("day", playDay()).limit(1),
    todayFor(tenantId, viewer.id),
  ]);
  const word = today.card.drawn ? cardById(today.card.card) : null;
  const s = cfg.settings;
  return (
    <div className="wc wc-app" dir={dirFor(locale)} lang={locale}>
      <main className="tr-page">
        <TarotRoom
          locale={locale}
          balance={balance}
          initial={initial}
          config={{
            readerName: locale === "ar" ? s.readerNameAr : s.readerNameEn,
            greeting: locale === "ar" ? s.greetingAr : s.greetingEn,
            readerImage: cfg.reader,
            back: cfg.back,
            prices: { daily: 0, p1: s.price1, p3: s.price3, p5: s.price5, p10: s.price10 },
            dailyDone: (daily?.[0]?.id as string) ?? null,
            readerTitle: locale === "ar" ? s.readerTitleAr : s.readerTitleEn,
            deckName: locale === "ar" ? s.deckNameAr : s.deckNameEn,
            todayWord: word ? (locale === "ar" ? word.wordAr : word.wordEn) : null,
            streak: today.streak,
            spreadArt: cfg.spreadArt,
            chamber: { media: cfg.hero, isVideo: cfg.heroIsVideo },
            ritual: { track: cfg.ritualTrack?.url ?? null, name: cfg.ritualTrack?.name ?? null },
            readingBg: cfg.readingBg ? { media: cfg.readingBg, isVideo: cfg.readingBgIsVideo } : { media: cfg.hero, isVideo: cfg.heroIsVideo },
          }}
        />
      </main>
    </div>
  );
}
