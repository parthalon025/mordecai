import { Office365OutlookService } from "../../generated";
import { STATUS_LABEL, formatDate, type DevelopmentPlan } from "@/lib/development";
import { DOMAINS, DOMAIN_HEX, domainCounts, type Person } from "@/lib/roster";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { isNatural } from "@/lib/ranks";
import { onSkin, fill } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { GALLUP_REPORTS } from "@/lib/report-import";

/* ---------- Recipients ---------- */

const EMAIL_RE = /^[^\s@;,<>"()]+@[^\s@;,<>"()]+\.[^\s@;,<>"()]{2,}$/;

export function parseRecipients(input: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of input.split(/[;,\s]+/)) {
    const v = raw.trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    (EMAIL_RE.test(v) ? valid : invalid).push(v);
  }
  return { valid, invalid };
}

/* ---------- Encoding ---------- */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const paragraphs = (s: string) => escapeHtml(s.trim()).replace(/\r?\n/g, "<br>");

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? "");
      const comma = url.indexOf(",");
      if (comma < 0) reject(new Error("Could not encode the attachment."));
      else resolve(url.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error("Could not encode the attachment."));
    reader.readAsDataURL(blob);
  });
}

/* ---------- Send ---------- */

export interface OutgoingEmail {
  to: string[];
  cc: string[];
  subject: string;
  html: string;
  attachment?: { name: string; base64: string };
}

export async function sendEmail(email: OutgoingEmail): Promise<void> {
  const result = await Office365OutlookService.SendEmailV2({
    To: email.to.join(";"),
    Cc: email.cc.length ? email.cc.join(";") : undefined,
    Subject: email.subject,
    Body: email.html,
    Importance: "Normal",
    Attachments: email.attachment
      ? [{ Name: email.attachment.name, ContentBytes: email.attachment.base64 }]
      : undefined,
  });
  if (!result.success) {
    console.error("send email failed", result.error);
    throw result.error;
  }
}

/* ---------- Templates (inline styles for mail clients) ---------- */

const FONT = "font-family:'Segoe UI',Arial,sans-serif;";
const H2 = `${FONT}font-size:20px;font-weight:700;color:#18181b;margin:24px 0 4px;`;
const H3 = `${FONT}font-size:15px;font-weight:700;color:#18181b;margin:20px 0 8px;`;
const P = `${FONT}font-size:14px;line-height:1.5;color:#27272a;margin:0 0 8px;`;
const CELL = `${FONT}font-size:14px;line-height:1.45;color:#27272a;padding:6px 10px 6px 0;vertical-align:top;`;
const LABEL = `${FONT}font-size:12px;color:#52525b;padding:6px 12px 6px 0;vertical-align:top;white-space:nowrap;`;

function chip(text: string, bg: string): string {
  return `<span style="${FONT}display:inline-block;background:${bg};color:#ffffff;border-radius:10px;padding:2px 8px;font-size:12px;font-weight:600;">${escapeHtml(text)}</span>`;
}

function wrap(inner: string): string {
  return `<div style="max-width:640px;">${inner}</div>`;
}

function noteBlock(note: string): string {
  return note.trim() ? `<p style="${P}">${paragraphs(note)}</p>` : "";
}

function attachedLine(attached: boolean, what: string): string {
  return attached ? `<p style="${P}color:#52525b;">${escapeHtml(what)} is attached as a PDF.</p>` : "";
}

/** What else goes on someone's own summary. Plain wording: this email goes to them. */
export interface SheetExtras {
  practices: string[];
  synergies: { pair: string; text: string }[];
  alliances: string[];
  /** Only when the manager chooses to include it. */
  path?: { label: string; detail: string };
}

