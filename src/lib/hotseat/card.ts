// Pure: how the live Daily Hot Seat episode replaces a hot seat room card on Home / Rooms.

/** What the Home / Rooms hot seat card shows while an episode is live: its banner and title, players and whether this viewer finished. */
export type ShowCard = { image: string | null; titleAr: string; titleEn: string; players: number; answered: boolean };

/** Puts the live show on a hot seat room card (banner, title, players, answered); other rooms stay as they are. */
export function withShow<R extends { mechanic: string; image: string | null; round: unknown; answered: boolean; players: number }>(r: R, card: ShowCard | null): R {
  if (!card || r.mechanic !== "hot_seat") return r;
  const round = { ...((r.round as Record<string, unknown>) ?? { options: [], extra: {}, id: "", day: "", status: "approved", source: "hotseat" }), promptAr: card.titleAr, promptEn: card.titleEn };
  return { ...r, image: card.image ?? r.image, round, answered: card.answered, players: card.players };
}
