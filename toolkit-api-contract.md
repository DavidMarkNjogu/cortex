# Toolkit API Contract

Every endpoint the standalone Toolkit exposes. This is the surface Lifecore (or anything else) is allowed to call — nothing outside this list, no direct DB access from another service.

## Auth
All endpoints require a bearer token (single-user v1: one static API key is enough — see spec §5).

---

## AI Inference

**`POST /ai/complete`**
```json
// request
{ "prompt": "string", "system": "string (optional)" }
// response
{ "text": "string", "provider_used": "string", "model_used": "string" }
```
Runs the full `callAI`/`tryOnce` fallback chain internally. Caller never sees provider/key details — if every key fails, returns `502` with a plain-language reason (mirrors current `diagnose`/`errorMessage` behavior).

**`GET /ai/keys`** — list configured keys (nickname, provider, model, enabled, win/fail counts — never returns `key_value`)

**`POST /ai/keys`** — add a key `{ nickname, provider, key_value }`, auto-identifies provider/model like the current `identifyKey`

**`POST /ai/keys/import`** — bulk import from a vault backup-string export `{ backup_string }`

**`PATCH /ai/keys/:id`** — enable/disable, edit nickname/model

**`DELETE /ai/keys/:id`**

---

## Action Engine

**`POST /actions/propose`**
```json
{ "action_type": "string", "payload": {} }
// response
{ "id": "uuid", "risk_level": "none|low|medium|high", "status": "proposed" }
```
Writes to `action_log`, does not execute. If `risk_level` is `none`, caller may treat it as auto-confirmed (see spec §4.2 for exact risk-level semantics).

**`POST /actions/:id/confirm`** — executes, snapshots before/after state, marks `executed`

**`POST /actions/:id/cancel`** — marks `cancelled`, nothing runs

**`POST /actions/undo-last`** — reverses the most recent `executed` action using its snapshot

---

## Telegram

**`POST /webhook/telegram`** — registered with Telegram's `setWebhook`; not called directly by Lifecore. Lifecore instead subscribes to relevant events via:

**`POST /telegram/send`**
```json
{ "chat_id": "string", "text": "string" }
```
Lets Lifecore push a briefing or notification through the existing bot without touching the Telegram API itself.

**`GET /telegram/messages?since=<timestamp>`** — polling endpoint for Lifecore's capture flow (see `lifecore-api-contract.md`) to pull new inbound messages tagged for capture, if webhook-push isn't wired up between services yet.

---

## Gmail

**`GET /gmail/unread`** — list unread messages (subject, sender, snippet, message_id)

**`POST /gmail/triage`** — runs the existing triage logic, returns categorized results without writing anywhere

**`POST /gmail/draft-reply`** `{ message_id, instructions }` — creates a draft, does not send

---

## Sheets

**`GET /sheets/:spreadsheet_id/:range`** — read a range as a 2D array

**`POST /sheets/:spreadsheet_id/:range`** — write values to a range

**`POST /sheets/:spreadsheet_id/fill-column`** — runs the AI-fill-column batch operation, returns immediately with a job id; poll `GET /sheets/jobs/:job_id` for status (no more Apps Script 6-min constraint, but still async since a fill could take a while)

---

## Workflows / Feedback / Contacts

**`GET|POST /workflows`**, **`POST /workflows/:id/run`**
**`POST /feedback`**
**`GET|POST /contacts`**

Standard CRUD, direct mirrors of the tables in `toolkit-schema.sql`. No special semantics beyond what the tables already express.
