from pydantic import BaseModel, Field
from typing import Any, Literal

class QueryRequest(BaseModel):
    query: str = Field(min_length=2, max_length=8000)
    use_tools: bool = True
    force_model: str | None = None
    bypass_cache: bool = False

class Evidence(BaseModel):
    agent: str
    content: str
    source: str = "internal"
    confidence: float = 0.5
    latency_ms: float = 0

class QueryResponse(BaseModel):
    request_id: str
    answer: str
    category: str
    selected_model: str
    fallback_used: bool = False
    fallback_reason: str | None = None
    cached: bool = False
    confidence: float = 0.5
    latency_ms: float
    estimated_cost_usd: float = 0
    retries: int = 0
    trace: list[dict[str, Any]] = []
    evidence: list[Evidence] = []

class HealthResponse(BaseModel):
    status: Literal["ok"]
    app: str
    configured_providers: list[str]
