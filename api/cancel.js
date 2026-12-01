// A player removes themselves from a game. Allowed until 5 hours before the start.
// POST { gameId } with Authorization: Bearer <Firebase ID token>.
// Frees the spot, sends the player a WhatsApp confirmation and alerts the owner.
import { send, readBody, userFromRequest, gameInfo, DOCS, fsCall, plain } from './_lib/pay.js';
import { TEMPLATES, sendTemplate, alertOwner, whenText, playerInfo } from './_lib/wa.js';

export const CUTOFF_HOURS = 5;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return send(res, 503, { error: 'Not set up', notConfigured: true });
  try {
    const user = await userFromRequest(req);
    if (!user) return send(res, 401, { error: 'Please log in again.' });
    const { gameId } = await readBody(req);
    if (!gameId || typeof gameId !== 'string') return send(res, 400, { error: 'Which game?' });
    const game = await gameInfo(req, gameId);
    if (!game) return send(res, 404, { error: 'Game not found.' });
    if (Date.parse(game.start) - Date.now() < CUTOFF_HOURS * 3600e3) {
      return send(res, 409, { error: `Removal closes ${CUTOFF_HOURS} hours before the game. Message the host on WhatsApp.`, closed: true });
    }

    const bookingId = `${gameId}__${user.uid}`;
    let left = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { transaction } = await fsCall(`${DOCS}:beginTransaction`, {});
      const q = `?transaction=${encodeURIComponent(transaction)}`;
      const counter = plain(await fsCall(`${DOCS}/games/${encodeURIComponent(gameId)}${q}`));
      const booking = plain(await fsCall(`${DOCS}/bookings/${encodeURIComponent(bookingId)}${q}`));
      if (!booking) { await fsCall(`${DOCS}:rollback`, { transaction }); return send(res, 200, { ok: true }); }
      if (booking.paid || booking.advancePaid) {
        await fsCall(`${DOCS}:rollback`, { transaction });
        return send(res, 409, { error: 'You have paid for this spot, so message the host on WhatsApp to cancel.' });
      }
      const spots = Number(counter?.spots || game.spots || 1);
      const booked = Math.max(0, Number(counter?.booked || 1) - 1);
      const writes = [
        { delete: `${DOCS}/bookings/${bookingId}` },
        { update: { name: `${DOCS}/games/${gameId}`, fields: { spots: { integerValue: String(spots) }, booked: { integerValue: String(booked) } } } },
      ];
      try {
        await fsCall(`${DOCS}:commit`, { writes, transaction });
        left = Math.max(0, Number(game.spots || spots) - Number(game.reserved || 0) - booked);
        break;
      } catch (e) { if (attempt === 2) throw e; }
    }

    // WhatsApp messages: finish before replying (Vercel stops the function once it responds).
    const p = await playerInfo(user.uid).catch(() => ({ name: 'A player', first: 'there', phone: user.phone }));
    const when = whenText(game.start);
    await Promise.all([
      sendTemplate(p.phone || user.phone, TEMPLATES.cancelled, [p.first, game.title, when]),
      alertOwner([p.name, p.phone || user.phone || '-', game.title, when, String(left ?? '-')]),
    ]);
    send(res, 200, { ok: true });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Couldn\'t remove you. Try again.' });
  }
}
