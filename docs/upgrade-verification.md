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

## Reliability/workspace follow-up — December 3, 2026

Twenty additional focused commits bring the upgrade stack to **40 commits**, not 150.
Implementation is in PR #3, stacked on the earlier documentation PR.

### Verified locally

- 29 automated tests pass across usage, main-process reliability and renderer state.
  New cases cover IPC payloads, pending-run reservation/cancellation, unexpected discovery failure,
  ordered async writes, discovery coalescing/invalidation, approved canonical roots, escaping
  Windows junctions, bounded previews, NUL-delimited git names, backup recovery/corrupt-byte
  preservation, startup retry/subscription counts, save retry, failed-run cleanup,
  active-session configuration, independent drafts/stale cleanup, archive preservation,
  transcript privacy, project/model attribution, daily zero-versus-unknown data and close acknowledgement.
- Production build/TypeScript checks and error-level repository lint pass.
- Three consecutive final built-Electron smoke runs passed with separate disposable profiles:
  pin, rename, archive/restore, keyboard command-palette selection, unsent draft recovery after
  switching, persisted usage/filtering/daily chart, provider preset, behavior/contrast settings,
  960×640 viewport, and main-process close with final persisted title verification.
- The latest synthetic usage screenshot was visually inspected. Provider/project/model/date
  filters fit the compact viewport, cards are legible, and the chart/table area scrolls.
- No paid requests, account authentication or live key storage were performed.

### Bugs found during verification / remaining risks

- Initial smoke selectors included SVG title text in button text. Explicit accessible labels
  and a renderer-state assertion made the intended conversation actions unambiguous.
- **Known shutdown bypass:** raw JavaScript `window.close()` did not consistently take the
  BrowserWindow close/save path in this Windows Electron environment. The final smoke uses
  the explicit main-process `closeWindow` route and passed repeatedly. This does not prove
  arbitrary renderer close, OS shutdown, force-kill or crash safety. Do not claim universal
  shutdown protection; further Electron close-path investigation remains.
- Closing an active CLI can omit its final provider usage report. Stop it before closing when
  final accounting matters. Linux process-tree cleanup and real multi-agent lifecycle remain untested.
- Canonical-root checks block tested junction escapes, but do not claim race-free OS sandboxing
  against another local process changing filesystem links between validation and opening.
- Backups contain conversation content and tool results. They are not encrypted vaults and
  may retain deleted messages. Use normal OS disk/account protection and manage backup retention.
- Startup validation deliberately refuses malformed snapshots; it is not a migration/repair tool.
- Provider account flows, real credential encryption, full screen-reader coverage, physical native
  window-control interactions and cross-platform installers still need dedicated verification.

## Beta 5 release preparation

- Found two failing filesystem tests in the merged Windows CI run. Roots used synchronous
  canonicalization while targets used asynchronous native canonicalization. Both now use
  awaited `fs/promises.realpath`, including callers and test setup, to avoid Windows alias mismatch.
- Pinned Electron to the lockfile's 44.11.1 and performed an isolated `npm ci` in the release worktree.
- Re-ran 29 tests, error-level lint and the production build successfully.
- Built `dist/Brickyard-Setup.exe` with NSIS; Authenticode status is `NotSigned`.
- Ran the complete desktop smoke against the actual packaged `dist/win-unpacked/Brickyard.exe`
  via `BRICKYARD_SMOKE_EXECUTABLE`. It passed with a disposable profile, including saved title
  verification after guarded close. No installer was executed against the user's actual profile.
- Production-only dependency audit: zero findings. Full development dependency audit:
  17 findings (12 moderate, 4 high, 1 critical); not remediated or represented as safe here.
- Version/package lock metadata and canonical GitHub update links were corrected for beta 5.
