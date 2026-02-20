import random
from datetime import datetime, timedelta

PROVIDERS = [
    {"name": "Hunter.io",        "category": "email",   "credit_cost": 2,  "avg_hit_rate": 0.78},
    {"name": "Prospeo",          "category": "email",   "credit_cost": 2,  "avg_hit_rate": 0.82},
    {"name": "DropContact",      "category": "email",   "credit_cost": 2,  "avg_hit_rate": 0.75},
    {"name": "Apollo.io",        "category": "email",   "credit_cost": 2,  "avg_hit_rate": 0.85},
    {"name": "Snov.io",          "category": "email",   "credit_cost": 2,  "avg_hit_rate": 0.74},
    {"name": "People Data Labs", "category": "person",  "credit_cost": 5,  "avg_hit_rate": 0.72},
    {"name": "Clearbit",         "category": "company", "credit_cost": 8,  "avg_hit_rate": 0.92},
    {"name": "Datagma",          "category": "phone",   "credit_cost": 25, "avg_hit_rate": 0.58},
    {"name": "Wiza",             "category": "phone",   "credit_cost": 7,  "avg_hit_rate": 0.68},
    {"name": "ContactOut",       "category": "phone",   "credit_cost": 15, "avg_hit_rate": 0.65},
    {"name": "Lusha",            "category": "phone",   "credit_cost": 10, "avg_hit_rate": 0.70},
    {"name": "RocketReach",      "category": "person",  "credit_cost": 6,  "avg_hit_rate": 0.76},
]

PROVIDERS_BY_NAME = {p["name"]: p for p in PROVIDERS}

CATEGORY_TO_TYPES = {
    "email":   ["email_finder", "email_verification"],
    "phone":   ["phone_lookup"],
    "person":  ["person_enrichment"],
    "company": ["company_enrichment", "tech_stack_lookup"],
}

# ---------------------------------------------------------------------------
# Workflow definitions
# ---------------------------------------------------------------------------

WORKFLOWS = {
    "Outbound Lead Enrichment": {
        "provider_names": [
            "Hunter.io", "Prospeo", "DropContact", "Apollo.io",
            "Snov.io", "People Data Labs", "RocketReach", "Clearbit",
        ],
        # Highest volume, moderate hit rates — targets ~45K total credits
        "volume_range": (30, 300),
        "hit_rate_offset": 0.0,
        "status_weights": [65, 20, 15],   # completed, partial, failed
    },
    "Inbound Lead Scoring": {
        "provider_names": [
            "Clearbit", "People Data Labs", "RocketReach", "Apollo.io",
            "Hunter.io", "Lusha", "Datagma", "Wiza",
        ],
        # Medium volume, high hit rates (curated inbound data) — targets ~28K total credits
        "volume_range": (10, 80),
        "hit_rate_offset": 0.08,
        "status_weights": [80, 12, 8],
    },
    "Account Research Pipeline": {
        "provider_names": [p["name"] for p in PROVIDERS],   # all 12
        # Low volume, mixed hit rates, most expensive per record — targets ~52K total credits
        "volume_range": (30, 165),
        "hit_rate_offset": 0.0,
        "status_weights": [55, 20, 25],
    },
    "Event Attendee Enrichment": {
        "provider_names": [
            "Hunter.io", "Apollo.io", "Lusha", "ContactOut",
            "Wiza", "Snov.io", "Prospeo", "DropContact",
        ],
        # High volume, low hit rates (event data is messy) — targets ~38K total credits
        "volume_range": (30, 165),
        "hit_rate_offset": -0.12,
        "status_weights": [50, 25, 25],
    },
}

WORKFLOW_NAMES = list(WORKFLOWS.keys())

# ---------------------------------------------------------------------------
# Internal generator
# ---------------------------------------------------------------------------

def _generate_workflow_logs(workflow_name: str, num_records: int = 75, id_offset: int = 0) -> list:
    config = WORKFLOWS[workflow_name]
    providers = [PROVIDERS_BY_NAME[n] for n in config["provider_names"]]
    vol_min, vol_max = config["volume_range"]
    hr_offset = config["hit_rate_offset"]
    statuses = ["completed", "partial", "failed"]
    weights = config["status_weights"]

    base_date = datetime.now() - timedelta(days=30)
    logs = []
    for i in range(num_records):
        provider = random.choice(providers)
        records_processed = random.randint(vol_min, vol_max)
        hit_rate = max(0.0, min(1.0, random.gauss(provider["avg_hit_rate"] + hr_offset, 0.08)))
        records_matched = int(records_processed * hit_rate)
        credits_used = records_processed * provider["credit_cost"]
        enrichment_type = random.choice(CATEGORY_TO_TYPES.get(provider["category"], ["person_enrichment"]))

        logs.append({
            "id": id_offset + i + 1,
            "workflow_name": workflow_name,
            "provider_name": provider["name"],
            "enrichment_type": enrichment_type,
            "credits_used": credits_used,
            "records_processed": records_processed,
            "records_matched": records_matched,
            "hit_rate": round(hit_rate, 4),
            "cost_per_match": round(credits_used / max(records_matched, 1) * 0.03, 4),
            "status": random.choices(statuses, weights=weights)[0],
            "created_at": (base_date + timedelta(
                days=random.randint(0, 30),
                hours=random.randint(0, 23),
            )).isoformat(),
        })
    return logs

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def generate_all_logs(per_workflow: int = 75) -> list:
    """Generate per_workflow logs for each of the 4 workflows (default 300 total)."""
    logs = []
    for i, workflow_name in enumerate(WORKFLOW_NAMES):
        logs.extend(_generate_workflow_logs(workflow_name, per_workflow, id_offset=i * per_workflow))
    return logs


def generate_enrichment_logs(workflow_name: str | None = None, num_records: int = 75) -> list:
    """Generate logs for a specific workflow, or all workflows if workflow_name is None."""
    if workflow_name and workflow_name in WORKFLOWS:
        return _generate_workflow_logs(workflow_name, num_records)
    return generate_all_logs(num_records)


def generate_provider_data(workflow_name: str | None = None) -> list:
    """Return provider metadata for a specific workflow, or all providers."""
    if workflow_name and workflow_name in WORKFLOWS:
        providers = [PROVIDERS_BY_NAME[n] for n in WORKFLOWS[workflow_name]["provider_names"]]
    else:
        providers = PROVIDERS
    return [
        {
            "name": p["name"],
            "category": p["category"],
            "credit_cost_per_lookup": p["credit_cost"],
            "avg_hit_rate": p["avg_hit_rate"],
            "is_active": True,
        }
        for p in providers
    ]


def generate_usage_summary(logs: list) -> dict:
    return {
        "logs": logs,
        "period": "last_30_days",
        "total_credits_available": 50000,
        "plan": "Clay Pro",
    }
