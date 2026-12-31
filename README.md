<<<<<<< HEAD
# BriefReady 2.0

Evidence-Based Project Scope & Risk Analysis System.

## Features
- **Evidence Verification**: Links every Confirmed and Unclear requirement to an exact verbatim quote with character highlight offsets.
- **No Unsupported Requirement Rule**: Deterministic Python checks block unquoted, fabricated, vague, or hedged candidates from being marked Confirmed.
- **Project Risk Radar**: Ranks open, vague, missing, and contradictory decisions (`High` / `Medium` / `Low`) with plain-language "Why does it matter?" explanations and polite client questions.
- **Brief Readiness Indicator**: Transparent rule-based tri-state status (`Defined`, `Needs review`, or `Unresolved`).
- **Scope Change Detector**: Compares follow-up client messages against a saved baseline brief (`Added`, `Changed`, `Removed`, `Unchanged`) with explicit user approval before updating.
- **Editable Brief & Export**: Edit summary, constraints, and checklist inline; copy client-ready questions, checklist, or full brief; print clean reports via browser print.

## Project Structure
- `src/` — React + TypeScript + Tailwind frontend (HTML5, CSS3, JS)
- `server.ts` — Express server integrating stateless Gemini structured-JSON extraction (`store: false`) with the Python deterministic verifier
- `backend/` — Pure Python deterministic engine (`verifier.py`, `risk_radar.py`, `scope_diff.py`, `cli.py`) plus standalone Flask REST API (`app.py`, `requirements.txt`)

## Run Full-Stack App (Node + Python)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   ```

## Run Standalone Python + Flask Backend
```bash
cd backend
pip install -r requirements.txt
export GEMINI_API_KEY="your-key"
python app.py
```
=======
# Briefready
>>>>>>> 09df66b1dcbaa9094b9deffaecf6f5f679a5e13b
