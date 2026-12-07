from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "Adaptive Multi-LLM Router"
    database_url: str = "sqlite+aiosqlite:///./router.db"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-haiku-latest"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    tavily_api_key: str = ""
    default_model: str = "mock"
    max_retries: int = 1
    request_timeout_seconds: float = 25
    max_query_cost_usd: float = 0.05
    cache_ttl_seconds: int = 3600
    semantic_cache_threshold: float = 0.90
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

settings = Settings()
