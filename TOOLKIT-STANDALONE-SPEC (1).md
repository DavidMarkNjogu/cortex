# Toolkit — Standalone Migration Spec
**Scope:** move every capability currently in `code.gs` (6,551 lines, Google Apps Script bound to a Sheet) into a standalone service with its own backend, database, and UI. No commitment-tracking, no Lifecore logic — this document is scoped purely to "everything the Toolkit does today, minus the sheet cage."

---

## 1. Why migrate at all

The current implementation is constrained by four hard Apps Script ceilings, none of which are fixable in place:

- **6-minute execution wall** on every single invocation (`MAX_EXECUTION_MS` safeguards exist because of this, not despite it)
- **`PropertiesService` value cap** (~9KB per property) constrains how much key/config data can be stored
- **`SpreadsheetApp` binding** means the "backend" cannot exist independent of a specific spreadsheet file — no headless operation, no multi-surface access
- **No real UI framework** — the current Drawer.html is an HtmlService sidebar, which caps what's buildable regardless of how much CSS/JS effort goes in

None of these are UI complaints. They're architectural ceilings that get worse, not better, as the Toolkit grows. Migration removes all four permanently.

---

## 2. Target architecture

```
┌─────────────────────────────────────────────┐
│                   Frontend                    │
│   (your choice: React/Next.js, or minimal     │
│    server-rendered UI — see §7)               │
└───────────────────┬───────────────────────────┘
                     │ REST/GraphQL
┌───────────────────▼───────────────────────────┐
│                  Backend API                   │
│  ┌──────────┐ ┌───────────┐ ┌───────────────┐ │
│  │  Auth /   │ │  AI Router │ │  Action Engine │ │
│  │  Sessions │ │  (BOOK,    │ │  (TOOLS,       │ │
│  │           │ │  callAI)   │ │  RISKY gate)   │ │
│  └──────────┘ └───────────┘ └───────────────┘ │
│  ┌──────────┐ ┌───────────┐ ┌───────────────┐ │
│  │ Telegram  │ │  Gmail     │ │  Sheets API    │ │
│  │ Webhook   │ │  Client    │ │  Client        │ │
│  └──────────┘ └───────────┘ └───────────────┘ │
└───────────────────┬───────────────────────────┘
                     │
┌───────────────────▼───────────────────────────┐
│                   Database                     │
│  api_keys · workflows · feedback · contacts ·  │
│  action_log · undo_snapshots · flow_state       │
└─────────────────────────────────────────────────┘
```

No execution-time ceiling, no per-value storage cap, no binding to any single spreadsheet file. The Toolkit becomes a service that *can* touch spreadsheets (via API) rather than one that lives inside a spreadsheet.

---

## 3. Data model

Every sheet-as-storage pattern in `code.gs` becomes a real table. This is the single highest-leverage migration step — get this right first, everything else follows the same shape.

### `api_keys`
```
id            uuid primary key
nickname      text
provider      text            -- gemini, groq, openrouter, cerebras, etc.
key_value     text            -- encrypted at rest
model         text            -- currently-active model for this key
candidate_models  jsonb        -- fallback chain, same shape as candidateModels()
enabled       boolean default true
wins          integer default 0
fails         integer default 0
resting_until timestamptz     -- replaces CacheService 65s cooldown
created_at    timestamptz
```
Migration path: your existing vault backup/restore string (already a portable export format in the current build) gets parsed once by an import script and inserted here. **You never re-type a key.**

