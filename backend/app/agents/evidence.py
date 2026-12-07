import re, time, sqlite3
from app.models import Evidence
from app.core.config import settings

class ResearchAgent:
    async def run(self, task: str) -> Evidence:
        started=time.perf_counter()
        # Knowledge-base stub is explicit: no fabricated citations or claims of live research.
        return Evidence(agent="research",content="No connected document knowledge base was configured. Research retrieval was skipped; use the web agent for current public sources or connect a corpus for document-grounded retrieval.",source="not_configured",confidence=0.1,latency_ms=(time.perf_counter()-started)*1000)

class WebSearchAgent:
    async def run(self, task: str) -> Evidence:
        started=time.perf_counter()
        if not settings.tavily_api_key:
            return Evidence(agent="web_search",content="Web search is not configured (TAVILY_API_KEY missing). No live facts were retrieved.",source="not_configured",confidence=0.0,latency_ms=(time.perf_counter()-started)*1000)
        import httpx
        async with httpx.AsyncClient(timeout=12) as client:
            r=await client.post("https://api.tavily.com/search",json={"api_key":settings.tavily_api_key,"query":task,"max_results":5,"search_depth":"basic"}); r.raise_for_status(); data=r.json()
        items=data.get("results",[])
        text="\n".join(f"- {x.get('title','Untitled')}: {x.get('content','')} ({x.get('url','')})" for x in items)
        return Evidence(agent="web_search",content=text or "No results found.",source="tavily",confidence=0.75 if items else 0.2,latency_ms=(time.perf_counter()-started)*1000)

class SQLAgent:
    """Runs SELECT-only queries against the project's own read-only demo database."""
    ALLOWED = re.compile(r"^\s*(SELECT|WITH)\b",re.I)
    BLOCKED = re.compile(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|DETACH|PRAGMA|REPLACE)\b",re.I)
    def __init__(self, db_path="./demo_data.db"): self.db_path=db_path
    async def run(self, task: str) -> Evidence:
        started=time.perf_counter()
        # NL-to-SQL generation is deliberately not executed autonomously in this MVP.
        # The agent reports schema and accepts only a safe, validated SELECT in the query text.
        match=re.search(r"```sql\s*(.*?)```",task,re.I|re.S)
        if not match:
            return Evidence(agent="sql",content="SQL agent requires an explicit SQL statement in a ```sql``` block. Natural-language-to-SQL generation is disabled by default for safety.",source="guarded_sql",confidence=0.2,latency_ms=(time.perf_counter()-started)*1000)
        sql=match.group(1).strip()
        if not self.ALLOWED.search(sql) or self.BLOCKED.search(sql) or ";" in sql.rstrip(";"):
            return Evidence(agent="sql",content="Query rejected by the read-only SQL validator.",source="guarded_sql",confidence=0.0,latency_ms=(time.perf_counter()-started)*1000)
        try:
            uri=f"file:{self.db_path}?mode=ro"
            con=sqlite3.connect(uri,uri=True); con.row_factory=sqlite3.Row
            cur=con.execute(sql); rows=[dict(x) for x in cur.fetchmany(50)]; con.close()
            return Evidence(agent="sql",content=str(rows),source="readonly_sqlite",confidence=0.9,latency_ms=(time.perf_counter()-started)*1000)
        except Exception as e:
            return Evidence(agent="sql",content=f"SQL execution failed safely: {e}",source="readonly_sqlite",confidence=0.0,latency_ms=(time.perf_counter()-started)*1000)
