"""Small evaluation harness. Uses a configured API provider through /api/query.
For rigorous research, grade answers against a human-reviewed rubric and record repeated runs.
"""
import json, os, statistics, time
from pathlib import Path
import httpx
BASE=os.getenv('ROUTER_URL','http://localhost:8000')
CASES=[json.loads(x) for x in Path(__file__).with_name('queries.jsonl').read_text().splitlines() if x.strip()]
def main():
    rows=[]
    with httpx.Client(timeout=90) as client:
        for case in CASES:
            t=time.perf_counter(); r=client.post(BASE+'/api/query',json={'query':case['query'],'bypass_cache':True}); r.raise_for_status(); d=r.json()
            rows.append({'id':case['id'],'category':case['category'],'selected_model':d['selected_model'],'latency_ms':d['latency_ms'],'cost_usd':d['estimated_cost_usd'],'answer':d['answer']})
    out=Path(__file__).with_name('results.json');out.write_text(json.dumps(rows,indent=2))
    print(f"Saved {len(rows)} runs to {out}")
    print(f"Mean latency: {statistics.mean(x['latency_ms'] for x in rows):.1f} ms")
    print(f"Mean reported cost: ${statistics.mean(x['cost_usd'] for x in rows):.6f}")
    print('Note: this harness records outputs and system metrics; it does not claim answer accuracy without human/rubric grading.')
if __name__=='__main__':main()
