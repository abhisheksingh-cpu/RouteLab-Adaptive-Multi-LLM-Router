import hashlib, math, re, time
from dataclasses import dataclass
from app.core.config import settings

@dataclass
class CacheEntry:
    answer: str; category: str; model: str; created: float; ttl: int

class SemanticCache:
    """Dependency-free semantic cache using hashed token vectors and cosine similarity.
    For production, replace the vectorizer with a versioned embedding model/index.
    """
    def __init__(self): self.entries: dict[str,tuple[str,CacheEntry,dict[str,float]]] = {}
    def _vector(self,text):
        words=re.findall(r"[a-z0-9_]+",text.lower())
        vec={}
        for w in words:
            h=int(hashlib.sha1(w.encode()).hexdigest()[:8],16)%4096
            key=str(h); vec[key]=vec.get(key,0)+1
        norm=math.sqrt(sum(v*v for v in vec.values())) or 1
        return {k:v/norm for k,v in vec.items()}
    def _similarity(self,a,b): return sum(v*b.get(k,0) for k,v in a.items())
    def get(self,query):
        now=time.time(); qv=self._vector(query); best=None; score=0
        for key,(q,entry,vec) in list(self.entries.items()):
            if now-entry.created>entry.ttl: self.entries.pop(key,None); continue
            s=self._similarity(qv,vec)
            if s>score: best=(q,entry); score=s
        if best and score>=settings.semantic_cache_threshold: return best[1],score
        return None,score
    def set(self,query,answer,category,model,ttl=None):
        key=hashlib.sha256(query.encode()).hexdigest()
        self.entries[key]=(query,CacheEntry(answer,category,model,time.time(),ttl or settings.cache_ttl_seconds),self._vector(query))
    def stats(self): return {"entries":len(self.entries)}
