# WhatsApp booking messages: setup

**Currently live: the free route.** After booking or removing themselves, players get a "Send on WhatsApp" button that opens WhatsApp with a ready-written message to 8368715913. They tap Send and you see it in the WhatsApp Business app. In /admin/players, removing a player shows a "Tell <name> on WhatsApp" link with a ready-written message. No WhatsApp API or monthly fee is involved.

Everything below is the optional automatic route, which needs a paid WhatsApp API. The code is already in place and stays switched off until its key is added in Vercel.

The site sends these automatically from the Padel Culture WhatsApp Business number:

| When | Who gets it | Template |
|---|---|---|
| A player books a spot | The player | `pc_booking_confirmed` |
| A player removes themselves (allowed until 5 hours before the game) | The player | `pc_booking_cancelled` |
| A player removes themselves | You (the alert number) | `pc_owner_cancel_alert` |
| An organiser removes a player in /admin/players | The player | `pc_booking_removed` |

Until the steps below are done the site works as before, but no messages go out.

## 1. Connect 8368715913 through 360dialog (you keep the WhatsApp Business app)

Keeping the number on the Business app while the website also sends from it is called **Coexistence**. Meta offers it only through partner companies, so we use 360dialog (about €49 a month for one number, plus Meta's small per-message fee). Messages the site sends will show up in your app chats.

1. On the phone with 8368715913, update the **WhatsApp Business** app to the latest version. Keep the phone on and connected for the next steps.
2. Go to **360dialog.com** and sign up for the **WhatsApp API** plan (Regular is enough). Use hello@padelculture.in.
3. In the 360dialog hub, add a number and choose the option to connect an **existing WhatsApp Business app** number (Coexistence). Click through to **Meta signup**.
4. In the Meta window, log in with Facebook. Pick or create the **Padel Culture** business portfolio, then enter **8368715913**.
5. On your phone, the WhatsApp Business app shows a prompt or a code. Accept it or enter the code in the Meta window. You can choose to share your chat history.
6. Back in 360dialog, wait until the number shows as **active**. Syncing can take a few minutes.
7. In the 360dialog hub, open the number and click **Generate API key**. Copy it and keep it safe, because it's shown only once.
8. Add a payment method in 360dialog for the monthly plan and Meta's message fees.
9. From now on, open the WhatsApp Business app at least once every 13 days, or the connection lapses.

Note: when you connect, other linked devices (WhatsApp Web, laptop) get logged out. Just link them again.

## 2. Create the four message templates

In the 360dialog hub open your number → **Templates** → Create (or use Meta's WhatsApp Manager → Message templates). Category **Utility**, language **English** (`en`). Use these names exactly. Variables are `{{1}}`, `{{2}}` and so on, in this order.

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

## 3. Add the key in Vercel

1. Go to vercel.com and log in with the padelculture account.
2. Open the **padel-culture-website** project → **Settings** → **Environment Variables**.
3. Add **Key** `D360_API_KEY`, **Value** the 360dialog key from step 1.7, environment **Production**, then save.
4. Check that `FIREBASE_SERVICE_ACCOUNT` is already in the list (it was added for payments). If it's missing: Firebase console → Project settings → Service accounts → **Generate new private key**, then paste the whole file's contents as the value.
5. Go to **Deployments**, open the ⋯ menu on the top one, and click **Redeploy**.

Cancellation alerts go to 8800571228. To change that, add `WA_ALERT_TO` (e.g. `919876543210`; it can't be 8368715913 itself).

## 4. Publish the new Firestore rules

Copy `firestore.rules` into Firebase console → Firestore → Rules → **Publish**. The new rules stop players from deleting their own booking directly. Removal then always goes through the website's 5-hour check. Publish only after `FIREBASE_SERVICE_ACCOUNT` is set in Vercel (step 3.4), or players won't be able to remove themselves at all.

## How it works (code)

- `api/_lib/wa.js`: sends template messages through 360dialog (`D360_API_KEY`), or directly through Meta if `WA_TOKEN` + `WA_PHONE_NUMBER_ID` are set instead
- `api/cancel.js`: self-removal with the 5-hour cutoff, then the player message and owner alert
- `api/booking-notify.js`: the booking confirmation (once per booking) and the "removed by host" message (organisers only)
- To change the cutoff, edit `CUTOFF_HOURS` in `api/cancel.js` and `CUTOFF_MS` in `src/pages/index.astro`.

## 5. Test it

1. Log in on padelculture.in with a different mobile number (not 8368715913) and book the Thursday game. A confirmation should arrive on WhatsApp within a few seconds.
2. Tap **Remove me from this game** twice. That number gets a cancellation message, and 8800571228 gets the alert.
3. Book again, then remove that player in /admin/players. They get the "removed by the host" message.

If nothing arrives: check the templates are **Approved**, that the key is in Vercel and you redeployed, and look at Vercel → Logs for "WhatsApp send failed".
