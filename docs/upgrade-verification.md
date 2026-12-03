# Provider and usage upgrade verification

## Local evidence — December 3, 2026

- Nine Node tests passed: settings validation, endpoint security, CSV quoting/formula
  neutralization, unknown/invalid counts, Anthropic/OpenAI cache math, original-provider attribution,
  date filtering, coverage, and Codex/OpenCode usage parsing with duplicate-step handling.
- `npm run build` passed, including main/preload/renderer TypeScript checks.
- `npx eslint . --quiet` passed. Full lint still reports formatting warnings; these are not fixed.
  The JavaScript override only removes the impossible TypeScript return-annotation requirement;
  TypeScript rules remain enabled for TypeScript files.
- Built Electron smoke passed with a disposable profile and synthetic fixture:
  persisted 42 input + 13 output tokens and $0.25, provider filter/empty state,
  OpenAI API preset, behavior preferences, higher contrast, and a 960×640 viewport.
  No renderer runtime exceptions were observed during this run.
- The resulting usage-dashboard screenshot was visually inspected: filters, cards and provider
  table fit the compact viewport; the content area scrolls for remaining coverage details.

## Not verified

- Real provider authentication, OAuth redirects, paid requests, account quotas or billing totals.
- OS-encrypted key save/rotation/removal against a real credential and recovery after disk failure.
- Live Claude/Gemini/OpenCode version compatibility beyond synthetic event fixtures.
- Real CSV downloads opened in spreadsheet applications.
- macOS/Linux runtime behavior, screen readers, gamepads or multiplayer/Roblox Studio.
- Installer signing, release packaging, auto-update or production readiness.

## Known limits and follow-ups

- CLI sign-in remains in the provider's terminal flow, not an embedded OAuth implementation.
- Custom endpoints must speak OpenAI-compatible APIs and require an installed OpenCode engine.
- A reachable model list does not prove a key works for chat. Tests deliberately do not generate
  paid completions or claim authentication merely because a model list was returned.
- Usage is derived from retained conversations. Deletion removes those usage records, and
  unreported costs/tokens, nested agent calls and other devices are not reconstructed.
- CLI stream schemas can change. Capture redacted real payload fixtures when testing each provider.
- Endpoints that only support insecure remote HTTP now require HTTPS or a local proxy.
- Provider definitions and keys are separate atomic files, not one transactional database;
  key rollback is attempted if writing the provider definition fails.
- No relationship, certification or endorsement from any named provider is implied.

## Workspace notes

The original four modified source files were left untouched in the original worktree.
Implementation was isolated in `.worktrees/upgrade`. The required external Roblox vault could
not be read or updated because filesystem access was denied; no Studio MCP tool was available.
No Roblox gameplay or player-data code was changed.
