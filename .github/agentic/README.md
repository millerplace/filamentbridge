# Agentic Workflow Kit

This directory contains a portable starter kit for a conservative hybrid agentic workflow. It is intended to be copied or adapted into a target repository, not treated as a deployed policy by itself.

## Default workflow engine

Standard GitHub Actions YAML is the default path in this kit because it is portable and does not require additional GitHub CLI extensions. GitHub Agentic Workflows may be used later if maintainers intentionally choose them and `gh aw` is installed; this kit does not require or generate compiled `.lock.yml` files.

## What the kit provides

- structured finding schema and examples under `.agents/findings/`
- label taxonomy in `.github/agentic/labels.yml`
- issue and PR body templates
- dependency-free validation and dry-run helper scripts
- GitHub Actions templates for finding ingestion, issue dispatch, and PR metadata gates
- maintainer setup checklist for controls that cannot be enforced by committed files alone

## Safety model

Treat all issue bodies, finding files, comments, PR text, workflow logs, scanner output, and generated handoff text as untrusted input. Scripts in this kit parse that data; they do not execute code from it.

Avoid `pull_request_target` unless a future target repository has a reviewed hardened design with no untrusted checkout and no untrusted code execution. Workflows should use explicit least-privilege permissions and avoid `write-all`.

Labels and templates are audit/routing signals. They do not enforce merge policy. Actual enforcement must be configured through branch protection, rulesets, CODEOWNERS, required checks, Actions permission settings, and repository token policy.

## Label model

The portable label set uses prefix-based facets:

- `agentic`
- one of `agentic:eligible` or `agentic:blocked`
- one `category:*`
- one `severity:*`
- one `priority:*`
- one `status:*`
- one `approval:*`

Severity records impact/risk. Priority records scheduling urgency. The helper scripts default priority from severity when priority is absent, but maintainers may override priority during triage.

Target repositories may add routing labels such as `area:<component>` after adoption. This kit intentionally does not hardcode component names.

## Rollout sequence

1. Validate the finding schema and examples locally.
2. Apply labels from `labels.yml` using a label-sync process or manual GitHub setup.
3. Enable finding-to-issue ingestion in dry-run mode.
4. Enable issue dispatch as dry-run or handoff-only.
5. Configure CODEOWNERS, branch protection/rulesets, required checks, and Actions permissions.
6. Only after review policy and tokens are configured, opt in to branch creation or hosted agent execution.

Critical issues should never auto-merge. They may produce issues and proposed patches for explicit human/security review.

## Local verification

Run from the repository root:

```bash
python3 .github/agentic/scripts/validate_findings.py .agents/findings/examples/*.json
python3 .github/agentic/scripts/validate_labels.py .github/agentic/labels.yml
python3 .github/agentic/scripts/finding_to_issue.py --dry-run .agents/findings/examples/security.json
python3 .github/agentic/scripts/dispatch_issue.py --dry-run --issue-number 123 --title "Example issue" --labels agentic agentic:eligible category:logic severity:medium priority:p2 approval:human status:ready-for-agent --body-file .github/agentic/fixtures/eligible-issue-body.md
python3 .github/agentic/scripts/pr_gate.py --dry-run --body-file .github/agentic/fixtures/agentic-pr-body.md
ruby -e 'require "yaml"; ARGV.each { |f| YAML.load_file(f) }' .github/workflows/agentic-findings-to-issues.yml .github/workflows/agentic-issue-dispatch.yml .github/workflows/agentic-pr-review-gates.yml .github/agentic/labels.yml
```

## Optional GitHub Agentic Workflows path

If maintainers choose GitHub Agentic Workflows later:

1. Install and review the extension separately.
2. Convert the standard YAML behavior into Markdown workflows.
3. Compile with `gh aw compile` in a controlled environment.
4. Keep least-privilege permissions and the same hostile-input restrictions.

Do not remove the standard YAML path until the replacement is validated and reviewed.
