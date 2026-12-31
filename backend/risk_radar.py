"""Transparent rule-based Project Risk Radar and Brief Readiness engine.

Evaluates unanswered/unclear scoping decisions using explicit, explainable
impact rules (High / Medium / Low) and computes a rule-based tri-state
Brief Readiness indicator (Defined / Needs review / Unresolved) instead of
arbitrary percentage scores.
"""

from __future__ import annotations

from typing import Any, Dict, List

RISK_RULES: Dict[str, Dict[str, Any]] = {
    "payments": {
        "impact": "High",
        "ruleName": "Commercial & Payment Flow Rule",
        "why": "Requires shopping cart, order management, payment gateway integration, error handling, tax/receipt logic, and extra security testing.",
        "question": "Will customers pay online in this release, or should visitors submit an inquiry/order request without online checkout?",
        "rank": 100,
    },
    "accounts": {
        "impact": "High",
        "ruleName": "Authentication & Data Privacy Rule",
        "why": "User accounts introduce login, registration, password reset, role permissions, session security, and persistent data storage.",
        "question": "Do users need to create accounts and sign in, or can every page stay public for this version?",
        "rank": 96,
    },
    "deadline": {
        "impact": "High",
        "ruleName": "Delivery Schedule & Phasing Rule",
        "why": "Vague terms like 'quickly' or 'ASAP' hide delivery expectations and can force scope cuts or rushed QA.",
        "question": "What exact calendar date are you targeting for launch, and is there a firm event or campaign tied to it?",
        "rank": 92,
    },
    "contradiction": {
        "impact": "High",
        "ruleName": "Conflicting Request Constraint Rule",
        "why": "Contradictory requirements cannot both be built as stated; proceeding without resolving them guarantees rework.",
        "question": "Could we confirm which direction takes priority here before we finalize the quote and timeline?",
        "rank": 110,
    },
    "budget": {
        "impact": "High",
        "ruleName": "Budget Alignment Rule",
        "why": "Without a target budget range, technical choices and scope size may miss expectations by a wide margin.",
        "question": "Do you have a target budget range in mind so we can propose the best-fitting scope for phase one?",
        "rank": 86,
    },
    "pages_and_features": {
        "impact": "Medium",
        "ruleName": "Deliverable Boundary Rule",
        "why": "Total page count and interactive sections directly determine design, copy, build, and QA hours.",
        "question": "Which exact pages and core features must be ready at launch (for example: Home, Products, About, Contact)?",
        "rank": 74,
    },
    "design": {
        "impact": "Medium",
        "ruleName": "Subjective Aesthetic Term Rule",
        "why": "Words like 'modern', 'clean', or 'simple' are subjective and often mean different layouts, typography, or animations to client and builder.",
        "question": "Could you share 2–3 reference websites you like and note what feels right about their style and layout?",
        "rank": 68,
    },
    "content_ownership": {
        "impact": "Medium",
        "ruleName": "Content & Asset Ownership Rule",
        "why": "Waiting on final text, product photography, or logos is the leading cause of delayed launches and placeholder rework.",
        "question": "Will you supply the final text, product photos, and logo, or would you like content preparation included?",
        "rank": 64,
    },
    "revisions": {
        "impact": "Medium",
        "ruleName": "Approval & Revision Cap Rule",
        "why": "Undefined revision rounds and unclear sign-off ownership create open-ended change requests near launch.",
        "question": "How many revision rounds should we plan for, and who will provide final sign-off on deliverables?",
        "rank": 58,
    },
    "integrations": {
        "impact": "Medium",
        "ruleName": "External Service Dependency Rule",
        "why": "Third-party tools (CRM, booking, analytics, email) add API setup, credential handoff, and maintenance dependencies.",
        "question": "Do you need the site connected to any existing tools such as a booking system, CRM, newsletter, or analytics?",
        "rank": 54,
    },
    "mobile": {
        "impact": "Low",
        "ruleName": "Device & Accessibility Check Rule",
        "why": "Confirming device priorities ensures responsive layout testing focuses on where your visitors actually browse.",
        "question": "Should we prioritize mobile phone browsing first, or do most of your visitors use desktop computers?",
        "rank": 35,
    },
    "hosting": {
        "impact": "Low",
        "ruleName": "Launch & Maintenance Handoff Rule",
        "why": "Domain, hosting, and post-launch edit ownership need clarity before handoff so nothing gets stuck on launch day.",
        "question": "Do you already have a domain and hosting account, and will your team need to edit text or products afterward?",
        "rank": 32,
    },
    "seo": {
        "impact": "Low",
        "ruleName": "Search Visibility Baseline Rule",
        "why": "Basic metadata is quick to include; full SEO strategy or keyword copywriting is a separate deliverable.",
        "question": "Are basic page titles and descriptions enough for launch, or do you need full SEO keyword setup?",
        "rank": 28,
    },
    "other": {
        "impact": "Low",
        "ruleName": "Open Clarification Rule",
        "why": "Ambiguous details can widen scope unexpectedly if left unconfirmed before implementation begins.",
        "question": "Could you clarify the exact expectation here before we lock the first version of the brief?",
        "rank": 24,
    },
}


