# Contributing to Mordecai

Mordecai is a React 19 + TypeScript + Vite 7 app built on the Aether App Builder template. It runs on
Microsoft 365 connectors (OneDrive, Excel, Forms, SharePoint, Outlook, Office 365 Users). Copilot Studio is added only for an organization with its own Gestalt.

## How to contribute

Anyone can contribute; you don't need to ask for access first. Everyone taking part follows the
[Code of Conduct](CODE_OF_CONDUCT.md), and security problems are reported privately as
[SECURITY.md](SECURITY.md) describes.

1. For anything bigger than a small fix, open an issue first so we can agree on the approach.
2. Fork the repository, make a branch in your fork, and follow "Set up and check" below.
3. Open a pull request into `main` and fill in the template.

`main` is protected: a change merges only through a pull request, once CI ("Verify gate and build")
passes and the owner has reviewed it (`.github/CODEOWNERS`). On your first pull request, CI waits
for the owner to approve the run. People who contribute often can ask to become collaborators, so
they can push branches here instead of a fork.

Mordecai is licensed under the [Apache License 2.0](LICENSE). By opening a pull request you agree
that your contribution is licensed under it too.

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
| The feature tour and README pictures (retake with `node scripts/readme-shots.mjs`) | [docs/features.md](docs/features.md), [docs/images/](docs/images/) |
| Architecture maps and their README pictures (rebuild with `python3 docs/architecture/tools/render.py`) | [docs/architecture/](docs/architecture/) |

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

## Review

Every pull request gets an independent review from Sonnet, run by the owner through the
[Claude Code](https://code.claude.com) CLI (`claude -p`) on the owner's PC, on the owner's existing Claude Code
sign-in: no API key, no model to load. GitHub's runners can't reach it, and a self-hosted runner on a public
repository would run a fork's code on that PC, so the owner runs the review by hand. It only reads the pull
request as text, and the diff is treated as untrusted: the CLI runs with no tools (no shell, no file access, no web,
no MCP servers, no skills or agents), without the owner's settings, hooks, plugins, memory or CLAUDE.md files, in an
empty temporary folder, with its own system prompt, and with only the environment variables it needs to start and find
the sign-in (not the owner's other tokens; `ANTHROPIC_API_KEY` is left out so the sign-in is what is used). What the
CLI knows about the signed-in account (its email address and organization) is kept out of the public comment: the
script removes it from the model's text, and a review whose text spells the address in any form is an `error` and is
not posted. The pull request text and diff are sent to Anthropic's API, which is no more than a public repository
already shows.

```bash
node scripts/review-pr.mjs 123             # review pull request 123 and post the result
node scripts/review-pr.mjs 123 --dry-run   # print the comment and the status, post nothing
```

It checks the diff against [CODING_STANDARDS.md](CODING_STANDARDS.md) and against what the pull request text
and its linked issues ask for, then posts a `review/local` status on the pull request's last commit and one
comment (re-running edits that comment). The status means:

- `success`: no blocking findings. Nits can remain.
- `failure`: at least one blocking finding, each with a line quoted from the diff. Fix it and push, then re-run.
- `error`: the review didn't run. The message in the status and the comment says why: the Claude Code CLI isn't
  installed or isn't signed in (run `claude` once and use `/login`), Claude's usage limit was reached (try later) or
  its API is overloaded (try again shortly), the CLI didn't answer in time, its answer repeated private account
  details, its answer was unusable, gh failed, the pull request changed while it was read, an
  empty diff, or a pull request that only changes lockfiles, which the model doesn't read. This is never a pass: a human
  reviews it and says so on the pull request.

The model doesn't read lockfiles (`bun.lock`, `package-lock.json` and the like). A rule checks them instead: a line
added to one that points a package at a host other than the npm registry or GitHub is a blocking finding.

A new push changes the last commit, so the status has to be posted again. A review of a docs-only pull request
takes under a minute. Sonnet's context is 200k tokens, so the script plans requests of up to 120000 tokens of diff
(`REVIEW_CHUNK_TOKENS`) and most pull requests are one request; a bigger one is split by file. There is no
free-memory check for this backend.

### Switching to LM Studio

The first backend, Qwen 4 (`qwen/qwen4-35b-a3b`) served by [LM Studio](https://lmstudio.ai), is still there:

```bash
REVIEW_BACKEND=lmstudio node scripts/review-pr.mjs 123
```

It needs LM Studio's local server on `http://localhost:1234` with the model downloaded and about 24 GB of free memory
when the model isn't loaded yet (it is ~37 GB). A review of a 34 KB diff takes about half a minute once the model is
loaded, and loading it takes a few minutes. The model unloads after 10 idle minutes. The prompt has to fit the model's
context: the script plans with the context LM Studio reports for the loaded model (or `REVIEW_CONTEXT`, else 32768, what
LM Studio loads it with when nothing says otherwise), minus the answer (`REVIEW_MAX_TOKENS`, 8192) and the standards and
pull request text, and splits the diff into as many requests as that takes. If LM Studio reports a prompt that fills the
context, the review is an `error`.

Settings are environment variables, listed at the top of `scripts/review-pr.mjs` (`REVIEW_CLAUDE_MODEL`,
`REVIEW_EFFORT`, `REVIEW_CLAUDE_BIN` for Sonnet: the native `claude` program (`claude.exe` on Windows), not an npm
`.cmd` shim, which cannot be started; `REVIEW_PASS_ENV` names extra environment variables to hand the CLI, such as
`ANTHROPIC_API_KEY` to bill the API instead of the sign-in; `REVIEW_LLM_URL`, `REVIEW_MODEL`, `REVIEW_MIN_FREE_GB` for LM Studio).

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
