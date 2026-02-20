from flask import Blueprint, jsonify, request
from services.supabase_client import get_supabase
from utils.mock_data import generate_provider_stats

providers_bp = Blueprint("providers", __name__)


@providers_bp.route("/", methods=["GET"])
def list_providers():
    """Return all enrichment providers with credit cost metadata."""
    use_mock = request.args.get("mock", "false").lower() == "true"

    if use_mock:
        data = generate_provider_stats()
        return jsonify({"data": data, "source": "mock"})

    try:
        supabase = get_supabase()
        response = supabase.table("providers").select("*").execute()
        return jsonify({"data": response.data, "source": "supabase"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@providers_bp.route("/<provider_id>/usage", methods=["GET"])
def provider_usage(provider_id):
    """Return credit usage breakdown for a specific provider."""
    try:
        supabase = get_supabase()
        response = (
            supabase.table("enrichment_runs")
            .select("*")
            .eq("provider_id", provider_id)
            .execute()
        )
        rows = response.data
        total_credits = sum(r["credits_used"] for r in rows)
        total_cost = sum(r["cost_usd"] for r in rows)
        return jsonify({
            "provider_id": provider_id,
            "runs": len(rows),
            "total_credits": total_credits,
            "total_cost_usd": round(total_cost, 2),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500
