# Mordecai: project pointers

- **Words:** `GLOSSARY.md` (domain terms; the UI never says "team"). **Decisions:** `docs/adr/`. **Specs:** `docs/specs/`.
- **Review rules and design vocabulary:** `CODING_STANDARDS.md` (read its "Design vocabulary" before any plan, review or report). **Tests and how to run them:** `tests/README.md` (gate: `scripts/verify.sh`).
- Commit with `bash scripts/commit.sh -m …` (runs the gate; the git hook can't run here).
- Review a PR before merging: `node scripts/review-pr.mjs <n>` (Sonnet through the Claude Code CLI, no tools; `REVIEW_BACKEND=lmstudio` for local Qwen 4; main requires its `review/local` status).
- Environment gotchas: `tests/README.md` → Environment.
- Feature list, tabs and data files: `src/lib/features.ts`; release notes and version: `src/lib/versions.ts`.
- **Template scaffold rules** (LOCKED files, capability controls, parent-frame contract, theming): `docs/app-builder-template.md` → Scaffold rules. Read before touching `src/components` or `src/lib` infra, `index.html`, vite/tsconfig/eslint config, adding a device or document capability (camera, barcode, PDF, maps, 3D, pen, shortcuts) or anything that messages the parent frame.
