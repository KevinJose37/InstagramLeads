"""
Leadstagram Pro — Database Connection (Stub)
"""

# Future: Replace with SQLAlchemy engine + session
# from sqlalchemy import create_engine
# from sqlalchemy.orm import sessionmaker
# from config import settings

# engine = create_engine(settings.DATABASE_URL)
# SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# def get_db():
#     db = SessionLocal()
#     try:
#         yield db
#     finally:
#         db.close()


class DatabaseStub:
    """
    Stub database connection.
    Replace with actual database when backend is connected.
    """
    
    def __init__(self):
        self.connected = False
    
    def connect(self):
        print("[DB Stub] Conexión simulada establecida")
        self.connected = True
    
    def disconnect(self):
        print("[DB Stub] Conexión simulada cerrada")
        self.connected = False


db = DatabaseStub()


