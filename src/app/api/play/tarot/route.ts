// AI Tarot Reader: one POST with an action — intake (understand the question), start (open a reading: free to choose),
// layout (variant / size before picking), reveal (charge the Ping and show the faces; the daily card is free), shuffle / cut (before the first pick), pick (lock a face-down card), read
// (the AI reading of the drawn cards), ask (follow-up), clarify (one more card from the remaining deck), rename.

import { NextResponse, type NextRequest } from "next/server";
import { err, readJson, sameOrigin } from "@/lib/security/request";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId } from "@/lib/supabase";
import { askFollowup, cutReading, drawClarifier, interpret, intake, pickSlot, renameReading, revealReading, setLayout, shuffleReading, startReading, type TarotView } from "@/lib/tarot/store";

export const runtime = "nodejs";
export const maxDuration = 120;

type Body = { action?: string; id?: string; spread?: string; variant?: string; size?: number; question?: string; clarifier?: string; category?: string; slot?: number; at?: number; text?: string; aspect?: string; title?: string };

const STATUS: Record<string, number> = { not_found: 404, locked: 409, taken: 409, full: 409, bad_slot: 400, busy: 409, slow_down: 429, not_ready: 409, limit: 403 };

function reply(r: TarotView | { error: string }) {
  return "error" in r ? err(STATUS[r.error] ?? 400, r.error) : NextResponse.json({ view: r });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return err(403, "forbidden");
  const viewer = await getSessionViewer();
  if (!viewer) return err(401, "signed_out");
  const b = (await readJson<Body>(req)) ?? {};
  const tenantId = await currentTenantId();
  const id = String(b.id ?? "");
  switch (b.action) {
    case "intake":
      return NextResponse.json({ intake: await intake(tenantId, viewer, String(b.question ?? "")) });
    case "start": {
      const r = await startReading(tenantId, viewer, { spread: String(b.spread ?? ""), variant: b.variant, size: Number(b.size), question: b.question, clarifier: b.clarifier, category: b.category });
      if (!r.ok) return err(r.error === "need_ping" ? 402 : r.error === "slow_down" ? 429 : 400, r.error, { cost: r.cost });
      return NextResponse.json({ view: r.view, balance: r.balance });
    }
    case "layout":
      return reply(await setLayout(tenantId, viewer, id, { variant: b.variant, size: Number(b.size) }));
    case "reveal": {
      const r = await revealReading(tenantId, viewer, id, String(b.question ?? ""));
      if (!r.ok) return err(r.error === "need_ping" ? 402 : r.error === "not_found" ? 404 : 409, r.error, { cost: r.cost });
      return NextResponse.json({ view: r.view, balance: r.balance });
    }
    case "shuffle":
      return reply(await shuffleReading(tenantId, viewer, id));
    case "cut":
      return reply(await cutReading(tenantId, viewer, id, Number(b.at)));
    case "pick":
      return reply(await pickSlot(tenantId, viewer, id, Number(b.slot)));
    case "read":
      return reply(await interpret(tenantId, viewer, id));
    case "ask":
      return reply(await askFollowup(tenantId, viewer, id, String(b.text ?? "")));
    case "clarify":
      return reply(await drawClarifier(tenantId, viewer, id, Number(b.slot), String(b.aspect ?? "")));
    case "rename":
      return (await renameReading(viewer, id, String(b.title ?? ""))) ? NextResponse.json({ ok: true }) : err(404, "not_found");
    default:
      return err(400, "bad_action");
  }
}
