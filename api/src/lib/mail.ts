import nodemailer from "nodemailer";

export type MailResult = {
  sent: boolean;
  skipped?: boolean;
  error?: string;
  provider?: "resend" | "smtp";
};

export function mailStatus() {
  const resendKey = Boolean((process.env.RESEND_API_KEY || "").trim());
  const smtp = Boolean(
    (process.env.SMTP_HOST || "").trim() &&
      (process.env.SMTP_USER || "").trim() &&
      (process.env.SMTP_PASS || "").trim()
  );
  return {
    resendConfigured: resendKey,
    smtpConfigured: smtp,
    resendFrom: resendFrom(),
    smtpFrom: smtpConfigured() ? smtpFrom() : null,
    note: !resendKey && !smtp
      ? "No email provider configured on the API (set RESEND_API_KEY and/or SMTP_*)."
      : resendKey && !smtp
        ? "Resend only (free tier can only email your Resend signup address until you verify a domain)."
        : "OK — will try Resend then SMTP fallback.",
  };
}

function resendConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || "").trim());
}

function smtpConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST || "").trim() &&
      (process.env.SMTP_USER || "").trim() &&
      (process.env.SMTP_PASS || "").trim()
  );
}

/** Resend requires a verified domain or onboarding@resend.dev — never a random Gmail. */
function resendFrom(): string {
  const raw = (
    process.env.RESEND_FROM ||
    process.env.SMTP_FROM ||
    "YTMP <onboarding@resend.dev>"
  ).trim();
  const lower = raw.toLowerCase();
  if (
    !raw ||
    lower.includes("@gmail.com") ||
    lower.includes("@googlemail.com") ||
    lower.includes("@yahoo.") ||
    lower.includes("@outlook.") ||
    lower.includes("@hotmail.") ||
    lower.includes("@icloud.")
  ) {
    return "YTMP <onboarding@resend.dev>";
  }
  return raw;
}

function smtpFrom(): string {
  const user = (process.env.SMTP_USER || "").trim();
  return (
    (process.env.SMTP_FROM || "").trim() ||
    (user ? `YTMP <${user}>` : "") ||
    process.env.SUPPORT_EMAIL ||
    "noreply@ytmp.app"
  );
}

/** Public marketing site for email links (never localhost on production/Vercel). */
export function publicWebsiteUrl(): string {
  const raw = (process.env.PUBLIC_WEBSITE_URL || "").trim().replace(/\/+$/, "");
  const isLocal = !raw || /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?/i.test(raw);
  const onProd = process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
  if (onProd) {
    if (raw && !isLocal) return raw;
    return "https://ytmp-website.vercel.app";
  }
  return raw || "http://127.0.0.1:3000";
}

