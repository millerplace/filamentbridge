# Issue Triage Lane

Use this workflow to review findings, generate issues, and decide whether an issue is ready for agent dispatch.

## Finding review

Accept a finding only when it has:

- title, category, severity, confidence, approval tier, and optional priority
- affected files with repository-relative paths
- evidence grounded in observed code, tests, scans, or UI behavior
- reproduction or verification steps
- suggested fix
- source agent/job and timestamps
- explicit automation eligibility and reason

When priority is absent, generated issue labels default from severity: critical -> `p0`, high -> `p1`, medium -> `p2`, low -> `p3`.

Reject or return for clarification when evidence is vague, affected files are missing, reproduction is absent, the category/severity is unsupported, or the finding contains possible secrets that need redaction.

## Issue creation

Generated issues must:

- include the stable fingerprint produced from category, normalized title, affected files, evidence, and reproduction summary
- include enough context for a fresh agent to reproduce and fix without reading workflow logs first
- start with `agentic`, one `agentic:*`, one `category:*`, one `severity:*`, one `priority:*`, one `approval:*`, and `status:needs-triage`
- distinguish severity from priority
- avoid secrets, private URLs, usernames, hostnames, local paths, and internal identifiers

Deduplicate against open agentic issues by fingerprint before creating another issue.

## Dispatch triage

An issue is eligible for dispatch only when all of these are true:

- labels include `agentic`, `agentic:eligible`, and `status:ready-for-agent`
- exactly one required label exists for category, severity, priority, approval, and status
- severity is not `severity:critical`
- the issue body includes fingerprint, affected files, evidence, reproduction, suggested fix, automation eligibility, and approval tier
- no blocking label or blocked status is present
- branch name can be derived as `agentic/issue-<number>-<short-slug>`

Reject dispatch when labels include `agentic:blocked`, `status:needs-triage`, `status:needs-info`, `status:blocked`, or `severity:critical`.

## Handoff

If hosted agent execution is not configured, emit local instructions that tell an operator exactly what to run in oh-my-pi/Codex and which branch name to use. Do not claim automation ran when only a handoff was produced.
