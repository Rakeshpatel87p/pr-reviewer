# pr-reviewer

A GitHub Action that lays a pull request out for the human reviewer. It doesn't grade the PR or add another reviewer's opinion. It posts **one comment per PR, updated on every push**, that answers the questions a reviewer asks first:

- **What does this PR do?** A 2–3 sentence summary.
- **Where does each acceptance criterion live?** For each AC on the PR's Trello card, links to the code that implements it and the tests that exercise it.
- **What should I read closely, and what can I skim?** The 2–5 hunks that matter, with one line on why, and the boilerplate you can skip.
- **What behaves differently?** Concrete before → after examples.
- **How much attention does it need?** A risk tier computed from the diff, not by the model.
- **What do I need to decide?** Open questions only a human can answer.

## How it fits with Petunia

Code-quality checks live in Petunia's GPT reviewer, which runs before the PR opens: whether each AC has a test that asserts it, CRAP scores for changed functions, design principles and scope. pr-reviewer is only for the human who reviews the PR afterwards. It shows the change; it doesn't judge it.

It works on PRs written by people too, as long as the PR body links a Trello card or has an `## Acceptance Criteria` section.

## The comment

| Section                               | What it shows                                                             |
| ------------------------------------- | ------------------------------------------------------------------------- |
| Risk                                  | The tier, what to do with it, and why it was chosen                       |
| Summary                               | What the PR does and the one thing to know                                |
| Where each acceptance criterion lives | Each AC with links to its code and tests (no ✅/❌: a map, not a verdict) |
| Read these                            | 2–5 hunks with line ranges and why each matters                           |
| Behavior change                       | Before → after examples                                                   |
| Open questions for you                | Decisions the PR made that a human should confirm                         |
| Skim these (collapsed)                | Generated, mechanical or boilerplate files                                |

If the model step fails or times out, the comment still shows the risk tier and says the guide didn't run.

## Risk tier

Computed from the diff alone, so the same PR always gets the same tier.

| Tier      | When                                                                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🔴 High   | Touches high-risk paths (migrations, SQL, auth, payments, workflows, Dockerfile; set your own with `high-risk-paths`), or more than 400 lines changed (lockfiles not counted) |
| 🟡 Medium | Dependency changes, lint/test/build config changes, or more than 150 lines changed                                                                                            |
| 🟢 Low    | Everything else                                                                                                                                                               |

Suggested routing: 🟢 one quick approval, 🟡 a normal review of the "Read these" hunks, 🔴 a full review.

## Set up a repo

1. **Allow access** (once, because this repo is private): in this repo, go to **Settings → Actions → General → Access** and choose _Accessible from repositories owned by the user_.
2. **Add secrets** to the target repo: `ANTHROPIC_API_KEY`, `TRELLO_API_KEY` and `TRELLO_TOKEN` (the same Trello credentials Petunia uses).
3. **Copy** [`examples/pr-review.yml`](examples/pr-review.yml) to `.github/workflows/pr-review.yml`. It only needs a checkout with full history; it doesn't install the repo or run its tests.

### Finding the acceptance criteria

The action takes the first `https://trello.com/c/...` link in the PR body (Petunia's PR body has one under "Trello Card"). It reads that card and uses list items under its `## Acceptance Criteria` heading, as in Petunia's `SPEC_TEMPLATE.md`. Without a card link or Trello credentials, it uses an `## Acceptance Criteria` section in the PR body.

### Inputs

`anthropic-api-key` (required), `trello-api-key`, `trello-token`, `github-token`, `model` (default `claude-opus-5-5`), `max-turns` (40), `claude-code-version`, `high-risk-paths`, `output-dir`.

## Notes

- PRs from forks don't get secrets, so the guide is skipped for them. All of Petunia's PRs are same-repo branches.
- The PR body, the card and the diff are passed to the model as material to describe, and the prompt tells it to ignore instructions inside them. The agent can only read files, run `git diff/log/show`, and write its `review.json`.
- Tune what the guide says in [`prompts/review.md`](prompts/review.md).

## Development

```bash
npm ci
npm test
npm run typecheck
npm run format:check
```
