"""Deterministic exact/normalized quote verification for BriefReady 2.0.

Enforces the core safeguard: **No Unsupported Requirement Rule**.
Every Confirmed or Unclear requirement MUST carry an exact verbatim quotation
found in the original client request. Missing items never receive fabricated
evidence, and unverified/vague/hedged items are blocked from being marked
Confirmed.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

VAGUE_TERMS: Tuple[str, ...] = (
    "modern",
    "simple",
    "clean",
    "nice",
    "good",
    "great",
    "cool",
    "sleek",
    "minimal",
    "minimalist",
    "professional",
    "user-friendly",
    "user friendly",
    "intuitive",
    "fast",
    "quick",
    "quickly",
    "asap",
    "soon",
    "urgent",
    "urgently",
    "cheap",
    "affordable",
    "reasonable",
    "basic",
    "standard",
    "normal",
    "typical",
    "similar",
    "something like",
    "sort of",
    "kind of",
    "maybe",
    "possibly",
    "probably",
    "perhaps",
    "might",
    "could",
    "later",
    "eventually",
    "etc",
    "etc.",
    "and stuff",
    "things like",
    "flexible",
    "tbd",
    "to be decided",
    "not sure",
    "whatever works",
    "best",
    "awesome",
    "amazing",
    "attractive",
    "eye-catching",
    "fancy",
    "smooth",
    "easy",
    "lightweight",
    "scalable",
    "secure",
    "responsive",
)

HEDGE_PATTERNS: Tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(maybe|perhaps|possibly|probably|might|could)\b", re.IGNORECASE),
    re.compile(r"\b(not sure|unsure|we'?ll see|if possible|ideally|hopefully)\b", re.IGNORECASE),
    re.compile(r"\b(something like|sort of|kind of|or so|around|roughly)\b", re.IGNORECASE),
    re.compile(r"\b(later|phase\s*2|eventually|down the line|nice to have)\b", re.IGNORECASE),
    re.compile(r"\b(asap|quickly|soon|fast|urgent(?:ly)?)\b", re.IGNORECASE),
)

SMART_QUOTE_MAP = str.maketrans({
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u00a0": " ",
})


def _normalize_with_map(text: str) -> Tuple[str, List[int]]:
    """Normalize whitespace, case, and smart quotes while preserving char offsets.

    Returns (normalized_text, index_map) where index_map[i] is the character
    index in the original `text` corresponding to normalized_text[i].
    """
    translated = text.translate(SMART_QUOTE_MAP)
    out_chars: List[str] = []
    idx_map: List[int] = []
    prev_space = False

    for orig_idx, ch in enumerate(translated):
        if ch.isspace():
            if not prev_space and out_chars:
                out_chars.append(" ")
                idx_map.append(orig_idx)
            prev_space = True
        else:
            out_chars.append(ch.lower())
            idx_map.append(orig_idx)
            prev_space = False

    if out_chars and out_chars[-1] == " ":
        out_chars.pop()
        idx_map.pop()

    return "".join(out_chars), idx_map


def _normalize_simple(text: str) -> str:
    translated = text.translate(SMART_QUOTE_MAP).strip().lower()
    return re.sub(r"\s+", " ", translated)


def find_quote_offsets(source_text: str, quote: Optional[str]) -> Optional[Dict[str, Any]]:
    """Find verbatim or normalized character offsets for `quote` in `source_text`.

    Returns dict with {start, end, exactQuote, matchType} or None if not found.
    """
    if not source_text or not quote:
        return None

    candidate = quote.strip().strip('"').strip("'").strip()
    if len(candidate) < 2:
        return None

    # 1. Exact case-sensitive match
    idx = source_text.find(candidate)
    if idx != -1:
        return {
            "start": idx,
            "end": idx + len(candidate),
            "exactQuote": source_text[idx : idx + len(candidate)],
            "matchType": "exact",
        }

    # 2. Case-insensitive direct match
    lower_src = source_text.lower()
    lower_cand = candidate.lower()
    idx = lower_src.find(lower_cand)
    if idx != -1:
        return {
            "start": idx,
            "end": idx + len(candidate),
            "exactQuote": source_text[idx : idx + len(candidate)],
            "matchType": "case_insensitive",
        }

    # 3. Normalized whitespace & smart-quote match (with original char offsets)
    norm_src, idx_map = _normalize_with_map(source_text)
    norm_cand = _normalize_simple(candidate)
    if len(norm_cand) < 2:
        return None

    norm_idx = norm_src.find(norm_cand)
    if norm_idx != -1:
        orig_start = idx_map[norm_idx]
        last_norm_pos = norm_idx + len(norm_cand) - 1
        orig_end = idx_map[last_norm_pos] + 1
        return {
            "start": orig_start,
            "end": orig_end,
            "exactQuote": source_text[orig_start:orig_end],
            "matchType": "normalized",
        }

    # 4. Try stripping trailing punctuation from candidate
    trimmed_cand = re.sub(r"^[.,;:!?\-\s]+|[.,;:!?\-\s]+$", "", norm_cand)
    if len(trimmed_cand) >= 4:
        norm_idx = norm_src.find(trimmed_cand)
        if norm_idx != -1:
            orig_start = idx_map[norm_idx]
            last_norm_pos = norm_idx + len(trimmed_cand) - 1
            orig_end = idx_map[last_norm_pos] + 1
            return {
                "start": orig_start,
                "end": orig_end,
                "exactQuote": source_text[orig_start:orig_end],
                "matchType": "normalized",
            }

    return None


def detect_vague_terms(text: str) -> List[str]:
    """Return sorted unique vague/ambiguous terms found in `text`."""
    if not text:
        return []

    lowered = text.translate(SMART_QUOTE_MAP).lower()
    found: List[str] = []
    for term in VAGUE_TERMS:
        escaped = re.escape(term)
        pattern = rf"(?<![a-z0-9]){escaped}(?![a-z0-9])"
        if re.search(pattern, lowered):
            found.append(term)
    return found


def has_hedged_wording(text: str) -> bool:
    """Return True if text contains hedged, tentative, or unquantified phrasing."""
    if not text:
        return False
    return any(p.search(text) for p in HEDGE_PATTERNS)


def _sentence_for_offset(source_text: str, start: int, end: int) -> str:
    """Extract the surrounding sentence containing [start, end] for context checks."""
    left = max(
        source_text.rfind(".", 0, start),
        source_text.rfind("!", 0, start),
        source_text.rfind("?", 0, start),
        source_text.rfind("\n", 0, start),
    )
    sentence_start = 0 if left == -1 else left + 1

    candidates = [
        source_text.find(".", end),
        source_text.find("!", end),
        source_text.find("?", end),
        source_text.find("\n", end),
    ]
    valid = [c for c in candidates if c != -1]
    sentence_end = len(source_text) if not valid else min(valid) + 1
    return source_text[sentence_start:sentence_end].strip()


def _detect_contradiction_pairs(source_text: str) -> List[Dict[str, Any]]:
    """Deterministically detect obvious contradictions inside a single request."""
    lowered = source_text.translate(SMART_QUOTE_MAP).lower()
    contradictions: List[Dict[str, Any]] = []

    rules = [
        (
            "login_contradiction",
            "Account / Login Scope Conflict",
            (r"\bno\s+(?:user\s+)?(?:login|accounts?|sign[\s-]?in|authentication)\b", r"\bwithout\s+(?:login|accounts?|sign[\s-]?in)\b"),
            (r"\b(?:member|user|customer)\s+(?:accounts?|logins?|profiles?|dashboard|portal)\b", r"\bsign[\s-]?in\b", r"\bwith\s+login\b", r"\bcreate\s+(?:an?\s+)?account\b"),
            "The message says login/accounts are excluded in one phrase and requested in another.",
        ),
        (
            "payment_contradiction",
            "Payments Scope Conflict",
            (r"\bno\s+(?:online\s+)?(?:payments?|checkout|e-?commerce|cart)\b", r"\binformational\s+only\b", r"\bno\s+selling\b"),
            (r"\b(?:online\s+)?payments?\b", r"\bcheckout\b", r"\bstripe\b", r"\bpaypal\b", r"\bshopping\s+cart\b", r"\bsell\s+online\b"),
            "The request mixes an informational/no-payment statement with checkout or payment terms.",
        ),
        (
            "page_count_contradiction",
            "Page Count Conflict",
            (r"\b(?:one|single|1)[\s-]?page(?:r|\s+site|\s+website)?\b",),
            (r"\b(?:multi[\s-]?page|\d+\s+pages|separate\s+pages|multiple\s+pages)\b",),
            "The message specifies both a single-page site and multiple separate pages.",
        ),
        (
            "timeline_contradiction",
            "Deadline / Timeline Conflict",
            (r"\b(?:asap|today|tomorrow|this\s+week|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b",),
            (r"\b(?:next\s+month|no\s+rush|whenever|two\s+months|2\s+months|later\s+this\s+year|quarter)\b",),
            "The request states an urgent deadline alongside a relaxed or later timeline.",
        ),
    ]

    for rule_id, title, group_a, group_b, explanation in rules:
        match_a = None
        match_b = None
        for pat in group_a:
            m = re.search(pat, lowered)
            if m:
                match_a = source_text[m.start() : m.end()]
                break
        for pat in group_b:
            m = re.search(pat, lowered)
            if m:
                # Avoid matching the exact same substring (e.g. "payments" inside "no payments")
                if match_a and m.start() >= lowered.find(match_a.lower()) and m.end() <= lowered.find(match_a.lower()) + len(match_a):
                    continue
                match_b = source_text[m.start() : m.end()]
                break
        if match_a and match_b:
            contradictions.append({
                "id": rule_id,
                "title": title,
                "quoteA": match_a,
                "quoteB": match_b,
                "explanation": explanation,
            })

    return contradictions


REQUIRED_DECISION_CHECKS = (
    {
        "category": "pages_and_features",
        "label": "Specific pages & features",
        "keywords": ("page", "home", "about", "contact", "catalog", "catalogue", "product", "gallery", "blog", "portfolio", "faq", "menu", "booking", "section"),
        "question": "Which exact pages or sections should be included in the first release (for example: Home, Catalog, About, Contact)?",
        "why": "Every additional page or feature changes design, layout, and QA effort.",
    },
    {
        "category": "payments",
        "label": "Online ordering & payments",
        "keywords": ("payment", "pay", "checkout", "stripe", "paypal", "cart", "order", "e-commerce", "ecommerce", "shop", "buy", "razorpay", "upi"),
        "question": "Do customers need to place orders and pay online right away, or is this a showcase/inquiry site for now?",
        "why": "Online payments require cart, order management, payment gateway setup, tax rules, and extra testing.",
    },
    {
        "category": "accounts",
        "label": "User accounts & login",
        "keywords": ("login", "sign in", "sign-in", "account", "member", "auth", "register", "profile", "portal", "dashboard", "password"),
        "question": "Do visitors need personal accounts or login access, or will all content be public?",
        "why": "User accounts introduce authentication, password reset, security hardening, and database work.",
    },
    {
        "category": "deadline",
        "label": "Target launch date / deadline",
        "keywords": ("deadline", "launch", "by ", "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec", "week", "month", "day", "friday", "monday", "tuesday", "wednesday", "thursday", "saturday", "sunday", "2026", "2027", "q1", "q2", "q3", "q4"),
        "question": "What exact calendar date do you need the project launched, and is that date flexible?",
        "why": "Words like 'quickly' or 'ASAP' mean different timelines to different people and affect delivery phasing.",
    },
    {
        "category": "content_ownership",
        "label": "Content, copy & imagery ownership",
        "keywords": ("copy", "content", "photo", "image", "logo", "brand", "write", "assets", "text", "video"),
        "question": "Will you provide the final text, product photos, and logo, or should content creation be included in scope?",
        "why": "Late or missing client content is the most common reason launch dates slip.",
    },
    {
        "category": "budget",
        "label": "Budget range",
        "keywords": ("budget", "$", "usd", "eur", "inr", "£", "€", "₹", "price", "cost", "rate", "fee"),
        "question": "Do you have a target budget range in mind so we can recommend the right scope for phase one?",
        "why": "Knowing the budget range prevents quoting a full custom build when a focused launch is needed.",
    },
    {
        "category": "revisions",
        "label": "Revision rounds & definition of done",
        "keywords": ("revision", "feedback", "approval", "sign-off", "signoff", "acceptance", "definition of done", "round"),
        "question": "How many rounds of design revisions should we include, and who gives final sign-off?",
        "why": "Unclear revision limits and approval ownership frequently lead to open-ended rework.",
    },
)


def _check_completeness_status(
    item: Dict[str, Any],
    exact_quote: str,
    sentence_context: str,
    vague_hits: List[str],
    hedged: bool,
) -> Tuple[str, bool, str]:
    """Evaluate the 3 deterministic checks: Exact phrase, Clarity, Completeness.

    Returns (final_status, completeness_ok, reason_note).
    """
    proposed_status = str(item.get("proposedStatus") or item.get("status") or "Missing").strip().lower()
    if proposed_status not in ("confirmed", "unclear", "missing"):
        proposed_status = "unclear"

    details_missing = bool(item.get("detailsMissing", False))
    category = str(item.get("category") or "other").strip().lower()

    # Category-specific completeness guardrails
    if category == "deadline":
        has_concrete_date = bool(
            re.search(
                r"\b(\d{1,2}[/-]\d{1,2}|\d{4}|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|\d+\s*(?:days?|weeks?|months?)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b",
                exact_quote.lower(),
            )
        )
        if not has_concrete_date:
            return (
                "Unclear",
                False,
                "Timeline phrase lacks a specific calendar date or duration.",
            )

    if category == "budget":
        has_amount = bool(re.search(r"(\$|€|£|₹|\d{2,}|usd|eur|inr|gbp)", exact_quote.lower()))
        if not has_amount:
            return (
                "Unclear",
                False,
                "Budget is mentioned without a numeric range or currency.",
            )

    if vague_hits:
        joined = ", ".join(f'"{t}"' for t in vague_hits[:3])
        return (
            "Unclear",
            False,
            f"Contains vague wording ({joined}); requires client clarification before confirming.",
        )

    if hedged:
        return (
            "Unclear",
            False,
            "Sentence uses hedged or tentative language; cannot be marked Confirmed.",
        )

    if details_missing:
        return (
            "Unclear",
            False,
            "Requirement is mentioned, but actionable details remain incomplete.",
        )

    if proposed_status == "missing":
        return (
            "Unclear",
            False,
            "Quote exists in the request, so status was reviewed as Unclear rather than Missing.",
        )

    if proposed_status == "unclear":
        return (
            "Unclear",
            False,
            "Flagged as needing clarification before being promoted to Confirmed.",
        )

    return (
        "Confirmed",
        True,
        "Exact phrase verified with clear, unambiguous wording.",
    )


def verify_requirements(
    source_text: str,
    candidate_items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Verify every candidate requirement against `source_text`.

    Implements the Slide 9 flowchart deterministically:
    1. Search original message text (exact or normalized match)
    2. Check vague or hedged phrasing
    3. Check completeness
    4. Block Confirmed if exact quote is missing, vague, hedged, or incomplete
    """
    source_text = source_text or ""
    verified: List[Dict[str, Any]] = []
    seen_labels = set()
    blocked_count = 0

    for idx, raw in enumerate(candidate_items):
        if not isinstance(raw, dict):
            continue

        label = str(raw.get("requirement") or raw.get("label") or "").strip()
        if not label:
            continue

        norm_label = _normalize_simple(label)
        if norm_label in seen_labels:
            continue
        seen_labels.add(norm_label)

        category = str(raw.get("category") or "other").strip().lower()
        proposed_status = str(raw.get("status") or "Missing").strip().capitalize()
        if proposed_status not in ("Confirmed", "Unclear", "Missing"):
            proposed_status = "Unclear"

        raw_quote = raw.get("quote")
        raw_quote_str = str(raw_quote).strip() if raw_quote else ""
        if raw_quote_str.lower() in ("none", "null", "n/a", "no phrase in request", ""):
            raw_quote_str = ""

        match = find_quote_offsets(source_text, raw_quote_str) if raw_quote_str else None
        is_missing_candidate = proposed_status == "Missing"

        checks: Dict[str, Any]
        blocked_as_unverified = False
        block_reason: Optional[str] = None
        vague_hits: List[str] = []
        hedged = False
        final_status: str
        verified_quote: Optional[str] = None
        start_offset: Optional[int] = None
        end_offset: Optional[int] = None
        match_type: Optional[str] = None
        reason_note: str

        if not raw_quote_str:
            # No quote provided
            if proposed_status == "Confirmed":
                blocked_as_unverified = True
                blocked_count += 1
                block_reason = "Blocked Confirmed status: no verbatim quote supplied (No Unsupported Requirement Rule)."
                reason_note = block_reason
            else:
                reason_note = "No phrase in the original client request mentions this item."
            final_status = "Missing"
            checks = {
                "exactPhrase": False,
                "clarity": False,
                "completeness": False,
            }
        elif match is None:
            # Quote could NOT be found verbatim in source_text -> strip fabricated quote!
            blocked_as_unverified = True
            blocked_count += 1
            final_status = "Missing"
            verified_quote = None
            block_reason = (
                f'Blocked quote "{raw_quote_str[:72]}": not found verbatim in original request.'
            )
            reason_note = block_reason
            checks = {
                "exactPhrase": False,
                "clarity": False,
                "completeness": False,
            }
        else:
            # Quote exists in source text!
            verified_quote = match["exactQuote"]
            start_offset = match["start"]
            end_offset = match["end"]
            match_type = match["matchType"]

            sentence_ctx = _sentence_for_offset(source_text, start_offset, end_offset)
            vague_hits = detect_vague_terms(verified_quote)
            hedged = has_hedged_wording(verified_quote) or (
                has_hedged_wording(sentence_ctx) and proposed_status != "Confirmed"
            )

            # Check if the quote itself is purely negative/absent wording when marked Missing
            if is_missing_candidate and not vague_hits and proposed_status == "Missing":
                final_status = "Missing"
                verified_quote = None
                start_offset = None
                end_offset = None
                match_type = None
                reason_note = "Marked Missing; no verified positive requirement phrase accepted."
                checks = {
                    "exactPhrase": False,
                    "clarity": False,
                    "completeness": False,
                }
            else:
                final_status, completeness_ok, reason_note = _check_completeness_status(
                    raw,
                    verified_quote,
                    sentence_ctx,
                    vague_hits,
                    hedged,
                )
                if proposed_status == "Confirmed" and final_status != "Confirmed":
                    blocked_as_unverified = True
                    blocked_count += 1
                    block_reason = f"Downgraded from Confirmed to {final_status}: {reason_note}"
                checks = {
                    "exactPhrase": True,
                    "clarity": not bool(vague_hits) and not hedged,
                    "completeness": completeness_ok,
                }

        verified.append({
            "id": str(raw.get("id") or f"req_{idx + 1}"),
            "requirement": label,
            "category": category,
            "status": final_status,
            "proposedStatus": proposed_status,
            "quote": verified_quote,
            "startOffset": start_offset,
            "endOffset": end_offset,
            "matchType": match_type,
            "vagueTerms": vague_hits,
            "hedged": hedged,
            "blockedAsUnverified": blocked_as_unverified,
            "blockReason": block_reason,
            "checks": checks,
            "note": reason_note,
            "whyItMatters": str(raw.get("whyItMatters") or "").strip(),
            "suggestedQuestion": str(raw.get("suggestedQuestion") or "").strip(),
        })

    # Ensure critical scoping omissions are always surfaced as Missing if completely absent
    lowered_src = source_text.translate(SMART_QUOTE_MAP).lower()
    existing_categories = {v["category"] for v in verified}
    for check in REQUIRED_DECISION_CHECKS:
        cat = check["category"]
        if cat in existing_categories:
            continue
        mentioned = any(kw in lowered_src for kw in check["keywords"])
        # For deadline, also check vague time terms like "quickly"/"asap"
        if cat == "deadline" and any(w in lowered_src for w in ("quickly", "asap", "soon", "urgent")):
            continue
        if not mentioned:
            verified.append({
                "id": f"missing_{cat}",
                "requirement": check["label"],
                "category": cat,
                "status": "Missing",
                "proposedStatus": "Missing",
                "quote": None,
                "startOffset": None,
                "endOffset": None,
                "matchType": None,
                "vagueTerms": [],
                "hedged": False,
                "blockedAsUnverified": False,
                "blockReason": None,
                "checks": {
                    "exactPhrase": False,
                    "clarity": False,
                    "completeness": False,
                },
                "note": "No phrase in request addresses this essential scoping decision.",
                "whyItMatters": check["why"],
                "suggestedQuestion": check["question"],
            })

    contradictions = _detect_contradiction_pairs(source_text)
    all_vague_terms = detect_vague_terms(source_text)

    # Sort cleanly: Confirmed first, then Unclear, then Missing (or preserve blocked visibility)
    order = {"Confirmed": 0, "Unclear": 1, "Missing": 2}
    verified.sort(key=lambda r: (order.get(r["status"], 3), r["requirement"].lower()))

    counts = {
        "total": len(verified),
        "confirmed": sum(1 for r in verified if r["status"] == "Confirmed"),
        "unclear": sum(1 for r in verified if r["status"] == "Unclear"),
        "missing": sum(1 for r in verified if r["status"] == "Missing"),
        "blocked": blocked_count,
    }

    return {
        "requirements": verified,
        "counts": counts,
        "vagueTermsInSource": all_vague_terms,
        "contradictions": contradictions,
    }
