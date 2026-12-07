import json, os
from app.core.config import settings

DEFAULT_BENCHMARKS={
 "general":{"mock":0.50,"openai":0.82,"gemini":0.80,"claude":0.81,"groq":0.76},
 "factual":{"mock":0.40,"openai":0.82,"gemini":0.84,"claude":0.80,"groq":0.76},
 "reasoning":{"mock":0.40,"openai":0.88,"gemini":0.83,"claude":0.86,"groq":0.75},
 "code":{"mock":0.40,"openai":0.86,"gemini":0.80,"claude":0.88,"groq":0.78},
 "creative":{"mock":0.45,"openai":0.82,"gemini":0.80,"claude":0.85,"groq":0.75},
 "structured":{"mock":0.40,"openai":0.84,"gemini":0.82,"claude":0.81,"groq":0.75}}
# Cost and latency are illustrative priors only; measured values belong in evaluation/benchmarks.json.
COST={"mock":0,"groq":0.0002,"gemini":0.0003,"openai":0.001,"claude":0.0012}
LATENCY={"mock":1,"groq":500,"gemini":650,"openai":800,"claude":900}

class ModelRouter:
    def __init__(self):
        path=os.path.join(os.path.dirname(__file__),"../../../evaluation/benchmarks.json")
        try:
            with open(os.path.abspath(path)) as f: self.scores=json.load(f)
        except Exception: self.scores=DEFAULT_BENCHMARKS
    def choose(self,category,available,force=None):
        if force:
            if force not in available: raise ValueError(f"Provider '{force}' is unavailable or not configured")
            return force
        candidates=[p for p in available if p in self.scores.get(category,{})]
        if not candidates: candidates=[p for p in available if p!="mock"] or available
        # Maximize quality while penalizing estimated cost and latency; all weights explicit.
        def utility(p):
            quality=self.scores.get(category,{}).get(p,0.5)
            cost=COST.get(p,0.001); latency=LATENCY.get(p,1000)
            return quality - min(cost/settings.max_query_cost_usd,1)*0.08 - min(latency/3000,1)*0.04
        return max(candidates,key=utility)
