import httpx
from app.providers.base import Generation
from app.core.config import settings

class OpenAICompatibleProvider:
    def __init__(self, name: str, api_key: str, model: str, base_url: str):
        self.name, self.api_key, self.model, self.base_url = name, api_key, model, base_url
    async def generate(self, prompt: str, system: str = "") -> Generation:
        if not self.api_key: raise RuntimeError(f"{self.name} API key is not configured")
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        body = {"model": self.model, "messages": ([{"role":"system","content":system}] if system else []) + [{"role":"user","content":prompt}], "temperature": 0.2}
        async with httpx.AsyncClient(timeout=settings.request_timeout_seconds) as client:
            r = await client.post(self.base_url, headers=headers, json=body); r.raise_for_status(); data = r.json()
        usage = data.get("usage", {})
        return Generation(data["choices"][0]["message"]["content"], self.model, usage.get("prompt_tokens",0), usage.get("completion_tokens",0))

class AnthropicProvider:
    name = "claude"
    def __init__(self): self.model = settings.anthropic_model
    async def generate(self, prompt: str, system: str = "") -> Generation:
        if not settings.anthropic_api_key: raise RuntimeError("Claude API key is not configured")
        headers = {"x-api-key": settings.anthropic_api_key, "anthropic-version":"2023-06-01", "content-type":"application/json"}
        body = {"model":self.model,"max_tokens":1200,"system":system,"messages":[{"role":"user","content":prompt}]}
        async with httpx.AsyncClient(timeout=settings.request_timeout_seconds) as client:
            r=await client.post("https://api.anthropic.com/v1/messages",headers=headers,json=body); r.raise_for_status(); data=r.json()
        return Generation("".join(x.get("text","") for x in data.get("content",[])),self.model,data.get("usage",{}).get("input_tokens",0),data.get("usage",{}).get("output_tokens",0))

class GeminiProvider:
    name = "gemini"
    def __init__(self): self.model=settings.gemini_model
    async def generate(self, prompt: str, system: str = "") -> Generation:
        if not settings.gemini_api_key:
            raise RuntimeError("Gemini API key is not configured")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"

        headers = {
            "x-goog-api-key": settings.gemini_api_key,
            "Content-Type": "application/json"
        }

        body = {
            "systemInstruction": {
                "parts": [{"text": system or "You are a helpful assistant."}]
            },
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2}
        }

        async with httpx.AsyncClient(timeout=settings.request_timeout_seconds) as client:
            response = await client.post(url, headers=headers, json=body)
            response.raise_for_status()
            data = response.json()

            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return Generation(text, self.model)

class MockProvider:
    name="mock"
    async def generate(self,prompt:str,system:str="")->Generation:
        # Deterministic local mode makes the full workflow demonstrable without API spend.
        answer=("Local demonstration mode is active.\n\n" + prompt[:1400] + "\n\n" + "To obtain a model-generated answer, configure at least one provider API key in backend/.env. The routing, orchestration, caching, tracing, and evaluation paths are operational independently of live provider credentials.")
        return Generation(answer,"mock-local",0,0,0.0)

def build_providers():
    return {
        "openai": OpenAICompatibleProvider("openai",settings.openai_api_key,settings.openai_model,"https://api.openai.com/v1/chat/completions"),
        "groq": OpenAICompatibleProvider("groq",settings.groq_api_key,settings.groq_model,"https://api.groq.com/openai/v1/chat/completions"),
        "claude": AnthropicProvider(), "gemini": GeminiProvider(), "mock": MockProvider()
    }
