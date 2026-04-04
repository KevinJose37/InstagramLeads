"""
Leadstagram Pro — User Routes
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Dict, Any

from middleware.jwt_auth import get_current_user

router = APIRouter()


class UserPlanResponse(BaseModel):
    plan: str
    features: Dict[str, Any]
    limits: Dict[str, Any]


@router.get("/get-user-plan", response_model=UserPlanResponse)
async def get_user_plan(user: dict = Depends(get_current_user)):
    """
    Returns the user's plan and feature access.
    Stub: returns full developer plan.
    """
    return UserPlanResponse(
        plan="developer",
        features={
            "scraping": True,
            "messaging": True,
            "export": True,
            "templates": True,
            "aiMessages": False,
            "batchScrape": True,
            "unlimitedFollowers": False,
        },
        limits={
            "actionsPerDay": 999,
            "dmsPerDay": 999,
            "followersPerScrape": 500,
        }
    )


