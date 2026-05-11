# PR Review Lane

Use this workflow for self-review and metadata gates on agent-created pull requests.

## Required PR metadata

The PR body must include:

- linked issue number or URL
- category
- severity
- priority
- approval tier
- agent summary
- checks run
- UI/browser evidence or `Not applicable`
- security considerations
- rollback notes
- remaining risks

The PR must not present labels or checklist text as merge enforcement. Enforcement belongs to branch protection, rulesets, CODEOWNERS, required checks, and Actions permissions.

## Risk-tier review

- Low: CI plus normal repository review policy.
- Medium: at least one human approval.
- High: human approval plus CODEOWNER/security review where configured.
- Critical: explicit human/security approval only; no autonomous merge path.

## Self-review checklist

Before requesting review:

- Confirm the source issue is linked.
- Confirm the branch is not the default branch.
- Review the diff for unrelated changes, generated noise, local paths, credentials, private URLs, hostnames, usernames, and internal identifiers.
- Confirm tests/checks in the PR body match commands actually run.
- Confirm UI evidence exists when UI behavior changed and the target repo provides runnable UI tooling.
- Confirm security considerations are specific for auth, authorization, data handling, migrations, infrastructure, dependencies, or public API changes.
- Confirm rollback notes are realistic for the target repo.

## Gate behavior

A metadata gate may fail a PR for missing or inconsistent PR-body fields. It must not execute untrusted PR code under privileged credentials, and it must not bypass human review requirements.
