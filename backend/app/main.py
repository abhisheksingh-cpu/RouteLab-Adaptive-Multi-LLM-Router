import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.models import QueryRequest, QueryResponse, HealthResponse
from app.services.orchestrator import Orchestrator
from app.core.auth import register_user, authenticate_user, create_session, current_user
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO,format="%(asctime)s %(levelname)s %(name)s %(message)s")
engine=Orchestrator()

class AuthPayload(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)
@asynccontextmanager
async def lifespan(app:FastAPI):
    if os.getenv("ENVIRONMENT", "development").lower() == "production" and not os.getenv("AUTH_SECRET_KEY"):
        raise RuntimeError("AUTH_SECRET_KEY must be configured in production.")
    logging.getLogger("router").info("Starting %s",settings.app_name)
    yield
app=FastAPI(title=settings.app_name,version="1.0.0",description="Two-stage adaptive multi-LLM query routing and evaluation system",lifespan=lifespan)
cors_origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware,allow_origins=cors_origins,allow_credentials=True,allow_methods=["*"],allow_headers=["*"])

@app.get("/health",response_model=HealthResponse)
async def health(): return {"status":"ok","app":settings.app_name,"configured_providers":engine.available()}

@app.post("/api/auth/register")
async def register(payload: AuthPayload):
    user = register_user(payload.email, payload.password)
    return create_session(user)

@app.post("/api/auth/login")
async def login(payload: AuthPayload):
    user = authenticate_user(payload.email, payload.password)
    return create_session(user)

@app.get("/api/auth/me")
async def me(user: dict = Depends(current_user)):
    return {"id": user["id"], "email": user["email"]}

@app.post("/api/query",response_model=QueryResponse)
async def query(req:QueryRequest, user: dict = Depends(current_user)):
    try: return await engine.run(req.query,req.use_tools,req.force_model,req.bypass_cache)
    except ValueError as e: raise HTTPException(status_code=400,detail=str(e))
    except Exception as e:
        logging.exception("Query failed")
        raise HTTPException(status_code=500,detail="Query processing failed. Check backend logs for the trace ID.")

@app.get("/api/metrics")
async def metrics(user: dict = Depends(current_user)): return {"cache":engine.cache.stats(),"available_providers":engine.available(),"routing_categories":["general","factual","reasoning","code","creative","structured"]}

@app.get("/")
async def root(): return {"name":settings.app_name,"docs":"/docs","health":"/health"}
