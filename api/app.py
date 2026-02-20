import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app, resources={
    r"/api/*": {
        "origins": ["http://localhost:5173"],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"],
    }
})

from services.supabase_client import supabase
from services.langgraph_pipeline import run_optimization
from utils.mock_data import (
    generate_provider_data,
    generate_usage_summary,
    generate_all_logs,
    WORKFLOWS,
    WORKFLOW_NAMES,
)


def db_unavailable():
    """Return a 503 response when Supabase is not configured."""
    return jsonify({"error": "Database not configured — set SUPABASE_URL and SUPABASE_KEY"}), 503


@app.route("/api/health")
def health():
    return jsonify({"status": "healthy", "db": supabase is not None})


@app.route("/api/workflows")
def get_workflows():
    """Return distinct workflow names from the database, falling back to the hardcoded list."""
    if supabase is None:
        return jsonify({"data": WORKFLOW_NAMES})

    data = supabase.table("enrichment_logs").select("workflow_name").execute()
    workflows = list(set(row["workflow_name"] for row in data.data if row.get("workflow_name")))
    workflows.sort()
    if not workflows:
        workflows = WORKFLOW_NAMES  # fallback when DB is not yet seeded
    return jsonify({"data": workflows})


@app.route("/api/providers")
def get_providers():
    """Return providers, optionally filtered to those used by a specific workflow."""
    if supabase is None:
        return db_unavailable()

    workflow = request.args.get("workflow")
    query = supabase.table("providers").select("*")
    if workflow and workflow in WORKFLOWS:
        provider_names = WORKFLOWS[workflow]["provider_names"]
        query = query.in_("name", provider_names)
    data = query.execute()
    return jsonify({"data": data.data})


@app.route("/api/enrichments")
def get_enrichments():
    """Return enrichment logs, optionally filtered by workflow_name."""
    if supabase is None:
        return db_unavailable()

    workflow = request.args.get("workflow")
    query = supabase.table("enrichment_logs").select("*").order("created_at", desc=True)
    if workflow:
        query = query.eq("workflow_name", workflow)
    data = query.limit(300).execute()
    return jsonify({"data": data.data})


@app.route("/api/seed", methods=["POST"])
def seed_data():
    """Delete existing logs and seed all 4 workflows (300 total logs)."""
    if supabase is None:
        return db_unavailable()

    # Clear old enrichment logs
    supabase.table("enrichment_logs").delete().gte("created_at", "2000-01-01").execute()

    # Upsert all 12 providers
    providers = generate_provider_data()
    for p in providers:
        supabase.table("providers").upsert(p, on_conflict="name").execute()

    # Insert 75 logs × 4 workflows
    logs = generate_all_logs(per_workflow=75)
    for log in logs:
        log.pop("id", None)
        supabase.table("enrichment_logs").insert(log).execute()

    return jsonify({
        "message": f"Seeded {len(providers)} providers and {len(logs)} logs across {len(WORKFLOW_NAMES)} workflows",
        "workflows": WORKFLOW_NAMES,
    })


@app.route("/api/optimize", methods=["POST"])
def optimize():
    """Run the LangGraph optimization pipeline, optionally scoped to one workflow."""
    if supabase is None:
        return db_unavailable()

    body = request.get_json(silent=True) or {}
    workflow_name = body.get("workflow_name")

    query = supabase.table("enrichment_logs").select("*")
    if workflow_name:
        query = query.eq("workflow_name", workflow_name)
    data = query.execute()

    usage_summary = generate_usage_summary(data.data)
    if workflow_name:
        usage_summary["workflow_name"] = workflow_name

    result = run_optimization(usage_summary)
    return jsonify(result)


@app.route("/api/waterfall", methods=["GET"])
def get_waterfall():
    if supabase is None:
        return db_unavailable()

    data = supabase.table("waterfall_configs").select("*").execute()
    return jsonify({"data": data.data})


@app.route("/api/waterfall", methods=["PUT"])
def update_waterfall():
    if supabase is None:
        return db_unavailable()

    body = request.get_json()
    data = (
        supabase.table("waterfall_configs")
        .update({"provider_order": body["provider_order"]})
        .eq("id", body["id"])
        .execute()
    )
    return jsonify({"data": data.data})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    app.run(debug=True, host="0.0.0.0", port=port)