def _infer_rule_key(item: Dict[str, Any]) -> str:
    cat = str(item.get("category") or "").lower().strip()
    label = str(item.get("requirement") or "").lower()

    if cat in RISK_RULES:
        return cat
    if any(k in label for k in ("pay", "checkout", "cart", "order", "stripe", "shop", "e-commerce")):
        return "payments"
    if any(k in label for k in ("login", "account", "auth", "member", "sign in", "portal")):
        return "accounts"
    if any(k in label for k in ("deadline", "timeline", "launch", "date", "schedule", "quick", "asap")):
        return "deadline"
    if any(k in label for k in ("budget", "price", "cost", "fee", "quote")):
        return "budget"
    if any(k in label for k in ("page", "section", "catalog", "feature", "deliverable")):
        return "pages_and_features"
    if any(k in label for k in ("design", "modern", "style", "look", "aesthetic", "brand", "ui", "ux")):
        return "design"
    if any(k in label for k in ("content", "copy", "photo", "image", "logo", "text", "asset")):
        return "content_ownership"
    if any(k in label for k in ("revision", "feedback", "approval", "sign-off", "done")):
        return "revisions"
    if any(k in label for k in ("integration", "api", "crm", "email", "analytics", "booking", "map")):
        return "integrations"
    if any(k in label for k in ("hosting", "domain", "deploy", "maintenance", "cms")):
        return "hosting"
    if any(k in label for k in ("mobile", "responsive", "device", "accessibility")):
        return "mobile"
    if any(k in label for k in ("seo", "search")):
        return "seo"
    return "other"


