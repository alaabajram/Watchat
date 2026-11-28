// Today: the daily habit page — card of the day, the daily question, your horoscope and your streak.

import Link from "next/link";
import { AlertsOptIn } from "@/components/assistant/AlertsOptIn";
import { PlayShell, SignedOut } from "@/components/play/PlayShell";
import { TodayPanel } from "@/components/play/TodayPanel";
import { playCopy } from "@/lib/play/copy";
import { todayFor, touchHabit } from "@/lib/play/store";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId } from "@/lib/supabase";
import { getBalance } from "@/lib/wallet";

export const dynamic = "force-dynamic";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const viewer = await getSessionViewer();
  if (!viewer) return <SignedOut path="/today" lang={(await searchParams).lang} />;
  const tenantId = await currentTenantId();
  await touchHabit(viewer.id);
  const locale = viewer.uiLocale;
  const t = playCopy(locale);
  const [balance, today] = await Promise.all([getBalance(viewer.id), todayFor(tenantId, viewer.id)]);
  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dubai" }).format(new Date());
  return (
    <PlayShell locale={locale} balance={balance} nav="today">
      <header className="pl-hero">
        <p className="pl-muted">{date}</p>
        <h1 className="pl-h1">{t.todayTitle}</h1>
        <span className="pl-streak">🔥 {t.streak(today.streak)}</span>
        {today.streakPing ? <span className="pl-tag pl-tag-done pl-pop">{t.streakEarned(today.streakPing)}</span> : today.next ? <span className="pl-muted">{t.nextMilestone(today.next.left, today.next.ping)}</span> : null}
      </header>
      <TodayPanel initial={today} locale={locale} />
      <div id="alerts">
        <AlertsOptIn locale={locale} compact />
      </div>
      <Link href="/tarot" className="pl-card pl-person" style={{ ["--pl-accent" as string]: "#c9a45c" }}>
        <span className="pl-avatar" aria-hidden="true">🔮</span>
        <div>
          <b>{locale === "ar" ? "غرفة قراءة التاروت" : "The Tarot reading room"}</b>
          <div className="pl-muted">{locale === "ar" ? "ورقة اليوم مجانية · قراءات كاملة مع القارئة" : "Today's card is free · full readings with the reader"}</div>
        </div>
      </Link>
    </PlayShell>
  );
}
