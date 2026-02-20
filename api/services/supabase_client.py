import os
from dotenv import load_dotenv

load_dotenv()

url = os.environ.get("SUPABASE_URL", "")
key = os.environ.get("SUPABASE_KEY", "")

supabase = None

if url and key:
    try:
        from supabase import create_client, Client
        supabase: Client = create_client(url, key)
        print(f"Supabase connected to {url}")
    except Exception as e:
        print(f"Supabase connection failed: {e}")
else:
    print("WARNING: SUPABASE_URL or SUPABASE_KEY not set")
