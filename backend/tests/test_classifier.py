from app.core.classifier import IntentClassifier

def test_code_intent(): assert IntentClassifier().classify("Debug this Python function").category=="code"
def test_factual_current_needs_tools():
    x=IntentClassifier().classify("What are the latest developments in AI today?")
    assert x.category=="factual" and x.needs_decomposition and "web" in x.evidence_types
def test_simple_query_skips_decomposition(): assert not IntentClassifier().classify("Define a variable").needs_decomposition
