"""
Leadstagram Pro — Auth Routes
"""

from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel, EmailStr
from datetime import datetime, timedelta
import jwt

from config import settings
from middleware.jwt_auth import get_current_user

router = APIRouter()


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    success: bool
    token: str
    user: dict


class TokenValidation(BaseModel):
    valid: bool
    plan: str
    email: str


@router.post("/login", response_model=LoginResponse)
async def login(request: LoginRequest):
    """
    Stub login endpoint.
    In production, validate against database.
    """
    # STUB: Accept any credentials
    payload = {
        "email": request.email,
        "plan": "developer",
        "exp": datetime.utcnow() + timedelta(hours=settings.JWT_EXPIRATION_HOURS),
        "iat": datetime.utcnow(),
    }

    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

    return LoginResponse(
        success=True,
        token=token,
        user={
            "email": request.email,
            "plan": "developer",
            "name": "Developer User",
        }
    )


@router.get("/validate-token", response_model=TokenValidation)
async def validate_token(user: dict = Depends(get_current_user)):
    """
    Validates the provided JWT token.
    """
    return TokenValidation(
        valid=True,
        plan=user.get("plan", "free"),
        email=user.get("email", "")
    )


