"""
Leadstagram Pro — Database Models (Stub)
"""

from datetime import datetime
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class User:
    """User model — stub for future SQLAlchemy/ORM integration"""
    id: Optional[int] = None
    email: str = ""
    password_hash: str = ""
    name: str = ""
    plan: str = "free"
    is_active: bool = True
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)


@dataclass
class Plan:
    """Plan model — defines feature access and limits"""
    id: Optional[int] = None
    name: str = "free"
    display_name: str = "Plan Gratuito"
    features: dict = field(default_factory=lambda: {
        "scraping": True,
        "messaging": False,
        "export": False,
        "templates": True,
        "aiMessages": False,
        "batchScrape": False,
    })
    limits: dict = field(default_factory=lambda: {
        "actionsPerDay": 50,
        "dmsPerDay": 10,
        "followersPerScrape": 100,
    })
    price_monthly: float = 0.0
    is_active: bool = True


# Predefined Plans
PLANS = {
    "free": Plan(
        name="free",
        display_name="Plan Gratuito",
        features={"scraping": True, "messaging": False, "export": False, "templates": True, "aiMessages": False, "batchScrape": False},
        limits={"actionsPerDay": 50, "dmsPerDay": 10, "followersPerScrape": 100},
        price_monthly=0.0,
    ),
    "pro": Plan(
        name="pro",
        display_name="Plan Pro",
        features={"scraping": True, "messaging": True, "export": True, "templates": True, "aiMessages": False, "batchScrape": True},
        limits={"actionsPerDay": 300, "dmsPerDay": 50, "followersPerScrape": 1000},
        price_monthly=29.99,
    ),
    "enterprise": Plan(
        name="enterprise",
        display_name="Plan Enterprise",
        features={"scraping": True, "messaging": True, "export": True, "templates": True, "aiMessages": True, "batchScrape": True},
        limits={"actionsPerDay": 999, "dmsPerDay": 200, "followersPerScrape": 5000},
        price_monthly=99.99,
    ),
    "developer": Plan(
        name="developer",
        display_name="Modo Desarrollador",
        features={"scraping": True, "messaging": True, "export": True, "templates": True, "aiMessages": False, "batchScrape": True},
        limits={"actionsPerDay": 999, "dmsPerDay": 999, "followersPerScrape": 500},
        price_monthly=0.0,
    ),
}


