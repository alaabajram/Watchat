// Daily Hot Seat — today's chat show with an AI host. The conversation runs on the stored episode package
// (Claude wrote it ahead of time); answers never call the AI.

import { BottomNav } from "@/components/home/BottomNav";
import { HotSeatChat } from "@/components/play/HotSeatChat";
import { PlayHeader } from "@/components/play/PlayHeader";
import { SignedOut } from "@/components/play/PlayShell";
import { cleanChallenge, openShow } from "@/lib/hotseat/store";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId } from "@/lib/supabase";
import { getBalance } from "@/lib/wallet";
import { dirFor } from "@/lib/web-copy";

export const dynamic = "force-dynamic";

export default async function HotSeatPage({ searchParams }: { searchParams: Promise<{ lang?: string; c?: string }> }) {
  const sp = await searchParams;
  const code = cleanChallenge(sp.c);
  const viewer = await getSessionViewer();
  if (!viewer) return <SignedOut path={code ? `/hotseat?c=${code}` : "/hotseat"} lang={sp.lang} />;
  const locale = viewer.uiLocale;
  const [balance, show] = await Promise.all([getBalance(viewer.id), openShow(await currentTenantId(), viewer, code)]);
  return (
    <div className="wc wc-app hm" dir={dirFor(locale)} lang={locale}>
      <PlayHeader locale={locale} balance={balance} />
      <main className="pl-page">
        {show ? (
          <HotSeatChat initial={show} locale={locale} />
        ) : (
          <p className="hm-sub" style={{ paddingTop: 40, textAlign: "center" }}>
            {locale === "ar" ? "حلقة اليوم بتنزل قريباً 🔥" : "Today's episode is coming soon 🔥"}
          </p>
        )}
      </main>
      <BottomNav locale={locale} current="rooms" />
    </div>
  );
}
