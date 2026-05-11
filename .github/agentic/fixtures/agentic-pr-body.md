# Agentic PR

## Linked Issue

Closes #123

## Category

category:logic

## Severity

severity:medium

## Priority

priority:p2

## Approval Tier

approval:human

## Agent Summary

Changed the coupon expiration comparison to reject coupons exactly at the exclusive expiration timestamp and added boundary coverage.

## Checks Run

- `python3 -m pytest tests/checkout/test_discounts.py` - passed

## UI Evidence

Not applicable.

## Security Considerations

No auth, authorization, secrets, data migration, dependency, infrastructure, or public API impact identified.

## Rollback Notes

Revert the comparison and associated boundary test if the target repository intentionally treats expiration as inclusive.

## Remaining Risks

None identified.

## Enforcement Notice

Labels and this template are audit signals only. Merge enforcement must come from branch protection, rulesets, CODEOWNERS, required checks, and Actions permissions.
