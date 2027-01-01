# Finance SMS Sync (Android)

Companion Android app that listens for **telebirr**, **CBE**, and **Siinqee Bank** SMS alerts and sends them automatically to your portfolio's finance backend (`/api/finance/sms-sync`).

## Features
- **Live SMS listener** (`SmsReceiver`) for incoming `SMS_RECEIVED` broadcasts (handles multipart SMS PDUs).
- **Per-bank filter** toggles for `telebirr`, `CBE`, and `Siinqee` (ignores PIN errors, security warnings, feedback surveys, and ATM card reminders).
- **Offline retry queue** powered by `WorkManager` with exponential backoff whenever network is unavailable.
- **30-day Inbox backfill** button (`Scan last 30 days`) — safe to run repeatedly because the server deduplicates via `external_ref`.
- **Recent Activity log** showing `imported`, `duplicate`, `merged`, `queued`, `skipped`, and `error` statuses.

## Server setup
1. Apply `supabase/migrations/20270102_finance_device_tokens.sql` to your Supabase project.
2. Deploy the Next.js app. It needs `SUPABASE_SERVICE_ROLE_KEY`; there is no sync token to configure.
3. The server exposes:
   - `GET /api/finance/sms-sync` — connection test (requires `Authorization: Bearer <device key>`)
   - `POST /api/finance/sms-sync` — parses SMS with `parseFinanceSms` (EN + Afaan Oromo), merges Siinqee Plus companion alerts, links internal transfers, runs your auto-categorization rules, and saves deduplicated transactions.

## Build & Install
```bash
cd android-sms-sync
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
Or copy `app/build/outputs/apk/debug/app-debug.apk` onto your phone and install it directly.

## First-time phone setup
1. Open the app and sign in with your admin account. The phone receives its own sync key automatically.
2. Open **Settings** and allow SMS access.
3. Disable aggressive battery optimization for this app in Android settings so background sync fires reliably.

## Sync keys
- One key per phone, upload only. The server stores just its hash.
- Renewed every 7 days, also in the background. A key not renewed for 30 days expires.
- **Sign out** revokes it. For a lost phone, delete its row in `personal_finance_device_tokens`.
