import asyncio

from app.core.config import settings
from app.providers.base import Generation
from app.services.orchestrator import Orchestrator


def test_provider_fallback_is_not_cached(monkeypatch):
    class FailingProvider:
        async def generate(self, prompt, system=""):
            raise RuntimeError("Simulated provider failure")

    class FakeMockProvider:
        async def generate(self, prompt, system=""):
            return Generation("Local fallback response for testing.", "mock-local")

    router = Orchestrator()
    router.providers["gemini"] = FailingProvider()
    router.providers["mock"] = FakeMockProvider()

    monkeypatch.setattr(router, "available", lambda: ["gemini", "mock"])
    monkeypatch.setattr(settings, "max_retries", 0)

    query = "Explain database indexing for this regression test."

    result = asyncio.run(
        router.run(
            query,
            use_tools=False,
            force_model="gemini",
            bypass_cache=True
        )
    )

    assert result["fallback_used"] is True
    assert result["selected_model"] == "mock"
    assert result["answer"] == "Local fallback response for testing."
    assert router.cache.get(query)[0] is None
