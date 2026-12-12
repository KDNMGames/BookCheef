# LitoSphera Control

Telegram control bot for the LitoSphera infrastructure registry and operational alerts.

## Supabase setup

Project: `wendffewxxmnaglfksfg`

Edge Function: `litosphera-control`

Add these Edge Function secrets in the Supabase Dashboard (never commit them):
- `LITOSPHERA_CONTROL_BOT_TOKEN` — token from BotFather for @LitoSpheraControlBot
- `LITOSPHERA_CONTROL_WEBHOOK_SECRET` — random Telegram webhook secret (1–256 chars, A-Z/a-z/0-9/_/-)

Webhook endpoint:
`https://wendffewxxmnaglfksfg.supabase.co/functions/v1/litosphera-control`

Register with Telegram Bot API `setWebhook`, passing the webhook secret as `secret_token` and allowing `message` and `callback_query` updates.

The initial owner Telegram ID is seeded as `1640407985`. Do not remove or demote this owner until another owner has been deliberately established.

## Current commands

- `/start`, `/help`, `/id`
- `/bots`, `/addbot @username | Name | Description`
- `/access @bot`, `/grant @bot ID permission [username]`, `/revoke @bot ID`
- `/admins`, `/addadmin ID [username]`, `/removeadmin ID`
- `/alerts`, `/alert Title | Description | URL`, `/resolve UUID`

Access permissions: owner, admin, operator, reviewer, viewer, notifications.

The registry is an internal LitoSphera permissions register. It does not change Telegram's native bot ownership, BotFather access, or Telegram bot tokens. Automated domain-expiry, token-validity, and service-health scans are a follow-up phase; the current alert commands create and manage manual alerts.