### `bad_models`
```
provider   text
model      text
key_id     uuid references api_keys
marked_at  timestamptz
```
Replaces the `badModels` PropertiesService list — same purpose (don't retry a model that's already 404'd for this key), now unbounded by the 9KB cap.

### `action_log`
```
id           uuid primary key
action_type  text            -- matches TOOLS registry names
risk_level   text            -- matches RISKY table: none/low/medium/high
payload      jsonb
status       text            -- proposed/confirmed/cancelled/executed/failed
created_at   timestamptz
executed_at  timestamptz
```
This is the direct successor to `proposeAction`/`confirmAction`/`cancelAction`. Every risky action gets a row here before it runs, same as today's confirm-gate pattern — just persisted properly instead of living in a transient `PropertiesService` key.

### `undo_snapshots`
```
id            uuid primary key
action_log_id uuid references action_log
before_state  jsonb
after_state   jsonb
created_at    timestamptz
```
Direct successor to `snapshot()`/`undoLast()`. Because this is no longer sheet-scoped, `before_state`/`after_state` need a shape per action type (e.g. a spreadsheet-write action snapshots cell ranges as JSON; a Gmail action snapshots the message's prior label state). Define one snapshot schema per action type in `TOOLS`, not a single universal shape.

### `workflows`
```
id            uuid primary key
name          text
steps         jsonb           -- same shape as current Workflows sheet rows
created_at    timestamptz
last_run_at   timestamptz
```
Direct successor to the `Workflows` sheet + `saveWorkflow`/`runWorkflow`.

### `feedback`
```
id          uuid primary key
prompt      text
response    text
rating      text            -- matches current recordFeedback() shape
created_at  timestamptz
```

### `contacts`
```
id          uuid primary key
name        text
email       text
notes       text
last_contact timestamptz
```
Direct successor to the Contacts sheet CRM.

### `flow_state`
```
chat_id       text primary key   -- Telegram chat ID
flow_name     text
step_index    integer
context       jsonb              -- accumulated answers so far in this flow
updated_at    timestamptz
```
Successor to the `FLOWS`/`continueFlow` in-memory-ish state machine. Making this a real table (rather than PropertiesService-backed) means flow state survives backend restarts, which the current implementation may not guarantee cleanly.

---

## 4. Component-by-component migration

### 4.1 AI Router (`BOOK`, `detectProvider`, `chatUrl`/`modelsUrl`, `callAI`, `tryOnce`)
This logic is already storage-agnostic in spirit — it manipulates a key object and a prompt string, doesn't touch `SpreadsheetApp` at all. **Port near-verbatim**, changing only:
- Key/model lookups go against `api_keys` table instead of `PropertiesService.getProperty(STORE)`
- Cooldown/rest logic (`isResting`, `restKey`) goes against `resting_until` column with a DB query instead of `CacheService.get/put`
- `scoreModel`/`pickBestModel`/`badModels` read/write the `bad_models` table instead of a JSON blob in properties

Preserve the exact fallback order and quota-vs-404 disambiguation logic (`diagnose`, `errorMessage`) — this is the self-healing behavior that took real iteration to get right (per your own build history: stale model names, Cerebras credit depletion, Gemini's indistinct quota errors). Don't "improve" it during migration; port it exactly, test it against the same failure modes, then improve separately if needed.

### 4.2 Action Engine (`TOOLS` registry, `RISKY`, `proposeAction`/`confirmAction`/`cancelAction`)
The `TOOLS` registry shape — `{ name, need: [...], what: "description", run: function(args) {...} }` — is a clean, portable pattern. Port the shape exactly; every individual tool's `run()` body gets rewritten against the new API clients (Sheets API instead of `SpreadsheetApp`, Gmail API instead of `GmailApp`) but the calling convention stays identical.

`RISKY` becomes a static config object (risk level per action_type name) — unchanged in shape, just referenced by the new `action_log` table instead of a sheet-bound confirm flow.

Sequence for any risky action, preserved exactly:
1. User/bot triggers action → `proposeAction()` writes a `pending` row to `action_log`, does *not* execute
2. UI or Telegram shows the pending action for confirmation
3. `confirmAction(id)` executes, snapshots before/after into `undo_snapshots`, marks the row `executed`
4. `cancelAction(id)` marks `cancelled`, nothing runs
5. `undoLast()` reads the most recent `undo_snapshots` row and reverses it

### 4.3 Telegram Bot (`doPost`, `FLOWS`, `handleTap`, `tgSend`, `pollTelegram`)
This is the **easiest migration** — Telegram's Bot API is entirely host-agnostic. The current `doPost(e)` Apps Script web-app endpoint just needs to become a real HTTP POST endpoint on the new backend (e.g. `/webhook/telegram`), registered with Telegram via `setWebhook`. Bot token and chat IDs carry over completely unchanged — Telegram has no idea what's behind the webhook URL and never needs to.

`FLOWS`/`detectIntent`/`continueFlow` state machine: port the intent-detection logic as-is, back it with the new `flow_state` table instead of whatever in-script state it currently holds between messages.

### 4.4 Gmail (`gmailUnread`, `triageInbox`, `draftReply`, `inboxToSheet`)
Currently uses Apps Script's built-in `GmailApp`/`MailApp` (implicit auth via the script's owner). Migration requires real OAuth2 (Google Cloud project, OAuth consent screen, refresh token storage) since there's no more implicit script-identity auth. This is the most setup-heavy single migration — budget real time for OAuth flow implementation and testing, not just code porting.

Once OAuth is live, `gmailUnread`/`triageInbox`/`draftReply` port as logic almost directly — same Gmail API surface, different SDK (`google-api-python-client` or `googleapis` npm package instead of `GmailApp`). `inboxToSheet` becomes `inboxToDB` unless you specifically want triage results to still land in a spreadsheet (that's a valid choice — see §4.5, Sheets becomes a *destination option*, not a requirement).

### 4.5 Sheets Access (`SH`, `RG`, `rangeAsTable`, `fillColumn`, `enrichBatch`, chart/pivot/summary builders)
Same OAuth setup as Gmail (can share the same Google Cloud project/credentials). Reimplement against the Sheets API v4. This is the capability that most changes in *character*, not function: previously the Toolkit was permanently bound to one sheet; after migration it can open/read/write *any* sheet the authenticated account has access to, on demand, as a tool call rather than as its home.

`fillColumn`'s batch-timeout-and-resume logic (the auto-resume pattern from your prior build session) becomes largely unnecessary once there's no 6-minute wall — a backend process can just run to completion. Keep a lighter-weight progress-checkpointing mechanism for very large batches (so a crash mid-batch doesn't lose all progress), but the elaborate trigger-based auto-resume scaffolding built for Apps Script's specific constraint can be simplified significantly.

### 4.6 Workflows/Templates (`FLOW_SHEET`, `saveWorkflow`, `runWorkflow`, `TEMPLATES`)
Direct port against the `workflows` table (§3). No behavior change needed.

### 4.7 Feedback/Claims Verification (`recordFeedback`, `checkClaims`, `askAndVerify`)
Direct port against the `feedback` table. `checkClaims`/`askAndVerify` logic is pure LLM-prompting logic, no host coupling — ports unchanged.

### 4.8 Slide/PDF/Chart/Video-plan generation
Already calls external Google APIs (Slides, not sheet-internal state) — minimal migration work, mostly just moving the API credentials from implicit script-auth to explicit OAuth alongside Gmail/Sheets.

---

## 5. Security considerations introduced by migration

Things the sandboxed Apps Script environment gave you for free that a standalone service must now handle explicitly:

- **Key encryption at rest.** `PropertiesService` isn't encrypted, but it's also not internet-reachable by default the way a real backend's database might be if misconfigured. Encrypt `api_keys.key_value` at the application layer (not just relying on DB-level encryption) since this is your most sensitive table.
- **Auth on the API itself.** Apps Script web apps have execute-as/access-controls built in. A standalone backend needs its own auth layer (even if it's just you — a single API key or session token gating all endpoints) before it's reachable from the internet at all.
- **OAuth token storage/refresh.** Gmail/Sheets OAuth refresh tokens are long-lived credentials — store them with the same care as `api_keys`, and build the refresh-token renewal flow before you need it, not after it silently expires.
- **The `run_custom_script`-equivalent risk.** If any action-engine tool still allows generating and executing arbitrary code (the old `new Function()` pattern), that risk doesn't go away just because it's off Apps Script — if anything it's higher-stakes on a real backend with real database access. Keep it behind the `action_log` confirm-gate at minimum; consider dropping it entirely unless you have a specific ongoing need for it.

---

## 6. Suggested build order

1. **Database + `api_keys` table.** Import your existing vault backup string. This alone (even with zero other functionality yet) proves the migration path works and removes the single most annoying "repeat myself" pain point immediately.
2. **AI Router.** Port `BOOK`/`callAI`/`tryOnce` against the new `api_keys` table. At this point you have a working, standalone, multi-provider AI backend — independently useful even before anything else migrates.
3. **Telegram webhook.** Easiest surface migration, immediate payoff — you get bot access back fast.
4. **Action Engine + `action_log`/`undo_snapshots`.** Needed before wiring any tool that mutates external state (Gmail, Sheets), so build the safety rails before the risky capabilities that need them.
5. **Gmail OAuth + client.** Budget the most setup time here.
6. **Sheets OAuth + client.** Can reuse Gmail's OAuth setup/credentials.
7. **Workflows, feedback, contacts, slide/PDF/chart generation.** Lowest-risk, mechanical ports — do these last since nothing else depends on them.

---

## 7. Frontend note

You said the current sidebar UI is "trash" — worth deciding up front whether the new frontend is a proper SPA (React/Next.js: more capable, more build time) or a minimal server-rendered dashboard (faster to ship, less flexible). Given this is a personal tool with one user, a minimal server-rendered UI (even something like a lightweight admin-panel framework) may get you to "actually usable" faster than a full SPA build — but that's a call based on how much you want to invest in UI polish versus how fast you want something you'll actually open daily. Either way, the backend/API design above doesn't change based on this choice — it's a pure frontend decision layered on top.