function transporter() {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: (process.env.SMTP_HOST || "").trim(),
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: {
      user: (process.env.SMTP_USER || "").trim(),
      pass: (process.env.SMTP_PASS || "").trim(),
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

async function sendWithResend(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<MailResult> {
  const key = (process.env.RESEND_API_KEY || "").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const from = resendFrom();
    console.info("[mail] Resend →", opts.to, "from", from);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: opts.subject,
        text: opts.text,
        html: opts.html || opts.text.replace(/\n/g, "<br/>"),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      let detail = body.slice(0, 500) || res.statusText;
      try {
        const j = JSON.parse(body) as { message?: string };
        if (j.message) detail = j.message;
      } catch {
        /* keep raw */
      }
      const error = `Resend ${res.status}: ${detail}`;
      console.error("[mail]", error);
      return { sent: false, error, provider: "resend" };
    }
    console.info("[mail] Resend OK →", opts.to);
    return { sent: true, provider: "resend" };
  } catch (e) {
    const error =
      e instanceof Error
        ? e.name === "AbortError"
          ? "Resend request timed out"
          : e.message
        : "Resend send failed";
    console.error("[mail]", error);
    return { sent: false, error, provider: "resend" };
  } finally {
    clearTimeout(timer);
  }
}

async function sendWithSmtp(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<MailResult> {
  try {
    const from = smtpFrom();
    console.info("[mail] SMTP →", opts.to, "from", from, "host", process.env.SMTP_HOST);
    await transporter().sendMail({
      from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html || opts.text.replace(/\n/g, "<br/>"),
    });
    console.info("[mail] SMTP OK →", opts.to);
    return { sent: true, provider: "smtp" };
  } catch (e) {
    const error = e instanceof Error ? e.message : "send failed";
    console.error("[mail] SMTP", error);
    return { sent: false, error, provider: "smtp" };
  }
}

/**
 * Prefer Resend; always fall back to SMTP when Resend fails or is unavailable.
 * Free Resend only delivers to your Resend signup email until a domain is verified.
 */
export async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<MailResult> {
  const errors: string[] = [];

  if (resendConfigured()) {
    const r = await sendWithResend(opts);
    if (r.sent) return r;
    if (r.error) errors.push(r.error);
  }

  if (smtpConfigured()) {
    const s = await sendWithSmtp(opts);
    if (s.sent) return s;
    if (s.error) errors.push(`SMTP: ${s.error}`);
    return {
      sent: false,
      error: errors.join(" | ") || s.error || "SMTP failed",
      provider: "smtp",
    };
  }

  if (errors.length) {
    return {
      sent: false,
      error:
        errors.join(" | ") +
        " (no SMTP fallback — set SMTP_HOST/USER/PASS to send to any address)",
      provider: "resend",
    };
  }

  console.warn("[mail] No RESEND_API_KEY or SMTP — skipping email to", opts.to);
  return {
    sent: false,
    skipped: true,
    error: "Email not configured (set RESEND_API_KEY and/or SMTP_* on the API host)",
  };
}

export async function sendLicenseEmail(opts: {
  to: string;
  licenseKey: string;
  plan: string;
  endsAt?: Date | string | null;
}): Promise<MailResult> {
  const site = publicWebsiteUrl();
  const downloadPage = `${site}/download`;
  const activatePage = `${site}/activate`;
  const accountPage = `${site}/account`;
  const installer = (process.env.DOWNLOAD_URL || "").trim();

  const ends =
    opts.endsAt == null
      ? ""
      : `\nValid until: ${new Date(opts.endsAt).toUTCString()}`;

  const text = [
    "Your YTMP license is ready.",
    "",
    `Plan: ${opts.plan}`,
    `License key: ${opts.licenseKey}`,
    ends.trim(),
    "",
    "Get started:",
    `1. Download YTMP: ${downloadPage}`,
    installer ? `   Installer: ${installer}` : "",
    "2. Open the app and paste this key to Activate",
    `3. Activation help: ${activatePage}`,
    `4. Account / status: ${accountPage}`,
    "",
    "If you did not request this, ignore this email.",
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="font-family:Segoe UI,system-ui,sans-serif;line-height:1.5;color:#0f172a;max-width:520px">
      <h2 style="margin:0 0 12px;font-size:20px">Your YTMP license is ready</h2>
      <p style="margin:0 0 8px"><strong>Plan:</strong> ${escapeHtml(opts.plan)}</p>
      <p style="margin:0 0 8px"><strong>License key:</strong>
        <code style="font-size:15px;background:#f1f5f9;padding:2px 8px;border-radius:6px">${escapeHtml(opts.licenseKey)}</code>
      </p>
      ${
        opts.endsAt
          ? `<p style="margin:0 0 16px;color:#475569"><strong>Valid until:</strong> ${escapeHtml(new Date(opts.endsAt).toUTCString())}</p>`
          : ""
      }
      <ol style="margin:0 0 16px;padding-left:1.25rem">
        <li style="margin-bottom:8px"><a href="${downloadPage}">Download YTMP</a>${
          installer ? ` (<a href="${escapeHtml(installer)}">direct installer</a>)` : ""
        }</li>
        <li style="margin-bottom:8px">Open the app and paste your key to Activate</li>
        <li style="margin-bottom:8px"><a href="${activatePage}">Activation help</a></li>
        <li><a href="${accountPage}">Account / status</a></li>
      </ol>
      <p style="margin:0;color:#64748b;font-size:13px">If you did not request this, ignore this email.</p>
    </div>
  `.trim();

  return sendMail({
    to: opts.to,
    subject: "Your YTMP license key",
    text,
    html,
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
