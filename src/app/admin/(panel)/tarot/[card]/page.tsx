// Admin → Tarot → one card: its picture and the meanings the reader is given (blank = the built-in meaning).

import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { ImageField } from "@/components/admin/ImageField";
import { requireAdmin } from "@/lib/admin/auth";
import { cardOf, CARDS, MEANING_FIELDS } from "@/lib/tarot/cards";
import { tarotDeck } from "@/lib/tarot/store";
import { saveTarotCardAction } from "../../../tarot-actions";

export const dynamic = "force-dynamic";

const LABEL: Record<(typeof MEANING_FIELDS)[number], string> = {
  symbols: "Symbols on the card",
  upright: "Upright meaning",
  reversed: "Reversed meaning",
  love: "Love & relationships",
  career: "Career & work",
  money: "Money",
  self: "Personal growth, emotional & spiritual",
  shadow: "Hidden influence / shadow",
  advice: "Advice",
};

export default async function AdminTarotCard({ params, searchParams }: { params: Promise<{ card: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const admin = await requireAdmin("play");
  const { card: id } = await params;
  const sp = await searchParams;
  const card = cardOf(id);
  if (!card) notFound();
  const deck = await tarotDeck(admin.tenantId);
  const row = deck.get(id);
  const i = CARDS.findIndex((c) => c.id === id);
  const prev = CARDS[(i + 77) % 78];
  const next = CARDS[(i + 1) % 78];
  return (
    <>
      <p className="row" style={{ justifyContent: "space-between" }}>
        <Link href="/admin/tarot">← Tarot reader</Link>
        <span>
          <Link href={`/admin/tarot/${prev.id}`}>‹ {prev.nameEn}</Link> · <Link href={`/admin/tarot/${next.id}`}>{next.nameEn} ›</Link>
        </span>
      </p>
      <h1>
        {card.emoji} {card.nameEn} <span className="muted" dir="rtl">· {card.nameAr}</span>
      </h1>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="muted">
        {card.associations}. Keywords upright: {card.keywordsUp.join(", ")} · reversed: {card.keywordsRev.join(", ")}.
      </p>
      <form action={saveTarotCardAction} className="card" style={{ display: "grid", gap: 12 }}>
        <input type="hidden" name="card" value={id} />
        <ImageField name="image_path" label="Card picture" hint="Portrait, about 0.62 : 1. Shown upright; reversed cards are turned by the app." path={row?.imagePath ?? null} url={row?.image ?? null} ratio="0.62 / 1" maxSide={1600} />
        <p className="muted" style={{ margin: 0 }}>
          The reader receives these meanings for this card. Leave a box empty to use the built-in text shown in grey.
        </p>
        {MEANING_FIELDS.map((f) => (
          <label key={f}>
            {LABEL[f]}
            <textarea name={f} defaultValue={row?.meaning[f] ?? ""} placeholder={card[f]} maxLength={600} rows={2} />
          </label>
        ))}
        <button type="submit">Save card</button>
      </form>
    </>
  );
}
