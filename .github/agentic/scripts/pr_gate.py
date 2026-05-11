#!/usr/bin/env python3
"""Validate agentic PR metadata without executing PR code."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

REQUIRED_SECTIONS = [
    "Linked Issue",
    "Category",
    "Severity",
    "Priority",
    "Approval Tier",
    "Agent Summary",
    "Checks Run",
    "UI Evidence",
    "Security Considerations",
    "Rollback Notes",
    "Remaining Risks",
]
SECTION_PATTERNS = {
    "Linked Issue": re.compile(r"(#\d+|https://github\.com/[^\s]+/issues/\d+)"),
    "Category": re.compile(r"category:(security|logic|architecture|ui|test|maintenance)"),
    "Severity": re.compile(r"severity:(low|medium|high|critical)"),
    "Priority": re.compile(r"priority:(p0|p1|p2|p3)"),
    "Approval Tier": re.compile(r"approval:(ci-only|human|codeowner|security)"),
}
PLACEHOLDER_RE = re.compile(r"(<[^>]+>|TODO|TBD|fill in|not run)", re.IGNORECASE)


def section_text(body: str, heading: str) -> str:
    pattern = re.compile(rf"^##\s+{re.escape(heading)}\s*$", re.MULTILINE)
    match = pattern.search(body)
    if not match:
        return ""
    start = match.end()
    next_heading = re.search(r"^##\s+", body[start:], re.MULTILINE)
    end = start + next_heading.start() if next_heading else len(body)
    return body[start:end].strip()


def validate_pr_body(body: str) -> dict[str, object]:
    errors: list[str] = []
    sections: dict[str, str] = {}
    for heading in REQUIRED_SECTIONS:
        text = section_text(body, heading)
        sections[heading] = text
        if not text:
            errors.append(f"missing or empty section: {heading}")
        elif PLACEHOLDER_RE.search(text):
            errors.append(f"placeholder text remains in section: {heading}")

    for heading, pattern in SECTION_PATTERNS.items():
        text = sections.get(heading, "")
        if text and not pattern.search(text):
            errors.append(f"section {heading} does not contain required metadata pattern")

    checks = sections.get("Checks Run", "")
    if checks and "passed" not in checks.lower() and "ok" not in checks.lower() and "success" not in checks.lower():
        errors.append("Checks Run must include an observed passing/success result")

    ui_evidence = sections.get("UI Evidence", "")
    normalized_ui_evidence = ui_evidence.strip().lower().rstrip(".")
    if ui_evidence and normalized_ui_evidence not in {"not applicable", "n/a"} and len(ui_evidence) < 20:
        errors.append("UI Evidence must be 'Not applicable' or include concrete evidence")

    security = sections.get("Security Considerations", "")
    if security and security.lower() in {"none", "n/a"}:
        errors.append("Security Considerations must be specific or 'None identified'")

    approval = sections.get("Approval Tier", "")
    severity = sections.get("Severity", "")
    if "severity:critical" in severity and "approval:security" not in approval:
        errors.append("critical severity requires approval:security")

    return {"valid": not errors, "errors": errors}


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Validate locally without mutating GitHub state")
    parser.add_argument("--body-file", required=True)
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    body = Path(args.body_file).read_text(encoding="utf-8")
    result = validate_pr_body(body)
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
