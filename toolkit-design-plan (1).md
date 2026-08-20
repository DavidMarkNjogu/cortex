# Toolkit — Design Plan

**Design read:** a single-user admin/control surface for AI infrastructure — key vault, provider health, action approvals, Telegram/Gmail/Sheets connections. Not a product being sold, not a dashboard for monitoring someone else's system — this is Marcus's own control panel for infrastructure he built and maintains alone. The audience's mental model is closer to a server admin panel or a router's config page than a SaaS app: dense, functional, trustworthy under pressure (this is what you open when something's broken and 404ing). `DESIGN_VARIANCE: 3 · MOTION_INTENSITY: 2 · VISUAL_DENSITY: 6` — deliberately higher density and lower motion than Lifecore, because this tool's job is diagnostic, not a calm morning read.

**Anti-slop check:** the default AI answer for "AI tool admin panel" is a sidebar-nav SaaS shell with a purple accent, toggle switches with gradient fills, and a settings page that looks like every other settings page. The thing to walk past: treat this like the systems tool it actually is — closer to a well-designed CLI's visual cousin than a consumer app. Lean into monospace, tabular data, and status as the primary visual language, since the actual content (keys, models, win/fail counts, risk levels) *is* tabular and diagnostic by nature — don't dress it up as something friendlier than it is.

**Relationship to Lifecore's design:** shares the token system (same palette, same type families) so the two apps feel like siblings, not strangers — but Toolkit runs denser, cooler, and quieter on motion, because its job is different. Where Lifecore is "tell me the truth about my day, gently," Toolkit is "show me exactly what's wired to what, precisely."

---

## Token system (shared base, Toolkit-specific additions)

Inherits `paper`, `ink`, `ink-quiet`, `line`, `surface` from the Lifecore token system unchanged — same hex values, same dark-mode remap. Toolkit adds status colors the calmer Lifecore palette doesn't need:

| Token | Hex | Use |
|---|---|---|
| `ok` | `#4A6D5C` | Same as Lifecore's `steady` — key healthy, action succeeded, connection live |
| `warn` | `#B8863B` | Muted amber — key resting/cooling down, action pending confirmation |
| `fail` | `#B24C2F` | Same as Lifecore's `signal` — key dead, action failed, 404 |
| `dim` | `#8A8680` | Disabled/inactive key, archived workflow — sits between `ink-quiet` and `line` |

Reusing Lifecore's `signal`/`steady` hex values for `fail`/`ok` is deliberate — a shared semantic vocabulary across both apps (rust = attention needed, green = fine) means the accent colors carry meaning even for someone glancing between the two tools, without needing two color systems to learn.

**Type:** same two families as Lifecore (mono for structure/data, humanist sans for prose/labels) — but the ratio flips. Toolkit is 70% mono content (keys, models, timestamps, JSON payloads, action logs) to 30% sans (button labels, section headers, confirmation copy), where Lifecore was closer to the reverse. This is honest to the content, not a stylistic choice for its own sake — a key table's actual data (`sk-ant-...`, `gemini-2.0-flash`, `12 wins / 1 fail`) is inherently tabular/monospace information.

**Layout concept — three views, tab-switched, not sidebar-nav:**

```
┌───────────────────────────────────────────────────┐
│  TOOLKIT      [Keys] [Actions] [Connections] [Logs] │  ← flat tabs, not a sidebar
├───────────────────────────────────────────────────┤
│  KEYS                                    [+ add key]│
│  ● gemini-primary    gemini    2.0-flash   47W / 2F │
│  ● groq-backup       groq      llama-3.3   12W / 0F │
│  ○ cerebras-old       cerebras  —          resting  │
│  ✕ openrouter-test    openrouter llama-3   0W / 8F  │
└───────────────────────────────────────────────────┘
```

Flat top tabs, not a sidebar — a sidebar implies more sections than four flat tabs can't already hold, and would eat horizontal width this data-dense a view needs. Each key row is one line: status dot (●ok / ○resting / ✕dead / dim=disabled), nickname, provider, active model, win/fail count — all mono, all left-aligned in fixed-width-feeling columns (not a bordered table, just consistent column starts via `text-align` and monospace's natural character-width alignment).

**Signature element:** the status dot vocabulary (●○✕ + dimmed) used consistently across all four tabs — a key's health dot, an action's risk-level dot, a connection's live/dead dot, a log entry's success/fail dot all share the exact same four-symbol language. Learn it once on the Keys tab, it explains everything else in the app without a legend.

