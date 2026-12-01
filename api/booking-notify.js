// WhatsApp messages for bookings made on the site.
// POST { event: 'booked', gameId }             — the player who just booked (sent once per booking)
// POST { event: 'removed', gameId, uid }       — organisers only, after removing a player in /admin/players
// Authorization: Bearer <Firebase ID token>.
import { send, readBody, userFromRequest, gameInfo, DOCS, fsCall, plain } from './_lib/pay.js';
import { TEMPLATES, sendTemplate, waConfigured, whenText, playerInfo, isAdminUser } from './_lib/wa.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!waConfigured() || !process.env.FIREBASE_SERVICE_ACCOUNT) return send(res, 200, { ok: false, skipped: 'WhatsApp is not set up' });
  try {
    const user = await userFromRequest(req);
    if (!user) return send(res, 401, { error: 'Please log in again.' });
    const { event, gameId, uid } = await readBody(req);
    if (!gameId || typeof gameId !== 'string') return send(res, 400, { error: 'Which game?' });
    const game = await gameInfo(req, gameId);
    if (!game) return send(res, 404, { error: 'Game not found.' });
    const when = whenText(game.start);

    if (event === 'booked') {
      const bookingId = `${gameId}__${user.uid}`;
      const booking = plain(await fsCall(`${DOCS}/bookings/${encodeURIComponent(bookingId)}`));
      if (!booking) return send(res, 404, { error: 'No booking found.' });
      if (booking.waBookedAt) return send(res, 200, { ok: true, already: true });
      const p = await playerInfo(user.uid);
      const r = await sendTemplate(p.phone || user.phone, TEMPLATES.booked, [p.first, game.title, when, game.venue || 'the court', Number(game.price || 0).toLocaleString('en-IN')]);
      if (r.ok) {
        await fsCall(`${DOCS}:commit`, { writes: [{
          update: { name: `${DOCS}/bookings/${bookingId}`, fields: { waBookedAt: { timestampValue: new Date().toISOString() } } },
          updateMask: { fieldPaths: ['waBookedAt'] }, currentDocument: { exists: true },
        }] }).catch(() => {});
      }
      return send(res, 200, { ok: r.ok });
    }

    if (event === 'removed') {
      if (!isAdminUser(user)) return send(res, 403, { error: 'Organisers only.' });
      if (!uid || typeof uid !== 'string') return send(res, 400, { error: 'Which player?' });
      const p = await playerInfo(uid);
      const r = await sendTemplate(p.phone, TEMPLATES.removed, [p.first, game.title, when]);
      return send(res, 200, { ok: r.ok, error: r.error });
    }

    send(res, 400, { error: 'Unknown event' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Could not send the WhatsApp message.' });
  }
}
