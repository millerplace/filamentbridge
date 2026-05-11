#!/usr/bin/env python3
"""Validate agentic finding JSON files without external dependencies."""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CATEGORIES = {"security", "logic", "architecture", "ui", "test", "maintenance"}
SEVERITIES = {"low", "medium", "high", "critical"}
PRIORITIES = {"p0", "p1", "p2", "p3"}
CONFIDENCES = {"low", "medium", "high"}
APPROVAL_TIERS = {"ci-only", "human", "codeowner", "security"}
EVIDENCE_TYPES = {"code", "test", "scan", "ui", "review", "ci"}
SOURCE_KINDS = {"agent", "ci", "scanner", "review", "human"}
REQUIRED_TOP_LEVEL = {
    "schema_version",
    "id",
    "title",
    "category",
    "severity",
    "confidence",
    "approval_tier",
    "automation",
    "affected_files",
    "evidence",
    "reproduction",
    "suggested_fix",
    "source",
    "timestamps",
}
OPTIONAL_TOP_LEVEL = {"priority", "redaction_notes"}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]*$")


class FindingValidationError(ValueError):
    """Raised when a finding fails validation."""


def _is_non_empty_string(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _require(condition: bool, message: str, errors: list[str]) -> None:
    if not condition:
        errors.append(message)


def _validate_timestamp(value: Any, field: str, errors: list[str]) -> None:
    if not _is_non_empty_string(value):
        errors.append(f"{field} must be a non-empty ISO-8601 UTC string")
        return
    text = value.strip()
    if not text.endswith("Z"):
        errors.append(f"{field} must use UTC Z suffix")
        return
    try:
        parsed = datetime.fromisoformat(text[:-1] + "+00:00")
    except ValueError:
        errors.append(f"{field} is not valid ISO-8601 date-time")
        return
    if parsed.tzinfo != timezone.utc:
        errors.append(f"{field} must be UTC")


def _validate_repo_relative_path(value: Any, field: str, errors: list[str]) -> None:
    if not _is_non_empty_string(value):
        errors.append(f"{field} must be a non-empty repository-relative path")
        return
    path = value.strip()
    if path.startswith(("/", "~")) or "\\" in path:
        errors.append(f"{field} must be a portable repository-relative path")
    if any(part == ".." for part in path.split("/")):
        errors.append(f"{field} must not contain '..' segments")


def validate_finding(data: Any) -> list[str]:
    """Return validation errors for one finding object."""
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["finding must be a JSON object"]

    missing = sorted(REQUIRED_TOP_LEVEL - data.keys())
    for key in missing:
        errors.append(f"missing required field: {key}")

    extra = sorted(set(data.keys()) - (REQUIRED_TOP_LEVEL | OPTIONAL_TOP_LEVEL))
    for key in extra:
        errors.append(f"unknown top-level field: {key}")

    _require(data.get("schema_version") == "1.0", "schema_version must be '1.0'", errors)
    _require(_is_non_empty_string(data.get("id")) and bool(ID_RE.match(data.get("id", ""))), "id must match ^[a-z0-9][a-z0-9._:-]*$", errors)
    _require(_is_non_empty_string(data.get("title")) and len(data.get("title", "").strip()) >= 8, "title must be at least 8 characters", errors)

    category = data.get("category")
    severity = data.get("severity")
    priority = data.get("priority")
    confidence = data.get("confidence")
    approval_tier = data.get("approval_tier")
    _require(category in CATEGORIES, f"category must be one of {sorted(CATEGORIES)}", errors)
    _require(severity in SEVERITIES, f"severity must be one of {sorted(SEVERITIES)}", errors)
    if priority is not None:
        _require(priority in PRIORITIES, f"priority must be one of {sorted(PRIORITIES)}", errors)
    _require(confidence in CONFIDENCES, f"confidence must be one of {sorted(CONFIDENCES)}", errors)
    _require(approval_tier in APPROVAL_TIERS, f"approval_tier must be one of {sorted(APPROVAL_TIERS)}", errors)

    automation = data.get("automation")
    if not isinstance(automation, dict):
        errors.append("automation must be an object")
    else:
        _require(isinstance(automation.get("eligible"), bool), "automation.eligible must be boolean", errors)
        _require(_is_non_empty_string(automation.get("reason")) and len(automation.get("reason", "").strip()) >= 8, "automation.reason must be at least 8 characters", errors)
        for key in sorted(set(automation.keys()) - {"eligible", "reason"}):
            errors.append(f"unknown automation field: {key}")

    affected_files = data.get("affected_files")
    if not isinstance(affected_files, list) or not affected_files:
        errors.append("affected_files must be a non-empty array")
    else:
        for index, item in enumerate(affected_files):
            prefix = f"affected_files[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{prefix} must be an object")
                continue
            _validate_repo_relative_path(item.get("path"), f"{prefix}.path", errors)
            for optional in ("lines", "symbol"):
                if optional in item and not isinstance(item[optional], str):
                    errors.append(f"{prefix}.{optional} must be a string")
            for key in sorted(set(item.keys()) - {"path", "lines", "symbol"}):
                errors.append(f"unknown {prefix} field: {key}")

    evidence = data.get("evidence")
    if not isinstance(evidence, list) or not evidence:
        errors.append("evidence must be a non-empty array")
    else:
        for index, item in enumerate(evidence):
            prefix = f"evidence[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{prefix} must be an object")
                continue
            _require(item.get("type") in EVIDENCE_TYPES, f"{prefix}.type must be one of {sorted(EVIDENCE_TYPES)}", errors)
            _require(_is_non_empty_string(item.get("summary")) and len(item.get("summary", "").strip()) >= 8, f"{prefix}.summary must be at least 8 characters", errors)
            for optional in ("location", "snippet"):
                if optional in item and not isinstance(item[optional], str):
                    errors.append(f"{prefix}.{optional} must be a string")
            for key in sorted(set(item.keys()) - {"type", "summary", "location", "snippet"}):
                errors.append(f"unknown {prefix} field: {key}")

    reproduction = data.get("reproduction")
    if not isinstance(reproduction, dict):
        errors.append("reproduction must be an object")
    else:
        steps = reproduction.get("steps")
        if not isinstance(steps, list) or not steps:
            errors.append("reproduction.steps must be a non-empty array")
        else:
            for index, step in enumerate(steps):
                _require(_is_non_empty_string(step) and len(step.strip()) >= 3, f"reproduction.steps[{index}] must be at least 3 characters", errors)
        _require(_is_non_empty_string(reproduction.get("expected")) and len(reproduction.get("expected", "").strip()) >= 3, "reproduction.expected must be at least 3 characters", errors)
        _require(_is_non_empty_string(reproduction.get("actual")) and len(reproduction.get("actual", "").strip()) >= 3, "reproduction.actual must be at least 3 characters", errors)
        for key in sorted(set(reproduction.keys()) - {"steps", "expected", "actual"}):
            errors.append(f"unknown reproduction field: {key}")

    _require(_is_non_empty_string(data.get("suggested_fix")) and len(data.get("suggested_fix", "").strip()) >= 8, "suggested_fix must be at least 8 characters", errors)

    source = data.get("source")
    if not isinstance(source, dict):
        errors.append("source must be an object")
    else:
        _require(source.get("kind") in SOURCE_KINDS, f"source.kind must be one of {sorted(SOURCE_KINDS)}", errors)
        _require(_is_non_empty_string(source.get("name")) and len(source.get("name", "").strip()) >= 2, "source.name must be at least 2 characters", errors)
        if "run_url" in source and source["run_url"] is not None and not isinstance(source["run_url"], str):
            errors.append("source.run_url must be string or null")
        for key in sorted(set(source.keys()) - {"kind", "name", "run_url"}):
            errors.append(f"unknown source field: {key}")

    timestamps = data.get("timestamps")
    if not isinstance(timestamps, dict):
        errors.append("timestamps must be an object")
    else:
        _validate_timestamp(timestamps.get("created_at"), "timestamps.created_at", errors)
        _validate_timestamp(timestamps.get("updated_at"), "timestamps.updated_at", errors)
        for key in sorted(set(timestamps.keys()) - {"created_at", "updated_at"}):
            errors.append(f"unknown timestamps field: {key}")

    if "redaction_notes" in data and not isinstance(data["redaction_notes"], str):
        errors.append("redaction_notes must be a string")

    if severity == "critical":
        if approval_tier != "security":
            errors.append("critical severity requires approval_tier 'security'")
        if isinstance(automation, dict) and automation.get("eligible") is True:
            errors.append("critical severity must not be automation eligible")

    return errors


def load_finding(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise FindingValidationError("finding must be a JSON object")
    return data


def main(argv: list[str]) -> int:
    if not argv:
        print("usage: validate_findings.py FINDING.json [FINDING.json ...]", file=sys.stderr)
        return 2

    failed = False
    for raw_path in argv:
        path = Path(raw_path)
        try:
            data = load_finding(path)
        except (OSError, json.JSONDecodeError, FindingValidationError) as exc:
            print(f"ERROR: {path}: {exc}", file=sys.stderr)
            failed = True
            continue

        errors = validate_finding(data)
        if errors:
            failed = True
            for error in errors:
                print(f"ERROR: {path}: {error}", file=sys.stderr)
        else:
            print(f"OK: {path}")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
