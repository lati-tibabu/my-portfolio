# Finance SMS Sync (Android)

Companion Android app that listens for **telebirr**, **CBE**, and **Siinqee Bank** SMS alerts and sends them automatically to your portfolio's finance backend (`/api/finance/sms-sync`).

## Features
- **Live SMS listener** (`SmsReceiver`) for incoming `SMS_RECEIVED` broadcasts (handles multipart SMS PDUs).
- **Per-bank filter** toggles for `telebirr`, `CBE`, and `Siinqee` (ignores PIN errors, security warnings, feedback surveys, and ATM card reminders).
- **Offline retry queue** powered by `WorkManager` with exponential backoff whenever network is unavailable.
- **30-day Inbox backfill** button (`Scan last 30 days`) — safe to run repeatedly because the server deduplicates via `external_ref`.
- **Recent Activity log** showing `imported`, `duplicate`, `merged`, `queued`, `skipped`, and `error` statuses.

## Server setup
1. Add a strong random secret to `.env` on your server:
   ```env
   FINANCE_SMS_SYNC_TOKEN=your-random-secret-here
   ```
2. Restart / redeploy your Next.js app.
3. The server exposes:
   - `GET /api/finance/sms-sync` — connection test (requires `Authorization: Bearer <token>`)
   - `POST /api/finance/sms-sync` — parses SMS with `parseFinanceSms` (EN + Afaan Oromo), merges Siinqee Plus companion alerts, links internal transfers, runs your auto-categorization rules, and saves deduplicated transactions.

## Build & Install
```bash
cd android-sms-sync
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
Or copy `app/build/outputs/apk/debug/app-debug.apk` onto your phone and install it directly.

## First-time phone setup
1. Open **Finance SMS Sync** and tap **Grant SMS permissions** (`RECEIVE_SMS` + `READ_SMS`).
2. Enter your **Server URL** (e.g. `https://latitibabu.com`, or `http://192.168.0.129:3000` on local Wi-Fi) and your `FINANCE_SMS_SYNC_TOKEN`.
3. Tap **Save**, then **Test**.
4. Disable aggressive battery optimization for this app in Android settings so the SMS receiver fires reliably in the background.
