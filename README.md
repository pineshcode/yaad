# Yaad

Yaad ("remember" in Hindi and Gujarati) lets Claude place one-way reminder phone calls in **Hindi, Gujarati and English**: appointment reminders, fee or payment due dates, GST and ITR deadlines, or "call me at 6 PM" reminders for yourself. Every call opens by saying it is an automated reminder, speaks the message twice, and hangs up.

Version 0.1 is for calling yourself and test numbers. Calling customers in India needs a DLT-registered sender first (see "India rules" below).

## Tools

| Tool | What it does |
|---|---|
| `preview_message` | Shows the exact words a call would speak. Calls no one. |
| `call_now` | Rings a number now. |
| `schedule_call` | Rings a number later (times are IST unless a zone is given). |
| `list_calls` | Shows scheduled and past calls and whether they were answered. |
| `cancel_call` | Cancels a scheduled call. |

Safety built into the server:

- **Test mode by default.** `YAAD_PROVIDER=mock` places no real call.
- **Allowed numbers only.** With a real provider, only numbers in `YAAD_ALLOWED_NUMBERS` can be called; with none set, every call is refused.
- **Calling hours.** Monday to Saturday, 9 AM to 9 PM IST (`YAAD_CALL_WINDOW`, or `off`).
- **Service-only wording.** Offers, discounts and sales words (English, Hindi, Gujarati) are blocked.
- **One retry** 10 minutes after an unanswered call.

## Phone services

| `YAAD_PROVIDER` | Status |
|---|---|
| `mock` | Works. Fake calls for testing; a number ending in 0000 never answers. |
| `twilio` | Works. Uses Twilio's Indian voices (Google Wavenet `en-IN`, `hi-IN`, `gu-IN`). |
| `exotel` | Not built yet. Needs an Exotel account, a DLT-registered ExoPhone and a voice flow. |

## Settings

See `.env.example`. Twilio needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER`. Keep these private.

Twilio trial accounts accept only a few call settings. Yaad notices Twilio's "trial accounts have limited parameter access" refusal and retries with a smaller request (no timeout, then standard voice, then the trial number). If nothing else works it plays Twilio's own sample message, since a trial may not speak your text. Set `YAAD_TWILIO_TRIAL=true` to skip the first full request. A refused request places no call, so the phone rings at most once.

## Two ways to run it

**In Claude Code (local).** Install this folder as a plugin. The plugin starts `dist/stdio.js` and reads the settings above from your shell environment.

**As a connector for Claude on the web, desktop or phone (remote).** Host `dist/http.js` (Node 20+, no install step needed) and add `https://<your-host>/mcp/<YAAD_SECRET>` as a custom connector. `render.yaml` sets this up on Render's free plan. `GET /health` is public; `GET /tick/<YAAD_SECRET>` places any due calls (point a free cron service at it so a sleeping free server wakes up). Anyone with the full `/mcp/...` address can use the tools, so keep it private.

## Develop

```
npm install
npm test        # 24 tests, all against the mock provider
npm run build   # rebuilds dist/ (single-file bundles)
```

## India rules (summary, not legal advice)

Reminder calls to existing customers are "service" calls under TRAI's TCCCPR rules, but only from a business registered on DLT, using registered numbers and scripts, after notifying its operator about robocalls. Adding any offer makes a call promotional. Twilio's guidelines say calls to India must come from a non-Indian number, which is fine for calling yourself but is not a route for calling Indian customers at scale.

## Free hosting on Vercel (no card)

1. Sign in at vercel.com with GitHub (free Hobby plan) and import the `yaad` repo. Leave the build settings as they are; `vercel.json` sets them.
2. In the project's Settings > Environment Variables, add `YAAD_SECRET`: a random string of 24 or more letters and numbers that you make up. Redeploy.
3. Check `https://<your-project>.vercel.app/health`. It should show `"provider":"mock"` and `"secretSet":true`.
4. In Claude, add a custom connector with the address `https://<your-project>.vercel.app/mcp/<YAAD_SECRET>`.

Test mode (`mock`) places no real calls. For real calls, add `YAAD_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` and `YAAD_ALLOWED_NUMBERS`, then redeploy.

**Limit on Vercel:** Vercel keeps no files between requests, so calls scheduled for later can be lost, and nothing wakes the server at the due time. "Call now" works. Timed reminders on Vercel need a small database (for example a free Redis) and an outside timer that opens `/tick/<YAAD_SECRET>` every few minutes; that isn't built yet.

## Free hosting on Hugging Face Spaces (no card)

1. Create a new Space: SDK **Docker**, template **Blank**, visibility **Public**, free CPU.
2. In the Space's Files tab, add a file named `Dockerfile` with the contents of `deploy/huggingface/Dockerfile`.
3. In Settings > Variables and secrets, add a **secret** `YAAD_SECRET` (any random text, at least 24 characters).
4. The server answers at `https://<your-user>-<space-name>.hf.space`. The connector address is `.../mcp/<YAAD_SECRET>`.
5. For real calls, add secrets `YAAD_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `YAAD_ALLOWED_NUMBERS`, then restart the Space.

Free Spaces sleep after about 48 hours without visits, and the call list resets when the Space restarts.
