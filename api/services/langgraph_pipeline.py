import os
import json
from typing_extensions import TypedDict
from langgraph.graph import StateGraph, START, END
from anthropic import Anthropic

client = Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

class PipelineState(TypedDict):
    usage_data: dict
    analysis: dict
    recommendations: list
    formatted_output: dict

def analyze_usage(state: PipelineState) -> dict:
    """Node 1: Crunch the numbers from raw enrichment logs."""
    usage = state["usage_data"]
    total_credits = sum(item.get("credits_used", 0) for item in usage.get("logs", []))
    total_records = sum(item.get("records_processed", 0) for item in usage.get("logs", []))
    total_matches = sum(item.get("records_matched", 0) for item in usage.get("logs", []))
    overall_hit_rate = total_matches / total_records if total_records > 0 else 0

    provider_stats = {}
    for log in usage.get("logs", []):
        name = log["provider_name"]
        if name not in provider_stats:
            provider_stats[name] = {"credits": 0, "processed": 0, "matched": 0}
        provider_stats[name]["credits"] += log.get("credits_used", 0)
        provider_stats[name]["processed"] += log.get("records_processed", 0)
        provider_stats[name]["matched"] += log.get("records_matched", 0)

    for name, stats in provider_stats.items():
        stats["hit_rate"] = round(stats["matched"] / max(stats["processed"], 1), 4)
        stats["cost_per_match"] = round(stats["credits"] / max(stats["matched"], 1), 2)

    return {"analysis": {
        "total_credits_used": total_credits,
        "total_records_processed": total_records,
        "overall_hit_rate": round(overall_hit_rate, 4),
        "provider_breakdown": provider_stats,
        "highest_cost_provider": max(provider_stats, key=lambda x: provider_stats[x]["credits"]) if provider_stats else None,
    }}

_RECOMMENDATION_TOOL = {
    "name": "save_recommendations",
    "description": "Save the structured optimization recommendations.",
    "input_schema": {
        "type": "object",
        "properties": {
            "recommendations": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title":                 {"type": "string"},
                        "description":           {"type": "string"},
                        "estimated_savings_pct": {"type": "number"},
                        "priority":              {"type": "string", "enum": ["high", "medium", "low"]},
                        "action":                {"type": "string"},
                    },
                    "required": ["title", "description", "estimated_savings_pct", "priority", "action"],
                },
            }
        },
        "required": ["recommendations"],
    },
}


def _parse_recommendations(raw: str) -> list:
    """Try three increasingly lenient strategies to extract a JSON array from raw text."""
    import re

    # Strategy 1: full response is valid JSON
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return parsed
        if isinstance(parsed, dict) and "recommendations" in parsed:
            return parsed["recommendations"]
    except json.JSONDecodeError:
        pass

    # Strategy 2: pull the first [...] block out with regex
    match = re.search(r"\[.*\]", raw, re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group())
            if isinstance(parsed, list):
                return parsed
        except json.JSONDecodeError:
            pass

    # Strategy 3: strip markdown fences and retry
    stripped = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.DOTALL)
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, list):
            return parsed
        if isinstance(parsed, dict) and "recommendations" in parsed:
            return parsed["recommendations"]
    except json.JSONDecodeError:
        pass

    return []


def generate_recommendations(state: PipelineState) -> dict:
    """Node 2: Call Claude via tool_use to guarantee structured JSON output.

    Falls back to regex text extraction if the tool_use block is missing.
    """
    analysis = state["analysis"]
    prompt = (
        "You are a Clay credit optimization expert. Analyze this enrichment usage data "
        "and call the save_recommendations tool with specific, actionable recommendations "
        "to reduce credit spend while maintaining data quality.\n\n"
        f"Usage Analysis:\n{json.dumps(analysis, indent=2)}"
    )

    response = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1024,
        tools=[_RECOMMENDATION_TOOL],
        tool_choice={"type": "tool", "name": "save_recommendations"},
        messages=[{"role": "user", "content": prompt}],
    )

    print("\n[langgraph] stop_reason:", response.stop_reason)
    print("[langgraph] content block types:", [b.type for b in response.content])

    # Primary: extract from tool_use block
    for block in response.content:
        if block.type == "tool_use" and block.name == "save_recommendations":
            recs = block.input.get("recommendations", [])
            print(f"[langgraph] tool_use: extracted {len(recs)} recommendations.")
            return {"recommendations": recs}

    # Fallback: parse any text block
    for block in response.content:
        if block.type == "text":
            raw = block.text
            print("[langgraph] text fallback. Raw response:\n", raw)
            recs = _parse_recommendations(raw)
            if recs:
                print(f"[langgraph] text parse: extracted {len(recs)} recommendations.")
                return {"recommendations": recs}

    print("[langgraph] WARNING: no recommendations could be extracted.")
    return {"recommendations": []}

def format_output(state: PipelineState) -> dict:
    """Node 3: Assemble the final API response."""
    return {"formatted_output": {
        "summary": {
            "total_credits": state["analysis"]["total_credits_used"],
            "total_records": state["analysis"]["total_records_processed"],
            "hit_rate": state["analysis"]["overall_hit_rate"],
            "provider_count": len(state["analysis"]["provider_breakdown"]),
        },
        "analysis": state["analysis"],
        "recommendations": state["recommendations"],
        "meta": {"pipeline": "credit_optimizer_v1",
                 "nodes_executed": ["analyze_usage", "generate_recommendations", "format_output"]},
    }}

def build_pipeline():
    graph = StateGraph(PipelineState)
    graph.add_node("analyze_usage", analyze_usage)
    graph.add_node("generate_recommendations", generate_recommendations)
    graph.add_node("format_output", format_output)
    graph.add_edge(START, "analyze_usage")
    graph.add_edge("analyze_usage", "generate_recommendations")
    graph.add_edge("generate_recommendations", "format_output")
    graph.add_edge("format_output", END)
    return graph.compile()

pipeline = build_pipeline()

def run_optimization(usage_data: dict) -> dict:
    result = pipeline.invoke({
        "usage_data": usage_data,
        "analysis": {},
        "recommendations": [],
        "formatted_output": {},
    })
    return result["formatted_output"]
