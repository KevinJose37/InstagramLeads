"""
Leadstagram Pro — Backend API (Stub)

FastAPI application with authentication endpoints.
Currently in stub mode — not connected to the extension.
"""

from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from datetime import datetime

from config import settings
from routes.auth import router as auth_router
from routes.users import router as users_router

app = FastAPI(
    title="Leadstagram Pro API",
    description="API backend para Leadstagram Pro — Generación de leads en Instagram",
    version="1.0.0",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(auth_router, prefix="/api", tags=["Auth"])
app.include_router(users_router, prefix="/api", tags=["Users"])


@app.get("/")
async def root():
    return {
        "name": "Leadstagram Pro API",
        "version": "1.0.0",
        "status": "stub",
        "message": "Backend en modo stub. No conectado a la extensión."
    }


@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}


