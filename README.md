# pr-reviewer

Two GitHub Actions that cut the time a human spends reviewing a PR. They don't add another reviewer that posts a score. They change what the human reads first: **one comment per PR, updated on every push**, that says how risky the PR is, whether each acceptance criterion has code _and a test that proves it_, which 2–5 hunks need reading, and what's already been checked.

| Action   | What it does                                                                                                                                 | LLM?                                         |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `crap`   | Scores every function the PR changed with CRAP and warns or fails above a threshold                                                          | No                                           |
| `review` | Reads the ACs from the PR's Trello card, has Claude verify each one against the code and tests, computes a risk tier, posts the review guide | Only for the AC, read/skim and design checks |

Deterministic checks (CRAP, risk tier) never depend on the model, so the same PR always gets the same gate result and risk routing.

## How it fits with Petunia

Petunia's GPT reviewer already checks ACs against the diff _before_ the PR opens. pr-reviewer runs _after_, in CI, independently of the author:

- it checks that a **test asserts** each AC, not just that code exists,
- it reads the **current** Trello card (the spec may have changed since the card started),
- it adds CRAP and a risk tier, and
- it works on human-written PRs too.

## CRAP

`CRAP = complexity² × (1 − coverage)³ + complexity`, per function.

- **Complexity**: McCabe cyclomatic complexity from the TypeScript compiler API (works on `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`). +1 for each `if`, `?:`, loop, `catch`, `case`, `&&`, `||`, `??`. Nested functions are scored on their own.
- **Coverage**: line coverage inside the function, from your lcov report.
- **Changed functions only**: functions with at least one line added or changed in the PR. A function in a file the coverage report doesn't include is scored as untested.
- Tests, mocks, fixtures, configs and `.d.ts` are skipped by default (`exclude` replaces the list).
- 30 is the usual threshold. A fully tested function only crosses it when its complexity is above 30. An untested one crosses it at complexity 6.

## Risk tier

| Tier      | When                                                                                                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🔴 High   | Touches high-risk paths (migrations, SQL, auth, payments, workflows, Dockerfile; set your own with `high-risk-paths`), a changed function fails CRAP, or more than 400 lines changed (lockfiles not counted) |
| 🟡 Medium | Dependency changes, lint/test/build config changes, or more than 150 lines changed                                                                                                                           |
| 🟢 Low    | Everything else                                                                                                                                                                                              |

Suggested routing: 🟢 one quick approval, 🟡 a normal review of the "Read these" hunks, 🔴 a full review.

## Set up a repo

1. **Allow access** (once, because this repo is private): in this repo, go to **Settings → Actions → General → Access** and choose _Accessible from repositories owned by the user_.
2. **Add secrets** to the target repo: `ANTHROPIC_API_KEY`, `TRELLO_API_KEY` and `TRELLO_TOKEN` (the same Trello credentials Petunia uses).
3. **Copy** [`examples/pr-review.yml`](examples/pr-review.yml) to `.github/workflows/pr-review.yml`. Change the install and coverage commands to the repo's own:
   - vitest: `npx vitest run --coverage --coverage.reporter=lcov` (needs `@vitest/coverage-v8`)
   - jest: `yarn test --coverage --coverageReporters=lcov`
4. **Optional**: add `docs/architecture.md` (or ADRs in `docs/adr/`) with the repo's design principles. The reviewer also reads `CLAUDE.md`.

### Finding the acceptance criteria

The `review` action takes the first `https://trello.com/c/...` link in the PR body (Petunia's PR body has one under "Trello Card"). It reads that card and uses list items under its `## Acceptance Criteria` heading, as in Petunia's `SPEC_TEMPLATE.md`. Without a card link or Trello credentials, it uses an `## Acceptance Criteria` section in the PR body.

### Inputs

`crap`: `base-sha` (required), `head-sha`, `lcov-path` (default `coverage/lcov.info`), `threshold` (30), `mode` (`warn` | `block`), `exclude`, `output-dir`.

`review`: `anthropic-api-key` (required), `trello-api-key`, `trello-token`, `github-token`, `model` (default `claude-opus-5-5`), `max-turns` (40), `claude-code-version`, `high-risk-paths`, `principles-files`, `output-dir`.

Run `crap` before `review` in the same job, and the guide includes the CRAP table and uses it for the risk tier.

## Rollout

1. Start with `mode: warn` and watch the CRAP table on a few weeks of PRs.
2. Ask reviewers to mark ⚠️/❌ rows as right or noise. Tune the prompt in `prompts/review.md` and the threshold until noise is rare.
3. Switch to `mode: block` and agree as a team on what humans no longer re-check (the "Already checked" list).

## Notes

- PRs from forks don't get secrets, so the review step is skipped for them. All of Petunia's PRs are same-repo branches.
- The review step has `continue-on-error`. If Claude fails or times out, the guide still posts the risk tier and the gate results, and says the review didn't run.
- The PR body, the card and the diff are passed to the model as material to review, and the prompt tells it to ignore instructions inside them. The agent can only read files, run `git diff/log/show`, and write its `review.json`.

## Development

```bash
npm ci
npm test
npm run typecheck
npm run format:check
```

Run the CRAP gate locally against another repo (after that repo's coverage run):

```bash
cd ../some-repo && BASE_SHA=origin/main ../pr-reviewer/node_modules/.bin/tsx ../pr-reviewer/src/cli/crap.ts
```
