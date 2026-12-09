## What and why

<!-- One or two sentences. Use the words in GLOSSARY.md and the design vocabulary in CODING_STANDARDS.md. -->

## How it was checked

- [ ] `bash scripts/verify.sh` passes (typecheck, lint, wording, test lint, logic suites); CI runs it too
- [ ] A rule you can state without a browser has a check in `tests/gen` ("What goes where" in `tests/README.md`)
- [ ] e2e: `npm run test:changed` passes, or the full e2e before a publish
- [ ] `src/lib/versions.ts` has a release note, if people will see the change
- [ ] `node scripts/review-pr.mjs <n>` posted `review/local`: success (or a human reviewed it and says so below)

## Privacy

- [ ] Fixtures, screenshots and this PR hold invented people only: no real report, name or why text
- [ ] Nothing new leaves the Manager's view beyond totals (ADR 0004), or a new ADR says why

## Decisions

<!-- Link a new or changed ADR in docs/adr/, or write "none". -->
