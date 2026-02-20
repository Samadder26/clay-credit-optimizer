import os
import json
import time
from anthropic import Anthropic, RateLimitError, APIStatusError

client = Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

tools = [{
    "name": "record_enrichment_analysis",
    "description": "Records structured analysis of credit enrichment data",
    "input_schema": {
        "type": "object",
        "properties": {
            "provider_name": {"type": "string"},
            "optimization_score": {"type": "number", "description": "Score 0-100"},
            "recommendations": {"type": "array", "items": {"type": "string"}},
            "estimated_monthly_savings": {"type": "number"},
            "waterfall_position_suggestion": {"type": "integer"},
        },
        "required": ["provider_name", "optimization_score", "recommendations", "estimated_monthly_savings"]
    }
}]

def analyze_provider(provider_data: dict) -> dict:
    response = call_claude_with_retry([{
        "role": "user",
        "content": f"Analyze this Clay provider's performance and suggest optimizations: {json.dumps(provider_data)}"
    }], tools=tools)
    for block in response.content:
        if block.type == "tool_use":
            return block.input
    return {"error": "No structured response generated"}

def call_claude_with_retry(messages, tools=None, max_retries=3):
    for attempt in range(max_retries):
        try:
            kwargs = {
                "model": "claude-sonnet-4-20250514",
                "max_tokens": 1024,
                "messages": messages,
            }
            if tools:
                kwargs["tools"] = tools
                kwargs["tool_choice"] = {"type": "tool", "name": tools[0]["name"]}
            return client.messages.create(**kwargs)
        except RateLimitError:
            wait_time = 2 ** attempt * 10
            print(f"Rate limited. Waiting {wait_time}s... (attempt {attempt+1})")
            time.sleep(wait_time)
        except APIStatusError as e:
            if e.status_code == 529:  # Anthropic overloaded
                time.sleep(30)
            else:
                raise
    raise Exception("Max retries exceeded")
