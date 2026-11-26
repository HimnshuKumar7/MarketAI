#!/usr/bin/env python
"""
AI Market Research Generator - FastAPI Backend
Integrates with a CrewAI multi-agent system (powered by Groq) for market
research report generation. Serves a JSON API consumed by the React frontend.
"""

import sys
import os
import json
import warnings
import threading
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from dotenv import load_dotenv

# Suppress pysbd warnings raised by a CrewAI dependency
warnings.filterwarnings("ignore", category=SyntaxWarning, module="pysbd")

import litellm
import time
import re

_orig_completion = getattr(litellm, "_orig_completion_patched", litellm.completion)
litellm._orig_completion_patched = _orig_completion

def _safe_groq_completion(*args, **kwargs):
    max_retries = 6
    for attempt in range(max_retries):
        try:
            return _orig_completion(*args, **kwargs)
        except Exception as e:
            err_str = str(e)
            if ("RateLimitError" in type(e).__name__ or "rate_limit" in err_str.lower() or "429" in err_str) and attempt < max_retries - 1:
                match = re.search(r"try again in ([\d\.]+)s", err_str, re.IGNORECASE)
                delay = float(match.group(1)) + 1.5 if match else 15.0
                print(f"[RateLimit Safe Guard] Groq TPM limit hit. Pausing {delay:.1f}s before retry ({attempt+1}/{max_retries})...")
                time.sleep(delay)
            else:
                raise e
    return _orig_completion(*args, **kwargs)

litellm.completion = _safe_groq_completion

# Load environment variables — use absolute path so it works regardless of CWD
_env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(_env_path)

# Add src to path so we can import the crew module
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))

from market_research_crew.crew import MarketResearchCrew  # noqa: E402

# ==================== App setup ==================== #

app = FastAPI(title="AI Market Research Generator API")

# ---- CORS configuration for local development ----
# The React (Vite) dev server runs on http://localhost:5173 by default.
# CORS_ORIGINS can be overridden via .env for other setups (e.g. a different
# frontend port), as a comma-separated list.
_default_origins = "http://localhost:5173,http://127.0.0.1:5173"
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", _default_origins).split(",")
    if origin.strip()
]
_dev_origin_regex = (
    r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"
    if os.getenv("ENV", "development").lower() != "production"
    else None
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=_dev_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Store for reports and job status (in-memory; fine for local development)
reports_store = []
jobs = {}  # job_id -> { status, result, product_idea, created_at }

# Directory for saved reports
REPORTS_DIR = Path(__file__).parent / "report"
REPORTS_DIR.mkdir(exist_ok=True)

HISTORY_FILE = REPORTS_DIR / "history.json"


def load_history():
    """Load report history from disk."""
    global reports_store
    if HISTORY_FILE.exists():
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                reports_store = json.load(f)
        except (json.JSONDecodeError, IOError):
            reports_store = []


def save_history():
    """Save report history to disk."""
    try:
        with open(HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(reports_store, f, indent=2, default=str)
    except IOError:
        pass


def run_crew_task(job_id: str, product_idea: str):
    """Execute the CrewAI pipeline in a background thread."""
    try:
        jobs[job_id]["status"] = "running"

        # Create and run the crew (uses the Groq-backed LLM configured in crew.py)
        crew_instance = MarketResearchCrew()
        result = crew_instance.crew().kickoff(inputs={"product_idea": product_idea})

        # Extract the raw output
        report_text = str(result)

        # Save to report file
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        report_filename = f"report_{timestamp}.md"
        report_path = REPORTS_DIR / report_filename
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(report_text)

        # Store report in history
        report_entry = {
            "id": job_id,
            "product_idea": product_idea,
            "report": report_text,
            "created_at": datetime.now().isoformat(),
            "filename": report_filename,
        }
        reports_store.insert(0, report_entry)
        save_history()

        # Update job status
        jobs[job_id]["status"] = "completed"
        jobs[job_id]["result"] = report_text
        jobs[job_id]["filename"] = report_filename

    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)


# ==================== Schemas ==================== #


class RunRequest(BaseModel):
    product_idea: str


# ==================== Routes ==================== #


@app.get("/")
def root():
    """Simple health/info endpoint (the UI itself is served by the React app)."""
    return {"status": "ok", "service": "AI Market Research Generator API"}


@app.post("/run")
def run_crew(payload: RunRequest):
    """Start the CrewAI pipeline for a given product idea."""
    product_idea = (payload.product_idea or "").strip()
    if not product_idea:
        raise HTTPException(status_code=400, detail="Product idea is required.")

    # Create a unique job ID
    job_id = datetime.now().strftime("%Y%m%d%H%M%S%f")

    jobs[job_id] = {
        "status": "queued",
        "product_idea": product_idea,
        "created_at": datetime.now().isoformat(),
        "result": None,
        "error": None,
    }

    # Run the crew in a background thread so the request returns immediately
    thread = threading.Thread(target=run_crew_task, args=(job_id, product_idea))
    thread.daemon = True
    thread.start()

    return {"status": "started", "job_id": job_id}


@app.get("/status/{job_id}")
def job_status(job_id: str):
    """Check the status of a running job."""
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found.")

    job = jobs[job_id]

    response = {
        "status": job["status"],
        "product_idea": job["product_idea"],
    }

    if job["status"] == "completed":
        response["report"] = job["result"]
        response["filename"] = job.get("filename", "")

    if job["status"] == "failed":
        response["error"] = job.get("error", "Unknown error occurred.")

    return response


@app.get("/history")
def get_history():
    """Return past reports (summaries only)."""
    summaries = [
        {
            "id": r["id"],
            "product_idea": r["product_idea"],
            "created_at": r["created_at"],
        }
        for r in reports_store[:20]  # Last 20 reports
    ]
    return {"reports": summaries}


@app.get("/report/{report_id}")
def get_report(report_id: str):
    """Get a specific report by ID."""
    for r in reports_store:
        if r["id"] == report_id:
            return {"status": "success", "report": r}
    raise HTTPException(status_code=404, detail="Report not found.")


@app.get("/download/{report_id}")
def download_report(report_id: str):
    """Download a report as a .md file."""
    for r in reports_store:
        if r["id"] == report_id:
            filename = r.get("filename", f"report_{report_id}.md")
            filepath = REPORTS_DIR / filename
            if not filepath.exists():
                # Recreate a temp file from the stored report text
                filepath = REPORTS_DIR / f"report_{report_id}.md"
                with open(filepath, "w", encoding="utf-8") as f:
                    f.write(r["report"])
            return FileResponse(filepath, filename=filename, media_type="text/markdown")

    raise HTTPException(status_code=404, detail="Report not found.")


# ==================== Startup ==================== #


@app.on_event("startup")
def on_startup():
    load_history()


# ==================== Main ==================== #

if __name__ == "__main__":
    import uvicorn

    # Render (and most PaaS hosts) inject the port to bind via $PORT.
    # Falls back to 8000 for local development.
    port = int(os.getenv("PORT", "8000"))
    # Only enable autoreload for local development, not in production.
    reload_enabled = os.getenv("ENV", "development").lower() != "production"

    print("\n>>> AI Market Research Generator API is running!")
    print(f"    API docs available at http://localhost:{port}/docs\n")
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=reload_enabled)
