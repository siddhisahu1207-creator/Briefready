"""Deterministic Scope Change Detector for BriefReady 2.0.

Compares follow-up client messages against a saved Brief v1 (without ever
overwriting it), verifies every follow-up quote verbatim inside the follow-up
text, flags Added / Changed / Removed / Unchanged items, and prepares a
candidate updated Brief v2 awaiting explicit user approval.
"""

from __future__ import annotations

from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional

from risk_radar import RISK_RULES, _infer_rule_key, compute_readiness, evaluate_risk_radar
from verifier import detect_vague_terms, find_quote_offsets, has_hedged_wording


def _similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower().strip(), b.lower().strip()).ratio()


def _normalize_label(text: str) -> str:
    return " ".join(text.lower().strip().split())


def _match_existing_requirement(
    label: str,
    category: str,
    existing: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    norm = _normalize_label(label)
    for req in existing:
        if _normalize_label(str(req.get("requirement") or "")) == norm:
            return req

    best: Optional[Dict[str, Any]] = None
    best_score = 0.0
    for req in existing:
        score = _similarity(label, str(req.get("requirement") or ""))
        if category and category != "other" and req.get("category") == category:
            score += 0.12
        if score > best_score:
            best_score = score
            best = req

    if best and best_score >= 0.62:
        return best
    return None


def compute_scope_diff(
    previous_brief: Dict[str, Any],
    followup_text: str,
    candidate_changes: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compare follow-up candidates against `previous_brief` safely.

    Guarantees:
    - Never mutates `previous_brief`.
    - Verifies every change quote verbatim in `followup_text`.
    - Drops/blocks any fabricated follow-up quote.
    - Returns Added / Changed / Removed / Unchanged items plus proposed v2 state.
    """
    followup_text = followup_text or ""
    base_requirements: List[Dict[str, Any]] = list(previous_brief.get("requirements") or [])
    base_version = int(previous_brief.get("version") or 1)
    next_version = base_version + 1

    diff_items: List[Dict[str, Any]] = []
    matched_base_ids = set()
    blocked_changes = 0

    for idx, raw in enumerate(candidate_changes):
        if not isinstance(raw, dict):
            continue

        change_type = str(raw.get("changeType") or "Added").strip().capitalize()
        if change_type not in ("Added", "Changed", "Removed"):
            change_type = "Added"

        label = str(raw.get("requirement") or raw.get("label") or "").strip()
        if not label:
            continue

        category = str(raw.get("category") or "other").strip().lower()
        raw_quote = str(raw.get("quote") or "").strip()
        summary = str(raw.get("summary") or "").strip()

        # Verify quote verbatim in follow-up message
        match = find_quote_offsets(followup_text, raw_quote) if raw_quote else None
        if match is None:
            blocked_changes += 1
            diff_items.append({
                "id": f"diff_blocked_{idx + 1}",
                "requirement": label,
                "category": category,
                "changeType": "Blocked",
                "previousStatus": None,
                "previousQuote": None,
                "newQuote": None,
                "startOffset": None,
                "endOffset": None,
                "impact": "Low",
                "summary": f'Blocked unverified change quote ("{raw_quote[:64]}") — not found verbatim in follow-up message.',
                "vagueTerms": [],
                "hedged": False,
                "verified": False,
            })
            continue

        verified_quote = match["exactQuote"]
        vague_hits = detect_vague_terms(verified_quote)
        hedged = has_hedged_wording(verified_quote)
        matched_req = _match_existing_requirement(label, category, base_requirements)

        rule_key = _infer_rule_key({"category": category, "requirement": label})
        impact = RISK_RULES[rule_key]["impact"]

        # Refine changeType deterministically against existing v1 scope
        if matched_req:
            matched_base_ids.add(matched_req.get("id"))
            prev_status = matched_req.get("status")
            prev_quote = matched_req.get("quote")
            if change_type == "Added":
                if prev_status == "Missing":
                    effective_type = "Added"
                else:
                    effective_type = "Changed"
            else:
                effective_type = change_type
            display_label = matched_req.get("requirement") or label
            previous_value = prev_quote if prev_quote else f"Previously {prev_status}"
        else:
            effective_type = "Removed" if change_type == "Removed" else "Added"
            prev_status = None
            previous_value = None
            display_label = label

        if not summary:
            if effective_type == "Added":
                summary = "New scope item requested in follow-up message."
            elif effective_type == "Changed":
                summary = "Updates or clarifies an existing requirement from the previous brief."
            else:
                summary = "Client asked to remove or drop this item from scope."

        diff_items.append({
            "id": f"diff_{idx + 1}",
            "requirementId": matched_req.get("id") if matched_req else f"new_v{next_version}_{idx + 1}",
            "requirement": display_label,
            "category": category if category != "other" else (matched_req.get("category") if matched_req else "other"),
            "changeType": effective_type,
            "previousStatus": prev_status,
            "previousQuote": previous_value,
            "newQuote": verified_quote,
            "startOffset": match["start"],
            "endOffset": match["end"],
            "matchType": match["matchType"],
            "impact": impact,
            "summary": summary,
            "vagueTerms": vague_hits,
            "hedged": hedged,
            "verified": True,
        })

    # Include unchanged requirements from previous brief for full transparency
    unchanged_items: List[Dict[str, Any]] = []
    for req in base_requirements:
        if req.get("id") in matched_base_ids:
            continue
        if req.get("status") == "Missing":
            continue
        unchanged_items.append({
            "id": f"unchanged_{req.get('id')}",
            "requirementId": req.get("id"),
            "requirement": req.get("requirement"),
            "category": req.get("category"),
            "changeType": "Unchanged",
            "previousStatus": req.get("status"),
            "previousQuote": req.get("quote"),
            "newQuote": req.get("quote"),
            "startOffset": None,
            "endOffset": None,
            "impact": "Low",
            "summary": "Retained unchanged from the previous saved brief.",
            "vagueTerms": [],
            "hedged": False,
            "verified": True,
        })

    # Build proposed v2 requirements snapshot (pure copy; never mutates v1)
    proposed_requirements: List[Dict[str, Any]] = [dict(r) for r in base_requirements]
    req_index = {r.get("id"): i for i, r in enumerate(proposed_requirements)}

    for item in diff_items:
        if not item.get("verified"):
            continue
        ctype = item["changeType"]
        rid = item["requirementId"]
        is_clear = not item["vagueTerms"] and not item["hedged"]
        new_status = "Confirmed" if is_clear else "Unclear"

        if ctype == "Removed":
            if rid in req_index:
                proposed_requirements.pop(req_index[rid])
                req_index = {r.get("id"): i for i, r in enumerate(proposed_requirements)}
        elif ctype == "Changed" and rid in req_index:
            updated = dict(proposed_requirements[req_index[rid]])
            updated["status"] = new_status
            updated["quote"] = item["newQuote"]
            updated["startOffset"] = item["startOffset"]
            updated["endOffset"] = item["endOffset"]
            updated["vagueTerms"] = item["vagueTerms"]
            updated["hedged"] = item["hedged"]
            updated["blockedAsUnverified"] = False
            updated["note"] = f"Updated in v{next_version} from follow-up message."
            updated["checks"] = {
                "exactPhrase": True,
                "clarity": is_clear,
                "completeness": is_clear,
            }
            proposed_requirements[req_index[rid]] = updated
        elif ctype == "Added":
            if rid in req_index:
                updated = dict(proposed_requirements[req_index[rid]])
                updated["status"] = new_status
                updated["quote"] = item["newQuote"]
                updated["startOffset"] = item["startOffset"]
                updated["endOffset"] = item["endOffset"]
                updated["vagueTerms"] = item["vagueTerms"]
                updated["hedged"] = item["hedged"]
                updated["blockedAsUnverified"] = False
                updated["note"] = f"Added in v{next_version} from follow-up message."
                updated["checks"] = {
                    "exactPhrase": True,
                    "clarity": is_clear,
                    "completeness": is_clear,
                }
                proposed_requirements[req_index[rid]] = updated
            else:
                new_req = {
                    "id": rid,
                    "requirement": item["requirement"],
                    "category": item["category"],
                    "status": new_status,
                    "proposedStatus": "Confirmed",
                    "quote": item["newQuote"],
                    "startOffset": item["startOffset"],
                    "endOffset": item["endOffset"],
                    "matchType": item.get("matchType"),
                    "vagueTerms": item["vagueTerms"],
                    "hedged": item["hedged"],
                    "blockedAsUnverified": False,
                    "blockReason": None,
                    "checks": {
                        "exactPhrase": True,
                        "clarity": is_clear,
                        "completeness": is_clear,
                    },
                    "note": f"Added in v{next_version} from follow-up message.",
                    "whyItMatters": RISK_RULES[_infer_rule_key(item)]["why"],
                    "suggestedQuestion": RISK_RULES[_infer_rule_key(item)]["question"],
                }
                proposed_requirements.append(new_req)
                req_index[rid] = len(proposed_requirements) - 1

    # Re-evaluate Risk Radar and Brief Readiness for proposed v2
    proposed_contradictions = list(previous_brief.get("contradictions") or [])
    proposed_risks = evaluate_risk_radar(proposed_requirements, proposed_contradictions)
    proposed_readiness = compute_readiness(proposed_requirements, proposed_risks, proposed_contradictions)

    # Order active changes first
    order = {"Added": 0, "Changed": 1, "Removed": 2, "Blocked": 3}
    diff_items.sort(key=lambda d: (order.get(d["changeType"], 4), d["requirement"].lower()))

    counts = {
        "added": sum(1 for d in diff_items if d["changeType"] == "Added"),
        "changed": sum(1 for d in diff_items if d["changeType"] == "Changed"),
        "removed": sum(1 for d in diff_items if d["changeType"] == "Removed"),
        "unchanged": len(unchanged_items),
        "blocked": blocked_changes,
    }

    return {
        "baseVersion": base_version,
        "proposedVersion": next_version,
        "changes": diff_items,
        "unchanged": unchanged_items,
        "counts": counts,
        "proposedRequirements": proposed_requirements,
        "proposedRisks": proposed_risks,
        "proposedReadiness": proposed_readiness,
    }
