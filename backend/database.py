from sqlalchemy import create_engine, Column, Integer, Float, String, Boolean, JSON, DateTime
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import datetime

SQLALCHEMY_DATABASE_URL = "sqlite:///./sql_app.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

class Account(Base):
    __tablename__ = "accounts"

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(String, unique=True, index=True)
    risk_score = Column(Float)
    risk_level = Column(String)  # Low, Medium, High, Critical
    status = Column(String)      # New, Under Review, Escalated, Blocked, Closed
    is_fraud = Column(Boolean)
    feature_contributions = Column(JSON)
    rule_violations = Column(JSON)
    genai_explanation = Column(String)
    investigator_notes = Column(String, default="")
    suggested_action = Column(String, default="ALLOW")  # ALLOW, HOLD FOR REVIEW
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

class ModelMetrics(Base):
    __tablename__ = "model_metrics"

    id = Column(Integer, primary_key=True, index=True)
    model_version = Column(String)
    model_name = Column(String)
    accuracy = Column(Float)
    precision = Column(Float)
    recall = Column(Float)
    f1_score = Column(Float)
    roc_auc = Column(Float)
    pr_auc = Column(Float)
    false_positive_rate = Column(Float)
    confusion_matrix = Column(JSON)
    trained_at = Column(DateTime, default=datetime.datetime.utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    user_role = Column(String)
    action = Column(String)
    target_id = Column(String)  # E.g., Account ID

Base.metadata.create_all(bind=engine)
