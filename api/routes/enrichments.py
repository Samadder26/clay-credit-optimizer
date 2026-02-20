from flask import Blueprint, jsonify, request
from services.supabase_client import get_supabase
from utils.mock_data import generate_enrichment_runs

enrichments_bp = Blueprint("enrichments", __name__)


@enrichments_bp.route("/", methods=["GET"])
def list_enrichments():
    """Return enrichment runs with credit usage summary."""
    use_mock = request.args.get("mock", "false").lower() == "true"

    if use_mock:
        data = generate_enrichment_runs()
        return jsonify({"data": data, "source": "mock"})

    try:
        supabase = get_supabase()
        response = supabase.table("enrichment_runs").select("*").order("created_at", desc=True).execute()
        return jsonify({"data": response.data, "source": "supabase"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@enrichments_bp.route("/<run_id>", methods=["GET"])
def get_enrichment(run_id):
    """Return a single enrichment run by ID."""
    try:
        supabase = get_supabase()
        response = supabase.table("enrichment_runs").select("*").eq("id", run_id).single().execute()
        return jsonify({"data": response.data})
    except Exception as e:
        return jsonify({"error": str(e)}), 404


@enrichments_bp.route("/summary", methods=["GET"])
def credit_summary():
    """Return aggregated credit usage stats."""
    use_mock = request.args.get("mock", "false").lower() == "true"

    if use_mock:
        runs = generate_enrichment_runs()
        total_credits = sum(r["credits_used"] for r in runs)
        total_cost = sum(r["cost_usd"] for r in runs)
        return jsonify({
            "total_runs": len(runs),
            "total_credits": total_credits,
            "total_cost_usd": round(total_cost, 2),
            "source": "mock",
        })

    try:
        supabase = get_supabase()
        response = supabase.table("enrichment_runs").select("credits_used, cost_usd").execute()
        rows = response.data
        total_credits = sum(r["credits_used"] for r in rows)
        total_cost = sum(r["cost_usd"] for r in rows)
        return jsonify({
            "total_runs": len(rows),
            "total_credits": total_credits,
            "total_cost_usd": round(total_cost, 2),
            "source": "supabase",
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500
