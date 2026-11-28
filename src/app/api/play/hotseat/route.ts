// Daily Hot Seat: POST { option } (a tapped quick reply) or { text } (a typed answer) runs the local show
// engine — no AI call — and returns the updated conversation. { action: "share" } records a share; { action: "challenge" } returns the viewer's challenge link code.

import { NextResponse, type NextRequest } from "next/server";
import { trackEvent } from "@/lib/events";
import { answerShow, challengeCode } from "@/lib/hotseat/store";
import { err, readJson, sameOrigin } from "@/lib/security/request";
import { getSessionViewer } from "@/lib/session";
import { currentTenantId } from "@/lib/supabase";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return err(403, "forbidden");
  const viewer = await getSessionViewer();
  if (!viewer) return err(401, "signed_out");
  const body = await readJson<{ option?: string; text?: string; action?: string; episode?: string }>(req);
  if (body?.action === "challenge") {
    const code = await challengeCode(await currentTenantId(), viewer);
    if (!code) return err(409, "not_finished");
    return NextResponse.json({ code });
  }
  if (body?.action === "share") {
    await trackEvent({ viewerHmac: viewer.phoneHmac, name: "hotseat_share", props: { episode: String(body.episode ?? "").slice(0, 40) } });
    return NextResponse.json({ ok: true });
  }
  const option = typeof body?.option === "string" ? body.option.slice(0, 32) : null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 500) : "";
  if (!option && !text) return err(400, "empty");
  const r = await answerShow(await currentTenantId(), viewer, option ? { option } : { text });
  if ("error" in r) return err(r.error === "slow_down" ? 429 : 404, r.error);
  return NextResponse.json(r);
}
