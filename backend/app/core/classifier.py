import re
from dataclasses import dataclass

@dataclass
class Classification:
    category: str
    needs_decomposition: bool
    evidence_types: list[str]
    complexity: float
    reason: str

class IntentClassifier:
    """Fast deterministic Stage-1 classifier; intentionally avoids an LLM call."""
    RULES = {
        "code": (r"\b(code|debug|function|class|python|java|javascript|typescript|sql query|compile|exception|algorithm)\b", 0.86),
        "structured": (r"\b(database|sql|table|rows|records|query the|average|sum|count|group by|join)\b", 0.82),
        "reasoning": (r"\b(prove|derive|why|compare|trade-?off|analyze|reason|step by step|calculate|logic|optimal)\b", 0.78),
        "creative": (r"\b(write|story|poem|brainstorm|name ideas|creative|rewrite|slogan|draft)\b", 0.74),
        "factual": (r"\b(latest|current|today|recent|who is|when did|where is|news|price|weather|source)\b", 0.76),
    }

    def classify(self, query: str) -> Classification:
        q = query.lower()
        hits = [(name, score) for name, (pattern, score) in self.RULES.items() if re.search(pattern, q)]
        category, confidence = max(hits, key=lambda x: x[1]) if hits else ("general", 0.55)
        multi_hop = len(re.findall(r"\b(and|then|also|compare|versus|while|after|before)\b", q)) >= 2
        long_query = len(q.split()) > 45
        asks_current = bool(re.search(r"\b(latest|current|today|recent|news|price)\b", q))
        needs = multi_hop or long_query or (asks_current and category == "factual") or (category == "structured" and len(q.split()) > 18)
        evidence = []
        if category == "structured": evidence.append("sql")
        if asks_current: evidence.append("web")
        if multi_hop or long_query: evidence.append("research")
        complexity = min(1.0, 0.25 + (0.15 if multi_hop else 0) + (0.15 if long_query else 0) + (0.15 if category in {"code", "reasoning", "structured"} else 0))
        reason = f"Detected {category} intent; {'decomposition required' if needs else 'direct path selected'}; confidence={confidence:.2f}."
        return Classification(category, needs, evidence, complexity, reason)
