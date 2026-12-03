# Brickyard upgrade roadmap

The requested goal is **150 meaningful commits**. Current upgrade stack: **40 pushed commits**,
across three open PRs. These are not merged releases. No empty commits, artificial file-by-file
splits, generated churn or untested feature claims are counted as product progress.

## Delivered batches

### Batch 1 — 20 commits

Provider-reported usage/cost, provider/date filtering, CSV export, editable API connections,
key/endpoint safety, more settings, search, accessibility improvements, CI and setup documentation.

### Batch 2 — 20 commits

IPC and run-lifecycle validation, mutation serialization, model-cache recovery, safer previews,
backup/recovery, save/startup error UX, session integrity, drafts, rename/pin/archive,
Markdown export, command palette, project/model filters, daily activity, close-save path,
regression coverage and expanded desktop verification.

## Next priorities, in order

These are work themes, not promises that every theme will consume an exact number of commits.
Keep changes reviewable and pair each behavior change with evidence.

1. **Provider connection confidence**
   - Redacted fixtures from real supported CLI versions.
   - Official account-auth status commands where documented; never infer sign-in from installation.
   - Consent-based provider diagnostics that disclose any paid request before running it.
   - Better model-discovery error states, endpoint capability checks and tool-support guidance.
   - Native Anthropic/API protocol evaluation without routing native requests to an incompatible adapter.
2. **Durability and lifecycle**
   - Investigate renderer-triggered close and OS shutdown behavior.
   - Graceful active-run termination with final usage capture where possible.
   - Backup retention controls, encrypted export evaluation, validated import/migration.
   - Store-size profiling and incremental persistence for large histories.
   - Process-group cancellation on macOS/Linux and delegated-agent timeout/cleanup tests.
3. **Project workflows**
   - Project-specific instructions and trusted-folder UX.
   - Safer session restart/fork behavior with explicit context boundaries.
   - Better git rename/staged/unborn-repository handling and test fixtures.
   - Read-only diagnostics reports and opt-in sensitive-data redaction.
4. **Usage clarity**
   - Durable accounting independent of transcript retention, with explicit privacy controls.
   - Delegated-call attribution and support for reasoning/cache-write fields where reported.
   - User-defined local budget warnings, clearly not provider-side spending limits.
   - Wider date comparisons and accessible model/project breakdowns.
5. **Desktop polish and performance**
   - Long-conversation rendering benchmarks and bounded stream buffers.
   - Complete keyboard/screen-reader review, contrast checks and responsive panel layouts.
   - Reduced-motion/zoom/forced-colors test matrix.
   - Bundle splitting and error-boundary/recovery coverage.
6. **Distribution and release evidence**
   - Installer smoke tests, documented signing and release rollback.
   - Reproducible Windows builds and cross-platform validation before platform claims.
   - Dependency/security audit, update trust boundaries and controlled release automation.
   - Close critical known bugs before describing a release as stable.

## Release gates

- TypeScript, regression tests and error-level lint pass; address formatting debt separately.
- Built-app checks cover the changed user flows with a disposable profile.
- Real provider/OS behavior is labeled tested or untested accurately.
- Existing projects, conversations and credentials remain recoverable.
- No automatic provider charges, credential collection, destructive migrations or public
  production releases merely to increase the commit counter.
