import pytest
from app.agents.evidence import SQLAgent

@pytest.mark.asyncio
async def test_sql_agent_rejects_mutations():
    result=await SQLAgent().run("```sql\nDROP TABLE users\n```")
    assert "rejected" in result.content.lower()
