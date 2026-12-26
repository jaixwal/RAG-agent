import requests
from pathlib import Path
import json
import pandas as pd
import joblib

def create_embedding(text_list, batch_size=32):
    # https://github.com/ollama/ollama/blob/main/docs/api.md#generate-embeddings
    # Process in batches to avoid Ollama EOF error on large inputs
    all_embeddings = []
    for i in range(0, len(text_list), batch_size):
        batch = text_list[i:i + batch_size]
        r = requests.post("http://localhost:11434/api/embed", json={
            "model": "bge-m3",
            "input": batch
        })
        resp = r.json()
        if "embeddings" not in resp:
            raise ValueError(f"Ollama error on batch {i//batch_size}: {resp.get('error', resp)}")
        all_embeddings.extend(resp["embeddings"])
    return all_embeddings


ROOT = Path(__file__).resolve().parent
jsons = sorted((ROOT / "json").glob("*.json"))
if not jsons:
    raise SystemExit("No transcripts found. Run create_chunks.py first.")
my_dicts = []
chunk_id = 0

for json_file in jsons:
    with json_file.open(encoding="utf-8") as f:
        content = json.load(f)
    print(f"Creating Embeddings for {json_file}")
    embeddings = create_embedding([c['text'] for c in content['chunks']])

    for i, chunk in enumerate(content['chunks']):
        chunk['chunk_id'] = chunk_id
        chunk['embedding'] = embeddings[i]
        chunk_id += 1
        my_dicts.append(chunk)
# print(my_dicts)

df = pd.DataFrame.from_records(my_dicts)
joblib.dump(df, ROOT / "embeddings.joblib")
