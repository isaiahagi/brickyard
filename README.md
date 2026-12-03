# Brickyard

A control surface for building Roblox games with the AI coding agents you already use.
Free and open source. **Beta.**

Brickyard does not ship a model. It runs agent CLIs already installed on your PC,
or connects your API endpoint through OpenCode, and gives them one window with Roblox Studio wired in.
CLI credentials stay with the CLI. API keys you add in Brickyard are encrypted using the OS keyring;
they are not returned to the renderer or uploaded to a Brickyard service.

## What it does

- **Chat with any agent**: Claude, Codex, Gemini, OpenCode and Grok, with streaming replies, tool cards and diffs.
- **Model chooser**: lists the models each CLI reports for your account.
- **Roblox Studio built in**: attaches the Studio MCP server per run, or uses the one already in the CLI's config.
- **Agents can call agents**: Claude and Codex can ask any other ready agent for a second opinion or a side task.
- **Code panel**: file tree, viewer, and git changes with per-file diffs.
- **Settings**: accent color, surface, text size, glow, grain, reduced motion.
- **Provider connections**: OpenAI API and other OpenAI-compatible presets, editable endpoints,
  encrypted key rotation and explicit key removal. Subscriptions use the provider's CLI login.
- **Usage & cost**: provider and date filters, reported input/output/cache tokens, reported USD cost,
  coverage counts and filtered CSV export. Missing data is never treated as free usage.
- **More control**: new-thread access defaults, reply usage visibility, deletion confirmation,
  higher contrast and conversation search.
- **Workspace tools**: Ctrl+K quick switch, per-conversation drafts, rename/pin/archive/restore,
  and readable Markdown exports that omit hidden thinking and raw tool payloads.
- **Data protection**: validated conversation snapshots, last-known-good backups, damaged-file
  preservation, visible save failures, retry, and a guarded main-process close route.

## Connect a provider

### Claude, Codex, Gemini and other CLI accounts

Open **Settings → Agents**, expand your agent and follow its installation and sign-in instructions
in your terminal. Authentication uses the provider's own flow; Brickyard does not collect account passwords.
Return to Brickyard and press **Rescan**, then select a model in the composer.
**Installed** means the executable was found, not that its account is authenticated.

### API providers

Install OpenCode first. In **Settings → Agents → Add your own provider**, choose a preset
(including OpenAI API, OpenRouter, Groq or local LM Studio), enter your endpoint and API key,
then add the provider. Remote endpoints require HTTPS; HTTP is allowed only on localhost/loopback.
URLs must not contain embedded credentials, query parameters or fragments.

**Test connection** checks the model list using the key currently typed into the form. Some model
lists are public: a successful check does **not** verify chat authorization, quota or billing.
The test does not use an existing saved key. Supply model IDs manually if discovery is unavailable.
Choose a tool-capable model for file editing. Anthropic's native Messages API is not an
OpenAI-compatible endpoint; connect Claude through its CLI or a compatible gateway.

Use the pencil button to edit a saved connection. Leave its key blank to keep it, type a
replacement to rotate it, or explicitly select removal. Changing the endpoint requires
re-entering or removing its saved key so it cannot silently be forwarded to another server.
Keys require OS encryption; Linux's unencrypted `basic_text` fallback is refused.

API services may bill separately from chat subscriptions. Check the provider's pricing and
spending controls before using paid models. Brickyard does not supply credits.

## Usage accounting

Open **Usage & cost** in the sidebar. Filter by provider (including previously used/removed
providers), project, original reply model, Today, Last 7 days, Last 30 days or All time.
Export uses the same filters. A 14-day activity chart includes an expandable exact-values table.
Today follows your local timezone; 7/30 days are rolling windows.

- Counts come from CLI events, not text-length estimates. Claude, Codex and Gemini final usage
  and OpenCode per-step usage are supported when their event payloads supply them.
- Cache reads are a subset of input totals, not additional tokens. Unsupported fields show
  **Not reported**; partial reports sum only known counts. Coverage shows how many turns report data.
- Costs are the USD values the CLI reports, not estimated model prices or subscription invoices.
- This is local conversation analytics, not an independent billing ledger. Deleted conversations,
  activity on other devices/apps and some delegated calls are excluded. Old conversations
  without token metadata cannot be backfilled.

