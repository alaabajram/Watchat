// Admin → Tarot: the AI Tarot Reader — reader persona and prices, the deck pictures (bulk upload by file name),
// per-card meanings, and a quick look at readings.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { ImageField } from "@/components/admin/ImageField";
import { TarotDeckUpload } from "@/components/admin/TarotDeckUpload";
import { RitualTracks } from "@/components/admin/RitualTracks";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/supabase";
import { CARDS, SUIT_NAMES } from "@/lib/tarot/cards";
import { READER_MODELS, SPREAD_KEYS } from "@/lib/tarot/settings";
import { spreadDef } from "@/lib/tarot/engine";
import { tarotConfig, tarotDeck } from "@/lib/tarot/store";
import { saveTarotSettingsAction } from "../../tarot-actions";

export const dynamic = "force-dynamic";

export default async function AdminTarot({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const admin = await requireAdmin("play");
  const sp = await searchParams;
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [cfg, deck, { count: readings }, { count: paid }] = await Promise.all([
    tarotConfig(admin.tenantId),
    tarotDeck(admin.tenantId),
    db().from("tarot_sessions").select("id", { count: "exact", head: true }).eq("tenant_id", admin.tenantId).gte("created_at", since),
    db().from("tarot_sessions").select("id", { count: "exact", head: true }).eq("tenant_id", admin.tenantId).gte("created_at", since).gt("ping", 0),
  ]);
  const s = cfg.settings;
  const withImage = CARDS.filter((c) => deck.get(c.id)?.image).length;
  const edited = CARDS.filter((c) => Object.keys(deck.get(c.id)?.meaning ?? {}).length).length;
  return (
    <>
      <h1>Tarot reader</h1>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="muted">
        The AI Tarot Reader at <a href="/tarot" target="_blank" rel="noreferrer">/tarot</a>: viewers shuffle, cut and pick their own cards from a full 78-card deck held on the server; the AI only reads the cards they picked. Daily card free once a day; full readings cost Ping. Last 30 days: <b>{readings ?? 0}</b> readings ({paid ?? 0} paid).
      </p>

      <h2>Deck pictures ({withImage}/78)</h2>
      <TarotDeckUpload have={CARDS.filter((c) => deck.get(c.id)?.image).map((c) => c.id)} />
      {(["major", "cups", "swords", "wands", "pentacles"] as const).map((suit) => (
        <details key={suit} open={suit === "major"} style={{ marginTop: 10 }}>
          <summary>
            <b>{SUIT_NAMES[suit].en}</b> <span className="muted">({CARDS.filter((c) => c.suit === suit && deck.get(c.id)?.image).length}/{CARDS.filter((c) => c.suit === suit).length} pictures)</span>
          </summary>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8, marginTop: 8 }}>
            {CARDS.filter((c) => c.suit === suit).map((c) => {
              const row = deck.get(c.id);
              return (
                <Link key={c.id} href={`/admin/tarot/${c.id}`} style={{ display: "grid", gap: 3, fontSize: 12, textDecoration: "none", color: "inherit" }}>
                  <span style={{ aspectRatio: "0.62", borderRadius: 8, overflow: "hidden", display: "grid", placeItems: "center", background: row?.image ? "#000" : "#f3ead6", border: row?.image ? "1px solid #c9a45c" : "1px dashed #c9a45c", fontSize: 26 }}>
                    {row?.image ? <img src={row.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : c.emoji}
                  </span>
                  <span>
                    {c.nameEn}
                    {Object.keys(row?.meaning ?? {}).length ? " ✎" : ""}
                  </span>
                </Link>
              );
            })}
          </div>
        </details>
      ))}
      <p className="muted" style={{ fontSize: 13 }}>
        Click a card to replace its picture or adjust its meanings ({edited} card{edited === 1 ? "" : "s"} edited, marked ✎). Cards without a picture show a gold name plate until you add one.
      </p>

      <h2>Reader &amp; prices</h2>
      <form action={saveTarotSettingsAction} className="card" style={{ display: "grid", gap: 12 }}>
        <div className="row" style={{ gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
          <ImageField name="reader_path" label="Reader portrait" hint="Square. Shown in the reading room." path={cfg.readerPath} url={cfg.reader} ratio="1 / 1" />
          <ImageField name="back_path" label="Card back" hint="Portrait (about 0.62 wide : 1 high). Used for every face-down card." path={cfg.backPath} url={cfg.back} ratio="0.62 / 1" maxSide={1600} />
        </div>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label>
            Reader name (Arabic)
            <input name="readerNameAr" defaultValue={s.readerNameAr} maxLength={40} dir="rtl" />
          </label>
          <label>
            Reader name (English)
            <input name="readerNameEn" defaultValue={s.readerNameEn} maxLength={40} />
          </label>
        </div>
        <label>
          Greeting (Arabic)
          <textarea name="greetingAr" defaultValue={s.greetingAr} maxLength={300} rows={2} dir="rtl" />
        </label>
        <label>
          Greeting (English)
          <textarea name="greetingEn" defaultValue={s.greetingEn} maxLength={300} rows={2} />
        </label>
        <label>
          House style for the reader <span className="muted">(optional, e.g. “warm, poetic, references the desert and the sea”)</span>
          <textarea name="styleNote" defaultValue={s.styleNote} maxLength={400} rows={2} />
        </label>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label>
            Ping · 1 card <input name="price1" type="number" min={0} max={10000} defaultValue={s.price1} style={{ width: 90 }} />
          </label>
          <label>
            3 cards <input name="price3" type="number" min={0} max={10000} defaultValue={s.price3} style={{ width: 90 }} />
          </label>
          <label>
            5 cards <input name="price5" type="number" min={0} max={10000} defaultValue={s.price5} style={{ width: 90 }} />
          </label>
          <label>
            Celtic Cross (10) <input name="price10" type="number" min={0} max={10000} defaultValue={s.price10} style={{ width: 90 }} />
          </label>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>The daily card is always free once a day. Follow-up questions and clarification cards are included in the reading&apos;s price.</p>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label>
            Follow-up questions per reading <input name="followups" type="number" min={0} max={30} defaultValue={s.followups} style={{ width: 70 }} />
          </label>
          <label>
            Clarification cards per reading <input name="clarifiers" type="number" min={0} max={5} defaultValue={s.clarifiers} style={{ width: 70 }} />
          </label>
          <label>
            Chance a card is reversed (%) <input name="reversedPct" type="number" min={0} max={100} defaultValue={s.reversedPct} style={{ width: 70 }} />
          </label>
          <label>
            Reader model
            <select name="model" defaultValue={s.model}>
              {READER_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label>
            Reader title (Arabic)
            <input name="readerTitleAr" defaultValue={s.readerTitleAr} maxLength={40} dir="rtl" />
          </label>
          <label>
            Reader title (English)
            <input name="readerTitleEn" defaultValue={s.readerTitleEn} maxLength={40} />
          </label>
        </div>

        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <label>
            Deck name (Arabic)
            <input name="deckNameAr" defaultValue={s.deckNameAr} maxLength={40} dir="rtl" />
          </label>
          <label>
            Deck name (English)
            <input name="deckNameEn" defaultValue={s.deckNameEn} maxLength={40} />
          </label>
        </div>

        <h3 style={{ margin: "8px 0 0" }}>Spread pictures</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Fills the whole card of each reading type in the reading room, behind its title, text and button (keep the main subject in the top half; the bottom is darkened for the text). Wide, about 16:9. Without a picture the card shows an emoji tile.</p>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          {SPREAD_KEYS.map((k) => (
            <ImageField key={k} name={`art_${k}`} label={spreadDef(k)?.en ?? k} path={s.spreadArt[k] ?? null} url={cfg.spreadArt[k] ?? null} ratio="16 / 9" />
          ))}
        </div>

        <h3 style={{ margin: "8px 0 0" }}>Meditation ritual music</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>The 30-second breathing ritual before a reading (the &quot;Quiet meditation&quot; card in the reading room) plays one of these each day. Every track plays once per round in a shuffled order, never the same two days running. Calm, slow pieces work best (oud, rain, singing bowls); MP3 up to 20 MB each, up to 30 tracks.</p>
        <RitualTracks initial={cfg.ritualTracks} />

        <h3 style={{ margin: "8px 0 0" }}>Reading background</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Fills the whole screen behind the reading: the chosen cards glow in the middle and the reader&apos;s words pop up as chat bubbles (tap for the next). Upload an animated GIF / WebP or a short MP4 / WebM loop, tall (9:16), with the reader in the top half and the table below. Leave empty to use the Today hero.</p>
        <ImageField name="readingBgPath" label="Reading background" hint="Tall, 9:16. Any size: big GIFs are turned into a light looping video." path={s.readingBgPath} url={cfg.readingBg} ratio="9 / 16" kind="motion" />

        <h3 style={{ margin: "8px 0 0" }}>Today page hero</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>The big reading-room card at the top of Today. Upload an animated GIF / WebP, or a short MP4 / WebM loop (plays muted, on repeat). Any size: a GIF or clip over 15 MB is turned into a light looping MP4 in your browser before it uploads.</p>
        <ImageField name="heroPath" label="Hero animation" hint="Wide, about 16:10." path={s.heroPath} url={cfg.hero} ratio="16 / 10" kind="motion" />
        {(
          [
            ["heroKicker", "Small label", 50],
            ["heroTitle", "Title", 60],
            ["heroText", "Text", 240],
            ["heroCta", "Button", 30],
          ] as const
        ).map(([k, label, n]) => (
          <div key={k} className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <label style={{ flex: 1, minWidth: 220 }}>
              {label} (Arabic)
              <input name={`${k}Ar`} defaultValue={s[`${k}Ar`]} maxLength={n} dir="rtl" />
            </label>
            <label style={{ flex: 1, minWidth: 220 }}>
              {label} (English)
              <input name={`${k}En`} defaultValue={s[`${k}En`]} maxLength={n} />
            </label>
          </div>
        ))}

        <label>
          <input type="checkbox" name="enabled" defaultChecked={s.enabled} /> Reading room open
        </label>
        <button type="submit">Save</button>
      </form>
    </>
  );
}
