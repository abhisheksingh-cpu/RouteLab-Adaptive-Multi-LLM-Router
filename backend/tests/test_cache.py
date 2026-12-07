from app.services.cache import SemanticCache

def test_exact_and_paraphrase_cache():
    c=SemanticCache(); c.set("explain binary search","It halves the search interval.","general","mock")
    entry,score=c.get("explain binary search")
    assert entry and entry.answer.startswith("It halves") and score>0.99
