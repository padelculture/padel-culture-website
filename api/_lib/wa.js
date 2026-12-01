// WhatsApp Business messages (WhatsApp Cloud API). No npm packages: fetch only.
// Two ways to connect (set one):
//   D360_API_KEY        API key from 360dialog (used when the number stays on the WhatsApp Business app via Coexistence)
// or, directly with Meta:
//   WA_TOKEN            permanent access token (Meta Business → System users → Generate token, permission whatsapp_business_messaging)
//   WA_PHONE_NUMBER_ID  the "Phone number ID" shown in WhatsApp Manager → API setup (not the phone number itself)
//   WA_ALERT_TO         optional, defaults to 918800571228 (owner's personal number). Number(s) that get the "player removed themselves" alert, e.g. 919876543210 (comma-separate several).
//                       Must not be the business number itself: WhatsApp can't message its own number.
//   WA_LANG             optional, template language code (default "en")
// Every message is a pre-approved template. The four templates and their exact text are in WHATSAPP-SETUP.md.
import { createRequire } from 'node:module';
import { DOCS, fsCall, plain } from './pay.js';

const require = createRequire(import.meta.url);
const fbConfig = require('../../src/data/firebase.json');

export const waConfigured = () => Boolean(process.env.D360_API_KEY || (process.env.WA_TOKEN && process.env.WA_PHONE_NUMBER_ID));

export const TEMPLATES = {
  booked: 'pc_booking_confirmed',       // to player: {{1}} name, {{2}} game, {{3}} date & time, {{4}} venue, {{5}} fee
  cancelled: 'pc_booking_cancelled',    // to player: {{1}} name, {{2}} game, {{3}} date & time
  removed: 'pc_booking_removed',        // to player: {{1}} name, {{2}} game, {{3}} date & time
  alert: 'pc_owner_cancel_alert',       // to owner:  {{1}} player name, {{2}} player mobile, {{3}} game, {{4}} date & time, {{5}} spots left
};

const digits = (phone) => String(phone || '').replace(/\D/g, '');

// Sends one template message. Never throws: returns { ok } or { ok: false, error }.
export async function sendTemplate(to, template, params) {
  const num = digits(to);
  if (!waConfigured()) return { ok: false, error: 'WhatsApp is not set up' };
  if (num.length < 10) return { ok: false, error: 'No mobile number' };
  try {
    const via360 = Boolean(process.env.D360_API_KEY);
    const url = via360 ? 'https://waba-v2.360dialog.io/messages' : `https://graph.facebook.com/v23.0/${process.env.WA_PHONE_NUMBER_ID}/messages`;
    const auth = via360 ? { 'D360-API-KEY': process.env.D360_API_KEY } : { Authorization: `Bearer ${process.env.WA_TOKEN}` };
    const r = await fetch(url, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: num.length === 10 ? `91${num}` : num,
        type: 'template',
        template: {
          name: template,
          language: { code: process.env.WA_LANG || 'en' },
          components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p ?? '').slice(0, 200) || '-' })) }],
        },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('WhatsApp send failed', template, j?.error?.message); return { ok: false, error: j?.error?.message || `HTTP ${r.status}` }; }
    return { ok: true };
  } catch (e) {
    console.error('WhatsApp send failed', template, e);
    return { ok: false, error: e.message };
  }
}

export async function alertOwner(params) {
  const list = String(process.env.WA_ALERT_TO || '918800571228').split(',').map((s) => s.trim()).filter(Boolean);
  return Promise.all(list.map((to) => sendTemplate(to, TEMPLATES.alert, params)));
}

// "Thu 3 Dec, 9:30 pm" in India time.
export function whenText(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const day = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
  return `${day}, ${time}`;
}

export async function playerInfo(uid) {
  const p = plain(await fsCall(`${DOCS}/players/${encodeURIComponent(uid)}`)) || {};
  const full = String(p.name || '').trim();
  return { name: full || 'Player', first: full.split(/\s+/)[0] || 'there', phone: p.phone || '' };
}

export function isAdminUser(user) {
  if (!user) return false;
  if (user.phone && (fbConfig.adminPhones || []).includes(user.phone)) return true;
  return Boolean(user.email && user.emailVerified && (fbConfig.adminEmails || []).includes(user.email));
}
