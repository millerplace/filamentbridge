#!/usr/bin/env python3
"""Convert a validated agentic finding into deterministic issue metadata."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from validate_findings import load_finding, validate_finding  # noqa: E402

DEFAULT_PRIORITY_BY_SEVERITY = {
    "critical": "p0",
    "high": "p1",
    "medium": "p2",
    "low": "p3",
}


def slugify(value: str, max_length: int = 80) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    if not slug:
        return "finding"
    return slug[:max_length].strip("-") or "finding"


def fingerprint_for(data: dict[str, Any]) -> str:
    affected = sorted(item["path"].strip() for item in data.get("affected_files", []) if isinstance(item, dict) and isinstance(item.get("path"), str))
    evidence = [item.get("summary", "").strip() for item in data.get("evidence", []) if isinstance(item, dict)]
    reproduction = data.get("reproduction", {}) if isinstance(data.get("reproduction"), dict) else {}
    steps = reproduction.get("steps", []) if isinstance(reproduction.get("steps"), list) else []
    payload = {
        "category": data.get("category", ""),
        "title_slug": slugify(str(data.get("title", ""))),
        "affected_files": affected,
        "evidence": evidence,
        "reproduction_steps": [str(step).strip() for step in steps],
        "expected": str(reproduction.get("expected", "")).strip(),
        "actual": str(reproduction.get("actual", "")).strip(),
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def label_set_for(data: dict[str, Any]) -> list[str]:
    severity = data["severity"]
    priority = data.get("priority") or DEFAULT_PRIORITY_BY_SEVERITY[severity]
    automation_label = "agentic:eligible" if data["automation"]["eligible"] else "agentic:blocked"
    return [
        "agentic",
        automation_label,
        f"category:{data['category']}",
        f"severity:{severity}",
        f"priority:{priority}",
        f"approval:{data['approval_tier']}",
        "status:needs-triage",
    ]


def format_affected_file(item: dict[str, Any]) -> str:
    text = f"- `{item['path']}`"
    if item.get("lines"):
        text += f" lines {item['lines']}"
    if item.get("symbol"):
        text += f" symbol `{item['symbol']}`"
    return text


def issue_body_for(data: dict[str, Any], fingerprint: str, labels: list[str]) -> str:
    automation_label = "agentic:eligible" if data["automation"]["eligible"] else "agentic:blocked"
    affected = "\n".join(format_affected_file(item) for item in data["affected_files"])
    evidence = "\n".join(f"- {item['summary']}" + (f" ({item['location']})" if item.get("location") else "") for item in data["evidence"])
    steps = "\n".join(f"{index}. {step}" for index, step in enumerate(data["reproduction"]["steps"], start=1))
    redaction_notes = data.get("redaction_notes", "None provided.")
    label_text = ", ".join(labels)
    return f"""# Agentic Issue: {data['title']}

## Agentic Fingerprint

{fingerprint}

## Category

category:{data['category']}

## Severity

severity:{data['severity']}

## Priority

priority:{data.get('priority') or DEFAULT_PRIORITY_BY_SEVERITY[data['severity']]}

## Approval Tier

approval:{data['approval_tier']}

## Automation Eligibility

{automation_label}

Reason: {data['automation']['reason']}

## Affected Files

{affected}

## Evidence

{evidence}

## Reproduction

{steps}

Expected: {data['reproduction']['expected']}

Actual: {data['reproduction']['actual']}

## Suggested Fix

{data['suggested_fix']}

## Source

- Kind: {data['source']['kind']}
- Name: {data['source']['name']}

## Redaction Notes

{redaction_notes}

## Labels

{label_text}
"""


def issue_title_for(data: dict[str, Any]) -> str:
    return f"[agentic][{data['category']}] {data['title']}"


def build_issue_metadata(data: dict[str, Any]) -> dict[str, Any]:
    fingerprint = fingerprint_for(data)
    labels = label_set_for(data)
    return {
        "title": issue_title_for(data),
        "fingerprint": fingerprint,
        "labels": labels,
        "body": issue_body_for(data, fingerprint, labels),
    }


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("finding", help="Path to finding JSON")
    parser.add_argument("--dry-run", action="store_true", help="Emit issue metadata without creating an issue")
    parser.add_argument("--output-file", help="Optional path for JSON metadata output")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    data = load_finding(Path(args.finding))
    errors = validate_finding(data)
    if errors:
        for error in errors:
            print(f"ERROR: {error}", file=sys.stderr)
        return 1

    metadata = build_issue_metadata(data)
    output = json.dumps(metadata, indent=2, sort_keys=True)
    if args.output_file:
        Path(args.output_file).write_text(output + "\n", encoding="utf-8")
    print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
