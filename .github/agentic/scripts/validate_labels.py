#!/usr/bin/env python3
"""Validate the portable label taxonomy without external YAML dependencies."""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

REQUIRED_BY_FACET = {
    "base": {"agentic"},
    "automation": {"agentic:eligible", "agentic:blocked"},
    "category": {
        "category:security",
        "category:logic",
        "category:architecture",
        "category:ui",
        "category:test",
        "category:maintenance",
    },
    "severity": {"severity:low", "severity:medium", "severity:high", "severity:critical"},
    "priority": {"priority:p0", "priority:p1", "priority:p2", "priority:p3"},
    "status": {
        "status:needs-triage",
        "status:needs-info",
        "status:blocked",
        "status:ready-for-agent",
        "status:in-progress",
    },
    "approval": {"approval:ci-only", "approval:human", "approval:codeowner", "approval:security"},
}
REQUIRED_KEYS = {"name", "description", "color", "facet", "exclusive_group"}
COLOR_RE = re.compile(r"^[0-9A-Fa-f]{6}$")


def _strip_quotes(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
        return value[1:-1]
    return value


def parse_labels_yaml(path: Path) -> list[dict[str, str]]:
    labels: list[dict[str, str]] = []
    current: dict[str, str] | None = None
    saw_root = False

    for line_number, raw_line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped == "labels:":
            saw_root = True
            continue
        if not saw_root:
            raise ValueError(f"line {line_number}: expected labels: root")
        if raw_line.startswith("  - "):
            if current is not None:
                labels.append(current)
            current = {}
            item_text = raw_line[4:].strip()
            if item_text:
                if ":" not in item_text:
                    raise ValueError(f"line {line_number}: invalid list entry")
                key, value = item_text.split(":", 1)
                current[key.strip()] = _strip_quotes(value)
            continue
        if raw_line.startswith("    ") and current is not None:
            item_text = raw_line.strip()
            if ":" not in item_text:
                raise ValueError(f"line {line_number}: invalid mapping entry")
            key, value = item_text.split(":", 1)
            current[key.strip()] = _strip_quotes(value)
            continue
        raise ValueError(f"line {line_number}: unsupported YAML shape")

    if current is not None:
        labels.append(current)
    if not saw_root:
        raise ValueError("missing labels: root")
    return labels


def expected_facet_for_name(name: str) -> str | None:
    if name == "agentic":
        return "base"
    if name in {"agentic:eligible", "agentic:blocked"}:
        return "automation"
    if ":" not in name:
        return None
    prefix = name.split(":", 1)[0]
    if prefix in {"category", "severity", "priority", "status", "approval"}:
        return prefix
    return None


def validate_labels(labels: list[dict[str, str]]) -> list[str]:
    errors: list[str] = []
    names: list[str] = []
    for index, label in enumerate(labels):
        missing = sorted(REQUIRED_KEYS - label.keys())
        for key in missing:
            errors.append(f"label[{index}] missing required key: {key}")
        extra = sorted(set(label.keys()) - REQUIRED_KEYS)
        for key in extra:
            errors.append(f"label[{index}] unknown key: {key}")

        name = label.get("name", "")
        names.append(name)
        if not name:
            errors.append(f"label[{index}] name must be non-empty")
        if not label.get("description", "").strip():
            errors.append(f"label[{index}] description must be non-empty")
        color = label.get("color", "")
        if not COLOR_RE.match(color):
            errors.append(f"label[{index}] color must be six hex digits without '#'")

        facet = label.get("facet", "")
        if facet not in REQUIRED_BY_FACET:
            errors.append(f"label[{index}] facet is not recognized: {facet}")
        expected_facet = expected_facet_for_name(name)
        if expected_facet and facet != expected_facet:
            errors.append(f"label {name} facet should be {expected_facet}, found {facet}")

        exclusive_group = label.get("exclusive_group", "")
        if facet == "base":
            if exclusive_group != "none":
                errors.append(f"label {name} base exclusive_group must be none")
        elif facet in REQUIRED_BY_FACET and exclusive_group != facet:
            errors.append(f"label {name} exclusive_group must equal facet {facet}")

    seen: set[str] = set()
    for name in names:
        if name in seen:
            errors.append(f"duplicate label name: {name}")
        seen.add(name)

    name_set = set(names)
    for facet, required in REQUIRED_BY_FACET.items():
        missing = sorted(required - name_set)
        for name in missing:
            errors.append(f"missing required {facet} label: {name}")
        present = {name for name in name_set if expected_facet_for_name(name) == facet}
        unexpected = sorted(present - required)
        for name in unexpected:
            errors.append(f"unexpected portable {facet} label: {name}")

    return errors


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("usage: validate_labels.py .github/agentic/labels.yml", file=sys.stderr)
        return 2
    path = Path(argv[0])
    try:
        labels = parse_labels_yaml(path)
    except (OSError, ValueError) as exc:
        print(f"ERROR: {path}: {exc}", file=sys.stderr)
        return 1
    errors = validate_labels(labels)
    if errors:
        for error in errors:
            print(f"ERROR: {path}: {error}", file=sys.stderr)
        return 1
    print(f"OK: {path} ({len(labels)} labels)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
