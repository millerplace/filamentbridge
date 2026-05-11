# Agentic Issue

## Agentic Fingerprint

sha256:9db31080b1c7902e26918016f9bd7614a2d8ea804c09be83009be0f1247cc92e

## Category

category:logic

## Severity

severity:medium

## Priority

priority:p2

## Approval Tier

approval:human

## Automation Eligibility

agentic:eligible

Reason: Localized logic fix with clear reproduction and human review.

## Affected Files

- `src/checkout/discounts.py` lines 88-96 symbol `coupon_is_active`

## Evidence

- Boundary comparison accepts a coupon when current time equals the exclusive expiration timestamp.

## Reproduction

1. Create a coupon with `expires_at` equal to the current request timestamp.
2. Apply the coupon during checkout.

Expected: The coupon is rejected because expiration is exclusive.

Actual: The coupon is accepted when `now` equals `expires_at`.

## Suggested Fix

Change the comparison to a strict less-than check and add boundary tests for before, equal, and after expiration.

## Dispatch Notes

Use branch `agentic/issue-123-example-issue` for dry-run verification.
