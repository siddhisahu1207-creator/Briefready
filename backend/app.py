"""Standalone Python + Flask REST API for BriefReady 2.0.

Wraps the exact same deterministic verification, Risk Radar, Brief Readiness,
and Scope Change Detector modules used by the hosted web app.

Run locally:
    pip install -r requirements.txt
    export GEMINI_API_KEY="your-key"
    python app.py
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

from risk_radar import compute_readiness, evaluate_risk_radar
from scope_diff import compute_scope_diff
from verifier import verify_requirements

load_dotenv()

app = Flask(__name__)
CORS(app)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-helium")


def _call_gemini_structured(system_instruction: str, user_text: str, schema: Dict[str, Any]) -> Dict[str, Any]:
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not configured on the server.")

    url = f"https://generativelanguage.googleapis.com/v1beta/interactions"
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
    }
    payload = {
        "model": GEMINI_MODEL,
        "input": user_text,
        "system_instruction": system_instruction,
        "store": False,
        "response_format": {
            "type": "text",
            "mime_type": "application/json",
            "schema": schema,
        },
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=45)
    resp.raise_for_status()
    data = resp.json()
    output_text = data.get("output_text") or "{}"
    return json.loads(output_text)


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "engine": "python-flask"})


@app.post("/api/verify")
def verify_only():
    body = request.get_json(silent=True) or {}
    source_text = str(body.get("sourceText") or "").strip()
    candidates: List[Dict[str, Any]] = body.get("candidates") or []
    if not source_text:
        return jsonify({"error": "Client request text is required."}), 400

    verification = verify_requirements(source_text, candidates)
    risks = evaluate_risk_radar(verification["requirements"], verification["contradictions"])
    readiness = compute_readiness(verification["requirements"], risks, verification["contradictions"])
    return jsonify({**verification, "risks": risks, "readiness": readiness})


@app.post("/api/diff")
def diff_endpoint():
    body = request.get_json(silent=True) or {}
    previous_brief = body.get("previousBrief") or {}
    followup_text = str(body.get("followupText") or "").strip()
    candidates: List[Dict[str, Any]] = body.get("candidateChanges") or []
    if not followup_text:
        return jsonify({"error": "Follow-up message text is required."}), 400

    result = compute_scope_diff(previous_brief, followup_text, candidates)
    return jsonify(result)


@app.post("/api/analyze")
def analyze():
    body = request.get_json(silent=True) or {}
    source_text = str(body.get("clientRequest") or "").strip()
    if len(source_text) < 5:
        return jsonify({"error": "Please paste a client request of at least 5 characters."}), 400

    schema = {
        "type": "object",
        "properties": {
            "projectTitle": {"type": "string"},
            "executiveSummary": {"type": "string"},
            "candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "requirement": {"type": "string"},
                        "category": {"type": "string"},
                        "status": {"type": "string"},
                        "quote": {"type": "string"},
                        "detailsMissing": {"type": "boolean"},
                        "whyItMatters": {"type": "string"},
                        "suggestedQuestion": {"type": "string"},
                    },
                    "required": ["requirement", "category", "status"],
                },
            },
        },
        "required": ["projectTitle", "executiveSummary", "candidates"],
    }

    extracted = _call_gemini_structured(
        "Extract candidate project requirements strictly grounded in exact verbatim quotes from the client request. Never invent features or fabricate quotes.",
        source_text,
        schema,
    )
    verification = verify_requirements(source_text, extracted.get("candidates") or [])
    risks = evaluate_risk_radar(verification["requirements"], verification["contradictions"])
    readiness = compute_readiness(verification["requirements"], risks, verification["contradictions"])
    return jsonify({
        "projectTitle": extracted.get("projectTitle") or "Untitled Project Scope",
        "executiveSummary": extracted.get("executiveSummary") or "",
        **verification,
        "risks": risks,
        "readiness": readiness,
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)), debug=False)