## Organize your workspace

- **Ctrl+K** opens Quick switch. Type an action or conversation title, use arrow keys and Enter,
  or click a result. Archived conversations can also be opened from this list.
- Hover/focus a conversation's **…** button to rename, pin, archive, restore, export or delete it.
  Archiving keeps messages and usage; deletion removes them. Stop a running turn before archiving
  or deleting it. Pinned conversations sort first within their project.
- Unsent messages are kept separately for each conversation and the new-thread composer.
  Drafts are local text in browser storage, **not encrypted secrets**. Do not put API keys in prompts.
  If browser storage is full/unavailable, drafts remain in memory for the current session only.
- **Export Markdown** includes visible text, errors and provider/model/cost labels. It intentionally
  excludes hidden thinking, raw tools and session IDs; it is not a full restorable backup.

## Saving and recovery

The sidebar reports saving/saved status. If a save fails, keep the window open and use
**Retry save**. A good existing snapshot is copied to `brickyard-store.json.bak` before replacement.
If the primary file is damaged but its backup validates, Brickyard loads the backup and shows a
notice. On the next save it preserves the damaged file as `brickyard-store.json.corrupt-<timestamp>`.
If neither file is readable, startup offers retry rather than writing an empty replacement.
Back up your data folder before manual repair.

Normal main-process window closure requests a final save and prompts if it cannot confirm one.
This cannot protect against crashes, forced process termination or every renderer-triggered
shutdown path. Stop active turns before closing if you need their final usage reports.

## Requirements

- Windows 10 or 11 (the only platform tested so far)
- At least one agent CLI installed and signed in: `claude`, `codex`, `gemini`, `opencode` or `grok`
- Roblox Studio, for the Studio tools

## Develop

```bash
npm install
npm run dev
```

## Verify changes

```bash
npm test
npx eslint . --quiet
npm run build
node scripts/smoke.mjs
```

The smoke script runs built Electron with a disposable profile under the temporary `opencode`
directory. It uses explicitly synthetic usage data, checks persistence, provider filtering,
the OpenAI preset, behavior settings and higher contrast, and captures a 960×640 screenshot.
It does not authenticate accounts, save real keys or send model requests.
Windows CI runs tests, error-level lint and the production build.
Formatting warnings remain in the existing repository; `--quiet` does not claim they are resolved.

See [verification notes](docs/upgrade-verification.md) for what has and has not been tested.
The current [product roadmap](docs/product-roadmap.md) tracks the 150-commit goal without treating
commit count as a substitute for tested features.

## Build the installer

```bash
npm run build:win
```

The installer lands in `dist/`. It is not code signed, so Windows SmartScreen will warn on first run.

## Access levels

| Level | What the agent may do |
|---|---|
| Plan only | Read and plan. Changes nothing. |
| Edit | Edit files and use Studio tools. Risky shell commands are denied. |
| Full access | No permission checks. Use it only on a project you have backed up. |

Agents run headless, so Brickyard cannot show an approval prompt yet. In Edit mode an action that
would need approval is refused, not asked about.

## Known limits

- Cursor, Muse Code and Pi are detected but have no chat adapter yet.
- Only Claude and Codex can call other agents. Any ready agent can be called.
- An agent called by another agent never gets Roblox Studio tools.
- No auto-update. Install a new version over the old one.
- Studio itself has no undo for agent edits. Save a copy of your place first.

## How it is built

- `src/main/adapters.ts`: one adapter per CLI (arguments in, streamed JSON out)
- `src/main/agents.ts`: runs a turn and forwards events to the window
- `src/main/agent-mcp.ts`: the stdio MCP server agents use to call each other
- `src/renderer`: React, Tailwind, Base UI, Motion

## Trademarks

Brickyard is not affiliated with, endorsed by or sponsored by Roblox Corporation, Anthropic, OpenAI,
Google, xAI or any other company named here. Product names and logos belong to their owners and are
shown only to identify which tool is which. Provider logos come from `@lobehub/icons-static-svg` (MIT)
and `simple-icons` (CC0).

## License

MIT
