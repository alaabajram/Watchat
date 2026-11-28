// My readings: every saved Tarot reading with its cards, newest first, plus the cards that keep coming back.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { SignedOut } from "@/components/play/PlayShell";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId } from "@/lib/supabase";
import { spreadDef } from "@/lib/tarot/engine";
import { readingHistory, recurringCards } from "@/lib/tarot/store";
import { dirFor } from "@/lib/web-copy";
import "../tarot.css";

export const dynamic = "force-dynamic";

export default async function TarotHistory({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const viewer = await getSessionViewer();
  if (!viewer) return <SignedOut path="/tarot/history" lang={(await searchParams).lang} />;
  const locale = viewer.uiLocale;
  const ar = locale === "ar";
  const items = await readingHistory(await currentTenantId(), viewer.id, 60);
  const recurring = recurringCards(items);
  const date = (iso: string) => new Date(iso).toLocaleDateString(ar ? "ar" : "en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="wc wc-app" dir={dirFor(locale)} lang={locale}>
      <main className="tr-page">
        <div className="tr">
          <div className="tr-top">
            <Link className="tr-ghost" href="/tarot">
              ← {ar ? "غرفة القراءة" : "Reading room"}
            </Link>
          </div>
          <h1 className="tr-h2">{ar ? "قراءاتي" : "My readings"}</h1>
          {recurring.length ? (
            <section className="tr-block">
              <h3 className="tr-h3">{ar ? "أوراق تتكرر معك" : "Cards that keep returning"}</h3>
              <div className="tr-patterns">
                {recurring.map((c) => (
                  <span key={c.id}>
                    {ar ? c.nameAr : c.nameEn} × {c.count}
                  </span>
                ))}
              </div>
            </section>
          ) : null}
          {items.length === 0 ? <p className="tr-note">{ar ? "لا توجد قراءات بعد." : "No readings yet."}</p> : null}
          <div className="tr-history">
            {items.map((it) => {
              const def = spreadDef(it.spread);
              return (
                <Link key={it.id} href={`/tarot?r=${it.id}`} className="tr-block tr-hist">
                  <small className="tr-eyebrow">
                    {def?.emoji} {ar ? def?.ar : def?.en} · {date(it.createdAt)}
                    {it.done ? "" : ar ? " · لم تكتمل" : " · unfinished"}
                  </small>
                  <b>{it.title || it.question || (ar ? "قراءة عامة" : "A general reading")}</b>
                  <span className="tr-hist-cards">
                    {it.cards.slice(0, 10).map((c, i) => (
                      <span key={i} className="tr-mini" title={ar ? c.nameAr : c.nameEn}>
                        {c.image ? <img src={c.image} alt="" className={c.r ? "tr-flip180" : ""} /> : <span>{c.emoji}</span>}
                      </span>
                    ))}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
