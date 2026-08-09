import { json, options, requireAdmin } from "@/lib/admin";
import { mailStatus, sendMail } from "@/lib/mail";
import { readJson } from "@/lib/http";

export const maxDuration = 30;

export async function OPTIONS(req: Request) {
  return options(req);
}

/** Diagnoses email config (no secrets). */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return json(req, { error: "Unauthorized" }, 401);
  return json(req, { ok: true, mail: mailStatus() });
}

/** POST { to: "you@example.com" } — send a test message. */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return json(req, { error: "Unauthorized" }, 401);
  try {
    const body = await readJson<{ to?: string }>(req);
    const to = (body.to || "").trim().toLowerCase();
    if (!to || !to.includes("@")) {
      return json(req, { error: "Valid 'to' email required" }, 400);
    }
    const result = await sendMail({
      to,
      subject: "YTMP mail test",
      text: `YTMP mail test at ${new Date().toISOString()}\n\nIf you got this, outbound email works.`,
      html: `<p>YTMP mail test at <strong>${new Date().toISOString()}</strong>.</p><p>If you got this, outbound email works.</p>`,
    });
    return json(req, {
      ok: result.sent,
      sent: result.sent,
      skipped: result.skipped || false,
      error: result.error || null,
      provider: result.provider || null,
      mail: mailStatus(),
    });
  } catch (e) {
    return json(req, { error: e instanceof Error ? e.message : "Failed" }, 500);
  }
}
