from flask import Blueprint, jsonify, request
from services.langgraph_pipeline import run_pipeline
from utils.mock_data import generate_enrichment_runs, generate_provider_stats

recommendations_bp = Blueprint("recommendations", __name__)


@recommendations_bp.route("/", methods=["POST"])
def generate_recommendations():
    """
    Run the LangGraph pipeline to produce AI recommendations.

    Body (JSON):
        {
            "mock": true,          # use mock data instead of Supabase
            "context": "optional extra context string"
        }
    """
    body = request.get_json(silent=True) or {}
    use_mock = body.get("mock", False)
    extra_context = body.get("context", "")

    if use_mock:
        enrichment_data = generate_enrichment_runs()
        provider_data = generate_provider_stats()
    else:
        # Fetch live data — pipeline will query Supabase internally
        enrichment_data = None
        provider_data = None

    try:
        result = run_pipeline(
            enrichment_data=enrichment_data,
            provider_data=provider_data,
            extra_context=extra_context,
        )
        return jsonify({"recommendations": result})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@recommendations_bp.route("/latest", methods=["GET"])
def latest_recommendations():
    """Return the most recently cached recommendations from Supabase."""
    from services.supabase_client import get_supabase

    try:
        supabase = get_supabase()
        response = (
            supabase.table("recommendations")
            .select("*")
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if response.data:
            return jsonify({"data": response.data[0]})
        return jsonify({"data": None, "message": "No recommendations found"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500