export function personEmailHtml(
  person: Person,
  plan: DevelopmentPlan | undefined,
  note: string,
  attached: boolean,
  extras?: SheetExtras,
): string {
  const top5 = person.themes.filter((t) => isNatural(t.rank));
  const themes = top5
    .map(
      (t) => `<tr>
  <td style="${CELL}font-weight:700;width:28px;">${t.rank}</td>
  <td style="${CELL}"><strong>${escapeHtml(t.theme)}</strong>&nbsp; ${chip(t.domain, DOMAIN_HEX[t.domain].strong)}<br>${escapeHtml(onSkin(PLAIN, () => THEME_GUIDE[t.theme]?.summary ?? ""))}</td>
</tr>`,
    )
    .join("");

  const planRows: [string, string][] = plan?.goal
    ? ([
        ["Goal", plan.goal],
        ["Lead with", plan.leadTheme],
        ["How you'll use it", plan.approach],
        ["Partner", plan.partner],
        ["Next check-in", formatDate(plan.checkIn, "EEEE, MMMM d, yyyy")],
        ["Status", STATUS_LABEL[plan.status]],
      ] as [string, string][]).filter(([, v]) => v)
    : [];
  const planHtml = planRows.length
    ? `<h3 style="${H3}">Development plan</h3><table role="presentation" cellpadding="0" cellspacing="0">${planRows
        .map(([k, v]) => `<tr><td style="${LABEL}">${escapeHtml(k)}</td><td style="${CELL}">${paragraphs(v)}</td></tr>`)
        .join("")}</table>`
    : "";

  const asks = top5
    .map((t) => `<li style="${P}"><strong>${escapeHtml(t.theme)}:</strong> ${escapeHtml(onSkin(PLAIN, () => THEME_GUIDE[t.theme]?.ask ?? ""))}</li>`)
    .join("");
  const list = (items: string[]) => `<ul style="padding-left:18px;margin:0;">${items.map((i) => `<li style="${P}">${escapeHtml(i)}</li>`).join("")}</ul>`;
  const extrasHtml = extras
    ? [
        extras.practices.length ? `<h3 style="${H3}">How you tend to lead</h3>${list(extras.practices)}` : "",
        extras.synergies.length
          ? `<h3 style="${H3}">How your top themes work together</h3><ul style="padding-left:18px;margin:0;">${extras.synergies
              .map((x) => `<li style="${P}"><strong>${escapeHtml(x.pair)}:</strong> ${escapeHtml(x.text)}</li>`)
              .join("")}</ul>`
          : "",
        extras.alliances.length ? `<h3 style="${H3}">Your partnerships</h3>${list(extras.alliances)}` : "",
        extras.path ? `<h3 style="${H3}">What you want next</h3><p style="${P}"><strong>${escapeHtml(extras.path.label)}.</strong> ${escapeHtml(extras.path.detail)}</p>` : "",
      ].join("\n")
    : "";

  return wrap(`${noteBlock(note)}
<h2 style="${H2}">${escapeHtml(person.name)} · CliftonStrengths summary</h2>
<p style="${P}">Dominant domain: ${person.dominantDomains.map((d) => chip(d, DOMAIN_HEX[d].strong)).join(" ")}</p>
<h3 style="${H3}">Signature themes</h3>
<table role="presentation" cellpadding="0" cellspacing="0">${themes}</table>
${extrasHtml}
${planHtml}
<h3 style="${H3}">Questions to reflect on</h3>
<ul style="padding-left:18px;margin:0;">${asks}</ul>
${attachedLine(attached, "Your full summary")}`);
}

export function teamEmailHtml(people: Person[], note: string, attached: boolean): string {
  const balance = DOMAINS.map((d) => ({
    d,
    n: people.reduce((s, p) => s + domainCounts(p.themes, 5)[d], 0),
  }));
  const counts = new Map<string, number>();
  people.forEach((p) => p.themes.filter((t) => t.rank <= 10).forEach((t) => counts.set(t.theme, (counts.get(t.theme) ?? 0) + 1)));
  const common = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);

  return wrap(`${noteBlock(note)}
<h2 style="${H2}">Team strengths summary</h2>
<p style="${P}">${people.length} ${people.length === 1 ? "profile" : "profiles"}</p>
<h3 style="${H3}">Top-5 themes by domain</h3>
<table role="presentation" cellpadding="0" cellspacing="0">${balance
    .map((b) => `<tr><td style="${CELL}">${chip(b.d, DOMAIN_HEX[b.d].strong)}</td><td style="${CELL}font-weight:700;">${b.n}</td></tr>`)
    .join("")}</table>
<h3 style="${H3}">Most common top-10 themes</h3>
<table role="presentation" cellpadding="0" cellspacing="0">${common
    .map(([t, n]) => `<tr><td style="${CELL}"><strong>${escapeHtml(t)}</strong></td><td style="${CELL}">${n} ${n === 1 ? "person" : "people"}</td></tr>`)
    .join("")}</table>
<h3 style="${H3}">Team members</h3>
<table role="presentation" cellpadding="0" cellspacing="0">${people
    .map(
      (p) =>
        `<tr><td style="${CELL}"><strong>${escapeHtml(p.name)}</strong></td><td style="${CELL}">${p.dominantDomains
          .map((d) => chip(d, DOMAIN_HEX[d].strong))
          .join(" ")}</td></tr>`,
    )
    .join("")}</table>
${attachedLine(attached, "The full team overview")}`);
}

