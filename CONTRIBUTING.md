# Contributing to Mordecai

Mordecai is a React 19 + TypeScript + Vite 7 app built on the Aether App Builder template. It runs on
Microsoft 365 connectors (OneDrive, Excel, Forms, SharePoint, Outlook, Office 365 Users, Copilot Studio).

## Getting access

The repository is private and belongs to a GitHub organization. Contributors are members of its
**Contributors** team, which can push branches and open pull requests.

1. Ask the repository owner for access, with your GitHub username and what you'd like to work on.
2. Accept the invitation GitHub emails you. It expires after 7 days; ask again if it lapses.
3. Clone the repository and follow "Set up and check" below.

You don't need Microsoft 365 access to contribute: the logic suites and the e2e run on mocked
connectors. Publishing the app stays with the owner.

## Set up and check

Needs [bun](https://bun.sh) and Node 24.

```bash
bun install --frozen-lockfile   # not npm ci: npm nests esbuild where tests/gen/run.sh can't find it
bash scripts/verify.sh          # the gate: typecheck, lint, wording, test lint, logic suites
bun run build                   # production build
```

`bun install` also turns on the pre-commit hook (`.githooks/pre-commit`), which runs the gate. Commit with
`bash scripts/commit.sh -m "…"` where git hooks can't run. The e2e suite needs the App Builder preview
running; see [tests/README.md](tests/README.md).

## Where things are

| What | Where |
|---|---|
| Domain words (the UI never says "team") | [GLOSSARY.md](GLOSSARY.md) |
| Review rules and design vocabulary | [CODING_STANDARDS.md](CODING_STANDARDS.md) |
| Decisions | [docs/adr/](docs/adr/) |
| Specs, Copilot briefs and JSON schemas | [docs/specs/](docs/specs/) |
| Tests, how to run them, environment notes | [tests/README.md](tests/README.md) |
| Features, tabs and data files | `src/lib/features.ts` |
| Release notes and version | `src/lib/versions.ts` |
| Rules for coding agents | [AGENTS.md](AGENTS.md) |
| Template stack, scripts and layout | [docs/app-builder-template.md](docs/app-builder-template.md) |

## Making a change

- Work on a branch and open a pull request into `main`. The pull request template lists the checks and
  privacy points.
- CI (`.github/workflows/ci.yml`) runs the gate and a production build on every pull request and push
  to `main`.
- A rule you can state without a browser gets a check in `tests/gen`; the e2e keeps journeys, wiring,
  layout and accessibility ("What goes where" in `tests/README.md`).
- People will see the change? Add a release note in `src/lib/versions.ts`. A new feature or data file
  goes in `src/lib/features.ts`, which also feeds Gestalt's rulebook.
- A decision that changes what leaves the Manager's view, or how long why text is kept, needs an ADR in
  `docs/adr/`.
- Fixtures are invented people only. Never commit a real person's report.

## Agent skills

`.claude/skills/` holds Matt Pocock's engineering skills from
[mattpocock/skills](https://github.com/mattpocock/skills), installed with the
[skills CLI](https://www.npmjs.com/package/skills) and pinned to a commit in `skills-lock.json`. They
follow the same layout this repo uses: `GLOSSARY.md` and `docs/adr/` at the root.

```bash
npx skills check                        # are newer versions available?
npx skills update                       # update them, then review the diff before committing
npx skills experimental_install         # restore them from skills-lock.json
```

They run with full agent permissions, so review any update before committing it.
