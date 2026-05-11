# Agentic Finding Template

Use this human-readable template when creating or reviewing a finding before converting it to JSON.

## Title

Concise actionable title.

## Category

One of: `security`, `logic`, `architecture`, `ui`, `test`, `maintenance`.

## Severity

One of: `low`, `medium`, `high`, `critical`.

## Priority

One of: `p0`, `p1`, `p2`, `p3`. Priority is scheduling urgency and may differ from severity. If omitted from JSON, issue generation defaults from severity.

## Confidence

One of: `low`, `medium`, `high`.

## Approval tier

One of: `ci-only`, `human`, `codeowner`, `security`.

## Automation eligibility

- Eligible: yes/no
- Reason:

Critical issues and unclear/security-sensitive work should not be eligible for autonomous dispatch.

## Affected files

- `path/to/file` lines/symbol if known

Use repository-relative paths only.

## Evidence

Ground the finding in observed code, tests, scans, CI, review, or UI behavior. Do not include secrets, private URLs, usernames, hostnames, local paths, or internal identifiers.

## Reproduction

1.
2.
3.

Expected:

Actual:

## Suggested fix

Describe the smallest correct fix and expected verification.

## Source

- Kind: agent/ci/scanner/review/human
- Name:
- Run URL, if safe to publish:

## Timestamps

- Created at: ISO-8601 UTC
- Updated at: ISO-8601 UTC

## Redaction notes

State whether sensitive details were removed.