export function inviteEmailHtml(note: string): string {
  const domains = DOMAINS.map((d) => chip(d, DOMAIN_HEX[d].strong)).join(" ");
  return wrap(`${noteBlock(note)}
<h3 style="${H3}">How to add your profile</h3>
<ol style="padding-left:18px;margin:0;">
  <li style="${P}">Find your CliftonStrengths report, or take the assessment if you haven't yet.</li>
  <li style="${P}">Reply to this email with the PDF Gallup gives you (the "ALL_34" full report is best; "${GALLUP_REPORTS.top5}" works too), or just list your themes in rank order.</li>
</ol>
<p style="${P}margin-top:12px;">Every profile adds to our team picture across the four domains: ${domains}</p>
<p style="${P}color:#52525b;">Sharing is optional, and your results are only added with your OK. I keep your name, ranked themes and domains, plus the personal descriptions from your report if you share the full PDF. They describe how you tend to work, not your performance.</p>`);
}

export interface PairEmailInput {
  a: string;
  b: string;
  axisLabel?: string;
  brings?: [string, string];
  friction?: string;
  fits: { a: string; b: string }[];
}

export function pairEmailHtml(pair: PairEmailInput, note: string): string {
  const rows: string[] = [];
  if (pair.axisLabel && pair.brings) {
    rows.push(
      `<tr><td style="${LABEL}">${escapeHtml(pair.a)} brings</td><td style="${CELL}">${escapeHtml(pair.brings[0])}</td></tr>`,
      `<tr><td style="${LABEL}">${escapeHtml(pair.b)} brings</td><td style="${CELL}">${escapeHtml(pair.brings[1])}</td></tr>`,
    );
  }
  if (pair.fits.length) {
    rows.push(
      `<tr><td style="${LABEL}">Balancing themes</td><td style="${CELL}">${pair.fits
        .map((f) => `${escapeHtml(f.a)} ↔ ${escapeHtml(f.b)}`)
        .join("<br>")}</td></tr>`,
    );
  }
  if (pair.friction) {
    rows.push(`<tr><td style="${LABEL}">Watch for</td><td style="${CELL}">${escapeHtml(pair.friction)}</td></tr>`);
  }
  return wrap(`${noteBlock(note)}
<h2 style="${H2}">${escapeHtml(pair.a)} + ${escapeHtml(pair.b)}</h2>
${pair.axisLabel ? `<p style="${P}">${escapeHtml(pair.axisLabel)}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0">${rows.join("")}</table>`);
}

export function all34EmailHtml(note: string): string {
  return wrap(`${noteBlock(note)}
<h3 style="${H3}">Why the full 34</h3>
<p style="${P}">${fill("Your {top5} shows what you lead with.", PLAIN)} The full ranking also shows your supporting themes and the ones you lean on others for, which makes partner suggestions and development goals much more precise.</p>
<p style="${P}">If you already have the full report, just share the "ALL_34" PDF. Sharing is optional.</p>`);
}

/** A 1:1 prep sheet: plain sections of short lines, sent to the manager. */
export interface PrepSection {
  title: string;
  lines: { label?: string; text: string }[];
}

export function prepEmailHtml(person: string, subtitle: string, sections: PrepSection[], note: string): string {
  // Leaves the app, so always in plain words.
  return sheetEmailHtml(`${fill("{Duel prep:plain}", PLAIN)} · ${person}`, subtitle, sections, note);
}

/** A plain message from the manager, nothing else. */
export function noteEmailHtml(note: string): string {
  return wrap(noteBlock(note));
}

/** A titled sheet of short sections (playbooks, plans, guides). */
export function sheetEmailHtml(heading: string, subtitle: string, sections: PrepSection[], note: string): string {
  const body = sections
    .map(
      (s) =>
        `<h3 style="${H3}">${escapeHtml(s.title)}</h3><ul style="padding-left:18px;margin:0;">${s.lines
          .map((l) => `<li style="${P}">${l.label ? `<strong>${escapeHtml(l.label)}:</strong> ` : ""}${escapeHtml(l.text)}</li>`)
          .join("")}</ul>`,
    )
    .join("");
  return wrap(`${noteBlock(note)}
<h2 style="${H2}">${escapeHtml(heading)}</h2>
${subtitle ? `<p style="${P}color:#52525b;">${escapeHtml(subtitle)}</p>` : ""}
${body}`);
}
