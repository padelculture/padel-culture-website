# WhatsApp booking messages: setup

The site sends these automatically from the Padel Culture WhatsApp Business number:

| When | Who gets it | Template |
|---|---|---|
| A player books a spot | The player | `pc_booking_confirmed` |
| A player removes themselves (allowed until 5 hours before the game) | The player | `pc_booking_cancelled` |
| A player removes themselves | You (the alert number) | `pc_owner_cancel_alert` |
| An organiser removes a player in /admin/players | The player | `pc_booking_removed` |

Until the steps below are done the site works as before, but no messages go out.

## 1. Connect the number to the WhatsApp Cloud API (keep the Business app)

Use Meta's **Coexistence** onboarding ("Onboard WhatsApp Business app users"). The number stays on the WhatsApp Business app on your phone, and the API can send from it too. Messages the site sends show up in your app chats.

1. Update the WhatsApp Business app on the phone with 8368715913.
2. Go to developers.facebook.com, create an app (type **Business**), and add the **WhatsApp** product. Link it to the Padel Culture Meta Business account.
3. In WhatsApp → API setup, add a phone number. Pick the option to connect an existing **WhatsApp Business app** number, then confirm with the code shown in the app.
4. Note the **Phone number ID** shown on the API setup page.
5. Meta Business settings → System users → add a system user (Admin) → **Generate token** for this app with the `whatsapp_business_messaging` and `whatsapp_business_management` permissions. Choose "Never expires". Copy the token.
6. Add a payment method in WhatsApp Manager. Booking messages are "Utility" messages and are billed per message.
7. Open the WhatsApp Business app at least once every 13 days, or the connection lapses.

## 2. Create the four message templates

WhatsApp Manager → Message templates → Create. Category **Utility**, language **English** (`en`). Use these names exactly. Variables are `{{1}}`, `{{2}}` and so on, in this order.

**pc_booking_confirmed**
> Hi {{1}}, your spot is booked for {{2}} on {{3}} at {{4}}. Fee: ₹{{5}}, payable at the court. Can't make it? Remove yourself on padelculture.in at least 5 hours before the game.

Sample values: Aditya · Thursday Night Americano · Thu, 3 Dec, 9:30 pm · Skyball Club, Pitampura · 1,000

**pc_booking_cancelled**
> Hi {{1}}, you've been removed from {{2}} on {{3}} as requested. See you at the next game.

**pc_booking_removed**
> Hi {{1}}, your spot for {{2}} on {{3}} has been removed by the host. Reply here if you have any questions.

**pc_owner_cancel_alert**
> {{1}} ({{2}}) removed themselves from {{3}} on {{4}}. Spots left: {{5}}.

Sample values: Aditya Sharma · +919811111111 · Thursday Night Americano · Thu, 3 Dec, 9:30 pm · 2

Approval usually takes from a few minutes to a day.

## 3. Add the settings in Vercel

Vercel → padel-culture-website → Settings → Environment Variables (Production), add these two, then **Redeploy**:

- `WA_TOKEN`: the token from step 1.5
- `WA_PHONE_NUMBER_ID`: the ID from step 1.4
- `WA_ALERT_TO` (optional): cancellation alerts already go to 8800571228. Set this only to change that number. Use the country code and no `+`, e.g. `919876543210`, and comma-separate several numbers. It can't be 8368715913 itself.
- `FIREBASE_SERVICE_ACCOUNT`: should already be there from the payments setup.

## 4. Publish the new Firestore rules

Copy `firestore.rules` into Firebase console → Firestore → Rules → **Publish**. The new rules stop players from deleting their own booking directly. Removal then always goes through the website's 5-hour check. Publish only after `FIREBASE_SERVICE_ACCOUNT` is set in Vercel, or players won't be able to remove themselves at all.

## How it works (code)

- `api/_lib/wa.js`: sends template messages through the Cloud API
- `api/cancel.js`: self-removal with the 5-hour cutoff, then the player message and owner alert
- `api/booking-notify.js`: the booking confirmation (once per booking) and the "removed by host" message (organisers only)
- To change the cutoff, edit `CUTOFF_HOURS` in `api/cancel.js` and `CUTOFF_MS` in `src/pages/index.astro`.