## Motion (minimal, functional only)

- Tab switch: no transition, instant — this is a tool used for fast diagnostic checks, a slide/fade between tabs adds latency to a "just tell me now" action.
- A key's status dot changing (e.g. going from resting ○ to healthy ●): a single 400ms color crossfade, not a bounce or pulse — state changed, acknowledge it plainly, move on.
- Action confirmation (approving a pending `action_log` row): the row's background briefly flashes `ok` at 8% opacity for 200ms then returns to normal — confirms the click registered without a modal or toast stealing focus.
- Nothing else animates. No loading spinners longer than 150ms (below that, don't show one at all — a spinner that flashes for 100ms reads as jank, not feedback).

## Copy voice

More technical and terser than Lifecore's — this audience (Marcus, debugging) wants precision over warmth. "47W / 2F" not "47 successes, 2 failures out of 49 attempts." Error messages state the actual diagnostic when known ("gemini-primary: 404, quota likely exhausted") rather than a generic "something went wrong" — per the memory notes on Gemini's indistinct quota-vs-missing-model 404s, when the system *can* disambiguate, the UI should say so plainly rather than hiding useful diagnostic text behind friendliness.

---

## Full type scale

| Role | Font | Size | Weight | Tracking | Case |
|---|---|---|---|---|---|
| App label + tabs | mono | 13px | 500 | 0.06em | UPPER |
| Tab (active) | mono | 13px | 600 | 0.06em | UPPER, `ink` |
| Tab (inactive) | mono | 13px | 500 | 0.06em | UPPER, `ink-quiet` |
| Key/action/log row — primary field (nickname, action_type) | mono | 14px | 500 | 0 | as-typed |
| Key/action/log row — secondary field (provider, payload summary) | mono | 13px | 400 | 0 | lowercase |
| Win/fail counts, timestamps | mono | 12px | 400 | 0.02em | lowercase |
| Section header ("KEYS", "PENDING ACTIONS") | mono | 12px | 600 | 0.08em | UPPER |
| Button label | sans | 13px | 500 | 0 | Sentence |
| Confirmation/error prose | sans | 13px | 400 | 0 | Sentence |
| Modal/expand title (add key, action detail) | sans | 15px | 600 | 0 | Sentence |

Row height fixed at `36px` across all four tabs — this density is intentional (`VISUAL_DENSITY: 6`), letting 15-20 rows sit in view without scrolling on a laptop screen, which matters when scanning for "which key is failing" fast.

## Spacing scale

Same base unit as Lifecore (4px), denser application: `4 · 8 · 12 · 16 · 24 · 32`. No `48/64` — this view never needs Lifecore's generous section gaps, rows sit close because comparing adjacent rows is the primary reading pattern (scanning a column of win/fail counts, not reading one item in isolation).

- Row internal padding: `8px` vertical, `12px` horizontal
- Between rows: `0` — rows are separated by a `1px` `line` hairline, not gap-spacing, reinforcing the tabular reading pattern
- Tab bar to content: `16px`
- Page margin: `24px` all sides, no max-width cap (unlike Lifecore's narrow `640px` column) — this is genuinely a wide-format tool, columns of data benefit from the extra horizontal room a laptop screen gives

## Every screen state, per tab

### Tab 1 — Keys
**Loading:** rows render as fixed-height blank lines immediately (same reserved-height principle as Lifecore), status dots fill in as `/ai/keys` resolves.
**Empty (no keys configured):** center-page, sans, 14px: `no keys yet — add one to get started` with `[+ add key]` directly below, `ok`-colored border, the one moment this view allows itself a slightly larger touch target since it's a first-run state, not a scanning state.
**Add key flow:** inline expand below the `+ add key` button (same inline-not-modal pattern as Lifecore's capture), two fields — nickname (sans input), key value (mono input, masked after first 6 chars: `sk-ant-••••••••`) — submit triggers the existing `identifyKey` auto-detection; on success the new row appears with a 400ms `ok`-flash; on failure (key can't be identified) the row appears in `fail` state with the specific rejection reason inline, not a toast.
**Import from backup:** a secondary `[import backup]` link next to `+ add key`, opens a single mono textarea for pasting the vault export string — success shows a one-line summary (`imported 6 keys, 1 already existed`), no per-key confirmation needed for a bulk action like this.
**Key detail (click a row):** inline-expands the row itself (not a navigation, not a modal) to show `candidate_models` fallback chain as a small ordered mono list, and a `[disable]`/`[delete]` pair — deleting requires typing the nickname to confirm (the one place in this whole app that demands typed confirmation, because deleting a key is the one Keys-tab action with no undo).

### Tab 2 — Actions
This is the `action_log`/`RISKY` confirm-gate UI — the direct descendant of the manual `run_custom_script` gate built earlier.
```
PENDING ·02
● run_custom_script   high    2m ago    [view] [approve] [deny]
● fill_column          low     8m ago    [view] [approve] [deny]

RECENT
● fill_column          low     1h ago    executed
✕ send_reply            medium  3h ago    failed — gmail auth expired
```
**Empty (nothing pending):** `nothing waiting on you` — sans, `ink-quiet`, italic, matching Lifecore's empty-state voice exactly (this is the one moment Toolkit borrows Lifecore's gentler register, because an empty approval queue is genuinely good news worth a calmer tone than the rest of this dense view).
**`[view]` on a pending action:** inline-expands to show the full `payload` as formatted mono JSON, read-only, scrollable if long (this is where `run_custom_script`'s actual generated code gets read before approval — full code, not a summary, per the original safety requirement that nothing execute unseen).
**Approve/deny:** same 200ms flash-then-settle motion as the token spec above; a denied action's row moves to Recent immediately with `✕` and `cancelled`, no undo needed since nothing ran.
**High-risk visual weight:** `risk_level: high` rows get a `2px` left rule in `warn`, not just the status dot — the one departure from the otherwise-flat row style, because a high-risk pending action deserves to be scannable at a glance even in a long list, and color-as-left-rule is a pattern already established in Lifecore, so it reads as consistent rather than novel.

### Tab 3 — Connections
Telegram, Gmail, Sheets — three fixed rows (not a dynamic list, these are the only three in v1 per the migration spec):
```
● Telegram    connected    bot: @lifecore_bot        [reconnect]
● Gmail       connected    expires in 43 days         [reconnect]
✕ Sheets       not connected                           [connect]
```
`[reconnect]`/`[connect]` triggers the relevant OAuth flow in a new tab/window (standard OAuth redirect pattern, not embedded in-app) — on return, the row updates via the same 400ms flash pattern used elsewhere. `expires in 43 days` for Gmail specifically surfaces the OAuth refresh-token expiry the migration spec flagged as a real risk (§5) — making it visible here, quietly, before it becomes a 3am debugging session.

### Tab 4 — Logs
Read-only feed, most recent first, no interaction beyond scrolling and an optional filter:
```
Logs                              [all ▾]  [search_______]
14:32  ok    gemini-primary   completion   340 tokens
14:31  ok    telegram         sent          chat 9182...
14:28  fail  cerebras-old     completion   402: no credit
```
Filter dropdown (`[all ▾]`) is a plain native `<select>`, not a custom styled dropdown — this is a low-stakes, infrequently-used control, native browser chrome is fine and saves build time better spent elsewhere. Search is client-side substring match against the visible log text, no backend query needed for v1 volume.

## Responsive behavior

Breakpoint at `900px`, higher than Lifecore's `640px` — this view's tabular data genuinely needs the width, and below `900px` the four tabs collapse from a horizontal bar into a horizontal scroll (not a hamburger menu — four items is few enough that a scrollable tab strip beats hiding them behind a menu tap). Below `900px`, row fields that don't fit (e.g. Actions tab's timestamp column) drop to a second line within the same row rather than truncating — precision over compactness, since this tool's whole value is not hiding diagnostic detail.

## Accessibility specifics

- Status dots (●○✕/dim) are always paired with a text state somewhere in the row (win/fail counts, "resting", "connected") — never the sole signal, same principle as Lifecore's color-coded rules.
- The key-value masking (`sk-ant-••••••••`) has a `[reveal]` toggle for the 6 seconds it might genuinely be needed (re-verifying a pasted key), auto-re-masks after 10s or on blur — balances the security instinct of masking with the practical need to occasionally actually read the value.
- Delete-key's typed-confirmation input has a clear inline label (`type "gemini-primary" to confirm`) rather than a placeholder-only hint — placeholders disappear on focus and shouldn't carry the only instruction.
- All four tabs are keyboard-reachable via standard tab order; the row-level inline-expands (key detail, action view) are triggered by both click and Enter-when-focused.
- Contrast: `warn` (`#B8863B`) on `paper` is the one token worth double-checking at implementation time — amber-on-cream families can undershoot AA at small text sizes; if it does, darken slightly rather than adding a background fill, to keep the flat/hairline aesthetic intact.
