"""Stdin/stdout JSON bridge invoking BriefReady's pure Python engine.

Used directly by server.ts so every quote verification, char offset calculation,
Risk Radar evaluation, Readiness check, and Scope Diff runs in real Python 3.
"""

from __future__ import annotations

import json
import sys

from risk_radar import compute_readiness, evaluate_risk_radar
from scope_diff import compute_scope_diff
from verifier import verify_requirements


def main() -> None:
    try:
        payload = json.load(sys.stdin)
    except Exception as exc:
        sys.stderr.write(f"Invalid JSON input: {exc}\n")
        sys.exit(2)

    action = payload.get("action")

    if action == "verify":
        source_text = str(payload.get("sourceText") or "")
        candidates = payload.get("candidates") or []
        verification = verify_requirements(source_text, candidates)
        risks = evaluate_risk_radar(
            verification["requirements"],
            verification["contradictions"],
        )
        readiness = compute_readiness(
            verification["requirements"],
            risks,
            verification["contradictions"],
        )
        result = {
            "requirements": verification["requirements"],
            "counts": verification["counts"],
            "vagueTermsInSource": verification["vagueTermsInSource"],
            "contradictions": verification["contradictions"],
            "risks": risks,
            "readiness": readiness,
        }
        sys.stdout.write(json.dumps(result))
        return

    if action == "diff":
        previous_brief = payload.get("previousBrief") or {}
        followup_text = str(payload.get("followupText") or "")
        candidate_changes = payload.get("candidateChanges") or []
        result = compute_scope_diff(previous_brief, followup_text, candidate_changes)
        sys.stdout.write(json.dumps(result))
        return

    sys.stderr.write(f"Unknown action: {action}\n")
    sys.exit(2)


if __name__ == "__main__":
    main()
