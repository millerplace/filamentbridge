# Maintainer Admin Setup Checklist

Committed files cannot fully enforce this workflow. A repository maintainer or admin must configure the following controls in the target repository.

## Labels

- Apply labels from `.github/agentic/labels.yml`.
- Keep exactly one active label from each triage facet on agentic issues: automation, category, severity, priority, status, and approval.
- Add target-specific routing labels such as `area:<component>` only after adoption.

## GitHub Actions permissions

- Set the default workflow token permission to read-only where practical.
- Grant write scopes only in jobs that need them.
- Do not enable `write-all`.
- Review whether Actions can create or approve pull requests before enabling branch or PR automation.
- Do not add `pull_request_target` unless the workflow is explicitly hardened and reviewed.

## Branch protection or rulesets

Configure the default branch so PRs cannot bypass the approval lane.

Recommended requirements:

- required status checks for tests/build/lint relevant to the target repo
- required PR review before merge
- CODEOWNER review for protected areas
- stale review dismissal when code changes
- restrictions on who can push directly to the default branch
- restrictions on force-pushes and deletions

## CODEOWNERS

- Add or update CODEOWNERS for security, auth, data handling, migrations, infrastructure, dependency manifests, public API, and other high-risk areas.
- Keep CODEOWNERS aligned with the approval mapping in this kit.

## Secrets and tokens

- Prefer GitHub App or fine-grained token permissions when automation needs write access.
- Store secrets only in GitHub secrets or environment secrets.
- Do not put tokens, private URLs, usernames, hostnames, local paths, or internal identifiers in issue bodies, PR bodies, committed files, or logs.
- Review log redaction before enabling scanner ingestion or hosted agent execution.

## Optional scanners and checks

Evaluate based on the target repository stack:

- CodeQL for code scanning
- Dependabot for dependency and security updates
- Semgrep for custom security and logic rules
- OSV-Scanner or Trivy for dependency/container vulnerability scanning
- Playwright or equivalent for UI/browser checks
- visual regression tooling for UI-heavy repositories
- reviewdog or equivalent for inline annotations

Do not add tools without a maintained owner and a clear signal-to-noise threshold.

## Rollout gates

1. Run local validation commands from `.github/agentic/README.md`.
2. Enable finding-to-issue ingestion in dry-run mode.
3. Confirm generated issues are redacted and deduplicated.
4. Enable dispatch in dry-run or handoff-only mode.
5. Confirm branch protection/rulesets/CODEOWNERS/required checks enforce the stated approval tier.
6. Opt in to branch creation only after write tokens and review policy are configured.
7. Opt in to hosted agent execution only after hostile-input controls are reviewed.

Critical issues must never auto-merge. They may only create issues and proposed patches for explicit human/security review.
