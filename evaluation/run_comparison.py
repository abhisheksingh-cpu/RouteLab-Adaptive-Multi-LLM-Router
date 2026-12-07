"""Collect fixed-model, adaptive, and per-model outputs for the proposal's evaluation.
The per-model sweep enables an oracle upper bound after blinded rubric grading.
"""
import json, os, statistics
from pathlib import Path
import httpx
BASE=os.getenv('ROUTER_URL','http://localhost:8000')
FIXED=os.getenv('FIXED_MODEL','mock')
CASES=[json.loads(x) for x in Path(__file__).with_name('queries.jsonl').read_text().splitlines() if x.strip()]
def main():
    rows=[]
    with httpx.Client(timeout=120) as client:
        available=client.get(BASE+'/health').json()['configured_providers']
        for case in CASES:
            row={'id':case['id'],'category':case['category'],'query':case['query'],'expected':case['expected'],'conditions':{}}
            for condition,model in [('fixed_model',FIXED),('adaptive',None)]:
                payload={'query':case['query'],'bypass_cache':True}
                if model: payload['force_model']=model
                response=client.post(BASE+'/api/query',json=payload); response.raise_for_status(); d=response.json()
                row['conditions'][condition]={'model':d['selected_model'],'answer':d['answer'],'latency_ms':d['latency_ms'],'cost_usd':d['estimated_cost_usd']}
            row['per_model_sweep']={}
            for model in available:
                response=client.post(BASE+'/api/query',json={'query':case['query'],'force_model':model,'bypass_cache':True})
                response.raise_for_status(); d=response.json()
                row['per_model_sweep'][model]={'answer':d['answer'],'latency_ms':d['latency_ms'],'cost_usd':d['estimated_cost_usd']}
            rows.append(row)
    output=Path(__file__).with_name('comparison_results.json'); output.write_text(json.dumps(rows,indent=2))
    adaptive=[x['conditions']['adaptive']['latency_ms'] for x in rows]
    fixed=[x['conditions']['fixed_model']['latency_ms'] for x in rows]
    print(f"Saved comparison data for {len(rows)} prompts to {output}")
    print(f"Mean latency — adaptive: {statistics.mean(adaptive):.1f} ms | fixed({FIXED}): {statistics.mean(fixed):.1f} ms")
    print("Oracle upper bound: grade per_model_sweep answers with the same rubric, then select the highest-scoring model per prompt.")
    print("No answer-quality improvement is claimed until the outputs are graded.")
if __name__=='__main__': main()