def evaluate_risk_radar(
    requirements: List[Dict[str, Any]],
    contradictions: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Build prioritized Project Risk Radar items from Unclear, Missing, and conflicting items."""
    risks: List[Dict[str, Any]] = []
    seen_titles = set()

    # 1. Surface any detected contradictions first as High-impact risks
    for idx, c in enumerate(contradictions):
        rule = RISK_RULES["contradiction"]
        title = c["title"]
        seen_titles.add(title.lower())
        risks.append({
            "id": f"risk_conflict_{idx + 1}",
            "requirementId": None,
            "decision": f"Resolve {title.lower()}",
            "impact": "High",
            "sourceStatus": "Contradiction",
            "ruleName": rule["ruleName"],
            "ruleReason": f'"{c["quoteA"]}" conflicts with "{c["quoteB"]}". {c["explanation"]}',
            "whyItMatters": rule["why"],
            "question": f'I noticed your note mentions both "{c["quoteA"]}" and "{c["quoteB"]}". Which approach should we follow for this release?',
            "linkedQuote": c["quoteA"],
            "secondaryQuote": c["quoteB"],
            "resolutionNote": "",
            "resolved": False,
            "rankScore": rule["rank"] + 5,
        })

    # 2. Evaluate every Unclear or Missing verified requirement
    for req in requirements:
        status = req.get("status")
        if status == "Confirmed":
            continue

        rule_key = _infer_rule_key(req)
        rule = RISK_RULES[rule_key]
        label = str(req.get("requirement") or "Open decision").strip()
        if label.lower() in seen_titles:
            continue
        seen_titles.add(label.lower())

        impact = rule["impact"]
        rank_score = rule["rank"]

        # Boost priority if item was blocked from being Confirmed (No Unsupported Rule)
        if req.get("blockedAsUnverified"):
            if impact == "Low":
                impact = "Medium"
            rank_score += 8

        # Boost slightly if vague wording was detected on a key feature
        if req.get("vagueTerms"):
            rank_score += 4

        # Prefer bespoke LLM question if present & polite, else rule question
        suggested_q = str(req.get("suggestedQuestion") or "").strip()
        question = suggested_q if len(suggested_q) >= 12 else rule["question"]

        why_text = str(req.get("whyItMatters") or "").strip()
        why = why_text if len(why_text) >= 18 else rule["why"]

        decision_text = label if label.endswith("?") else f"{label}?"
        if rule_key == "deadline" and "date" not in label.lower():
            decision_text = "Exact launch deadline date?"
        elif rule_key == "payments" and "required" not in label.lower() and "?" not in label:
            decision_text = "Online ordering & payments required?"
        elif rule_key == "accounts" and "required" not in label.lower() and "?" not in label:
            decision_text = "User accounts & login required?"

        rule_reason = str(req.get("note") or "").strip() or (
            "No verbatim evidence found in original message."
            if status == "Missing"
            else "Worded ambiguously; needs explicit client confirmation."
        )

        risks.append({
            "id": f"risk_{req.get('id')}",
            "requirementId": req.get("id"),
            "decision": decision_text,
            "impact": impact,
            "sourceStatus": status,
            "ruleName": rule["ruleName"],
            "ruleReason": rule_reason,
            "whyItMatters": why,
            "question": question,
            "linkedQuote": req.get("quote"),
            "secondaryQuote": None,
            "resolutionNote": "",
            "resolved": False,
            "rankScore": rank_score,
        })

    # Sort deterministically: High -> Medium -> Low, then rankScore descending
    impact_order = {"High": 0, "Medium": 1, "Low": 2}
    risks.sort(key=lambda r: (impact_order.get(r["impact"], 3), -r["rankScore"], r["decision"].lower()))

    return risks


def compute_readiness(
    requirements: List[Dict[str, Any]],
    risks: List[Dict[str, Any]],
    contradictions: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute transparent rule-based Brief Readiness status.

    Strictly returns one of three states (NEVER a fake percentage):
    - Defined
    - Needs review
    - Unresolved
    """
    confirmed_count = sum(1 for r in requirements if r.get("status") == "Confirmed")
    unclear_count = sum(1 for r in requirements if r.get("status") == "Unclear")
    missing_count = sum(1 for r in requirements if r.get("status") == "Missing")
    high_open = sum(1 for r in risks if r.get("impact") == "High" and not r.get("resolved"))
    medium_open = sum(1 for r in risks if r.get("impact") == "Medium" and not r.get("resolved"))
    contradiction_count = len(contradictions)

    rules_triggered: List[str] = []

    if contradiction_count > 0:
        rules_triggered.append(
            f"{contradiction_count} contradictory constraint{'s' if contradiction_count != 1 else ''} detected in the request."
        )
    if high_open > 0:
        rules_triggered.append(
            f"{high_open} High-impact decision{'s' if high_open != 1 else ''} remain open."
        )
    if missing_count >= 2:
        rules_triggered.append(
            f"{missing_count} essential requirement{'s' if missing_count != 1 else ''} are missing from the message."
        )
    if unclear_count > 0:
        rules_triggered.append(
            f"{unclear_count} requirement{'s' if unclear_count != 1 else ''} contain vague or incomplete wording."
        )
    if medium_open > 0 and high_open == 0:
        rules_triggered.append(
            f"{medium_open} Medium-impact decision{'s' if medium_open != 1 else ''} need review."
        )

    if confirmed_count == 0 or contradiction_count > 0 or high_open >= 2 or missing_count >= 3:
        status = "Unresolved"
        if confirmed_count == 0:
            summary = "Unresolved because no requirements have been verified with clear verbatim evidence yet."
        else:
            summary = (
                f"Unresolved because {high_open} High-impact risk{'s' if high_open != 1 else ''}"
                + (f", {contradiction_count} conflict{'s' if contradiction_count != 1 else ''}" if contradiction_count else "")
                + f", and {missing_count} missing item{'s' if missing_count != 1 else ''} remain open."
            )
    elif high_open == 1 or unclear_count > 0 or missing_count > 0 or medium_open > 0:
        status = "Needs review"
        summary = (
            f"Needs review before quoting: {unclear_count} unclear item{'s' if unclear_count != 1 else ''}, "
            f"{missing_count} missing item{'s' if missing_count != 1 else ''}, and "
            f"{high_open} High-impact decision{'s' if high_open != 1 else ''} open."
        )
    else:
        status = "Defined"
        summary = "All extracted requirements carry verified verbatim quotes with zero High-impact open decisions."

    return {
        "status": status,
        "summary": summary,
        "rulesTriggered": rules_triggered,
        "counts": {
            "confirmed": confirmed_count,
            "unclear": unclear_count,
            "missing": missing_count,
            "highOpen": high_open,
            "mediumOpen": medium_open,
            "contradictions": contradiction_count,
        },
    }
