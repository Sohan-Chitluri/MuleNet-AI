import uuid
import os
import pickle
import json
import asyncio
import random
import datetime
import pandas as pd
from pathlib import Path
from fastapi import FastAPI, BackgroundTasks, Depends, Request, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel

from database import SessionLocal, engine, Base, Account, ModelMetrics, AuditLog
from ml.pipeline import process_data
from ml.model import train_and_select_best_model
from ml.explainability import get_shap_explanation
from ml.mule_rules import apply_mule_rules
from ml.genai_assistant import generate_explanation, copilot_response
from ml.graph import build_behavioral_graph, find_similar_cases

# ── Absolute base directory ────────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"
DATASET_PATH = BASE_DIR.parent / "DataSet.csv"

app = FastAPI(title="AI Fraud & Mule Detection API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Training status tracker ────────────────────────────────────────────────────
TRAIN_STATUS = {
    "state": "idle",       # idle | running | done | error
    "progress": "",
    "started_at": None,
    "completed_at": None,
    "error": None,
}

def _update_status(state: str, progress: str = "", error: str = None):
    TRAIN_STATUS["state"] = state
    TRAIN_STATUS["progress"] = progress
    TRAIN_STATUS["error"] = error
    if state == "running" and TRAIN_STATUS["started_at"] is None:
        TRAIN_STATUS["started_at"] = datetime.datetime.utcnow().isoformat()
    if state in ("done", "error"):
        TRAIN_STATUS["completed_at"] = datetime.datetime.utcnow().isoformat()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ── Training pipeline ──────────────────────────────────────────────────────────
def _train_task():
    db = SessionLocal()
    accounts_to_add = []

    try:
        _update_status("running", "Loading and preprocessing dataset...")
        X_train, X_test, y_train, y_test, features = process_data(str(DATASET_PATH))

        _update_status("running", "Training supervised models (RF / XGBoost / LightGBM)...")
        best_name, best_model, iso_forest, best_metrics = train_and_select_best_model(
            X_train, X_test, y_train, y_test
        )

        _update_status("running", f"Best model: {best_name}. Building account risk profiles...")

        sample_X = X_test.head(100)
        sample_y = y_test.head(100)

        # Predict probabilities
        if hasattr(best_model, "predict_proba"):
            probs = best_model.predict_proba(sample_X)[:, 1]
        else:
            probs = best_model.predict(sample_X)

        # Unsupervised anomaly scores
        iso_preds = iso_forest.predict(sample_X)

        account_ids = []

        for i in range(len(sample_X)):
            acc_id = f"ACC-{uuid.uuid4().hex[:8].upper()}"
            account_ids.append(acc_id)

            row = sample_X.iloc[i]
            row_dict = row.to_dict()

            ml_score = probs[i] * 100

            # Anomaly boost: If Isolation Forest flags it, boost risk
            anomaly_boost = 15 if iso_preds[i] == -1 else 0

            rule_score, violations = apply_mule_rules(row_dict)
            if iso_preds[i] == -1:
                violations.append("Isolation Forest detected a severe zero-day anomaly.")

            final_risk = (ml_score * 0.5) + (rule_score / 40 * 100 * 0.3) + anomaly_boost
            final_risk = min(100.0, final_risk)

            if final_risk >= 75:
                level = "Critical"
                status = "New"
                action_sug = "HOLD FOR REVIEW"
            elif final_risk >= 50:
                level = "High"
                status = "New"
                action_sug = "HOLD FOR REVIEW"
            elif final_risk >= 30:
                level = "Medium"
                status = "Monitoring"
                action_sug = "ALLOW"
            else:
                level = "Low"
                status = "Cleared"
                action_sug = "ALLOW"

            shap_vals = get_shap_explanation(best_model, sample_X.iloc[[i]])
            genai_text = generate_explanation(final_risk, violations, shap_vals, action_sug)

            acc = Account(
                account_id=acc_id,
                risk_score=final_risk,
                risk_level=level,
                status=status,
                is_fraud=bool(sample_y.iloc[i]),
                feature_contributions=shap_vals,
                rule_violations=violations,
                genai_explanation=genai_text,
                suggested_action=action_sug,
            )
            accounts_to_add.append(acc)

        # ── Atomic DB replace: build new records BEFORE deleting old ones ──────
        _update_status("running", "Persisting results to database...")
        db.query(ModelMetrics).delete()
        metric_record = ModelMetrics(**best_metrics)
        db.add(metric_record)

        db.query(Account).delete()
        db.add_all(accounts_to_add)
        db.commit()

        # ── Build similarity graph ─────────────────────────────────────────────
        _update_status("running", "Building behavioral similarity graph...")
        MODELS_DIR.mkdir(exist_ok=True)
        edges = build_behavioral_graph(sample_X.values, account_ids, n_neighbors=4)
        with open(MODELS_DIR / "graph_data.json", "w") as f:
            json.dump({"nodes": account_ids, "edges": edges}, f)

        # ── Save account ID → feature vector index mapping for copilot ─────────
        id_to_index = {acc_id: i for i, acc_id in enumerate(account_ids)}
        with open(MODELS_DIR / "historical_samples.pkl", "wb") as f:
            pickle.dump({
                "X": sample_X.values,
                "ids": account_ids,
                "id_to_index": id_to_index,
            }, f)

        _update_status("done", f"Training complete. Best model: {best_name}.")

    except Exception as e:
        print("Error during training:", e)
        _update_status("error", "", error=str(e))
        db.rollback()
    finally:
        db.close()


# ── Endpoints ──────────────────────────────────────────────────────────────────

@app.post("/api/train")
def trigger_training(background_tasks: BackgroundTasks):
    if TRAIN_STATUS["state"] == "running":
        return {"message": "Training is already running.", "status": TRAIN_STATUS}
    # Reset status before starting
    TRAIN_STATUS["state"] = "idle"
    TRAIN_STATUS["started_at"] = None
    TRAIN_STATUS["completed_at"] = None
    TRAIN_STATUS["error"] = None
    background_tasks.add_task(_train_task)
    return {"message": "Pipeline started."}


@app.get("/api/train/status")
def get_train_status():
    return TRAIN_STATUS


@app.get("/api/accounts")
def get_accounts(db: Session = Depends(get_db)):
    return db.query(Account).order_by(Account.risk_score.desc()).all()


@app.get("/api/accounts/{account_id}")
def get_account(account_id: str, db: Session = Depends(get_db)):
    acc = db.query(Account).filter(Account.account_id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    return acc


class UpdateCaseModel(BaseModel):
    status: str
    notes: str
    user_role: str


@app.put("/api/accounts/{account_id}")
def update_account(account_id: str, update: UpdateCaseModel, db: Session = Depends(get_db)):
    acc = db.query(Account).filter(Account.account_id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")

    old_status = acc.status
    acc.status = update.status
    acc.investigator_notes = update.notes

    log = AuditLog(
        user_role=update.user_role,
        action=f"Changed status: {old_status} → {update.status}",
        target_id=account_id,
    )
    db.add(log)
    db.commit()
    return {"message": "Updated"}


class CopilotRequest(BaseModel):
    intent: str
    account_id: str


@app.post("/api/copilot")
def ask_copilot(req: CopilotRequest, db: Session = Depends(get_db)):
    acc = db.query(Account).filter(Account.account_id == req.account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")

    similar = []
    if req.intent == "similar":
        try:
            with open(MODELS_DIR / "historical_samples.pkl", "rb") as f:
                hist = pickle.load(f)

            # Use the saved id_to_index map to find the correct feature vector
            id_to_index = hist.get("id_to_index", {})
            target_idx = id_to_index.get(req.account_id)

            if target_idx is not None:
                target_X = hist["X"][target_idx]
                similar = find_similar_cases(target_X, hist["X"], hist["ids"], n_cases=3)
            else:
                # Account from a previous run — use random sample as fallback
                target_X = hist["X"][0]
                similar = find_similar_cases(target_X, hist["X"], hist["ids"], n_cases=3)
        except Exception as e:
            print(f"Copilot similar cases error: {e}")

    res = copilot_response(
        req.intent,
        {"account_id": acc.account_id, "risk_score": acc.risk_score, "status": acc.status},
        similar,
    )
    return {"response": res}


@app.get("/api/models/metrics")
def get_metrics(db: Session = Depends(get_db)):
    return db.query(ModelMetrics).order_by(ModelMetrics.id.desc()).first()


@app.get("/api/graph")
def get_graph():
    try:
        with open(MODELS_DIR / "graph_data.json", "r") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"nodes": [], "edges": []}


@app.get("/api/stats")
def get_stats(db: Session = Depends(get_db)):
    total = db.query(Account).count()
    crit = db.query(Account).filter(Account.risk_level == "Critical").count()
    metric = db.query(ModelMetrics).order_by(ModelMetrics.id.desc()).first()
    return {
        "total": total,
        "critical": crit,
        "pr_auc": metric.pr_auc if metric else 0.0,
        "fpr": metric.false_positive_rate if metric else 0.0,
    }


@app.get("/api/audit-log")
def get_audit_log(db: Session = Depends(get_db), limit: int = 100):
    logs = (
        db.query(AuditLog)
        .order_by(AuditLog.timestamp.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": log.id,
            "timestamp": log.timestamp.isoformat() if log.timestamp else None,
            "user_role": log.user_role,
            "action": log.action,
            "target_id": log.target_id,
        }
        for log in logs
    ]


# ── Live feed — real model predictions ────────────────────────────────────────
_live_model_cache = None
_live_X_cache = None

def _load_live_model():
    """Lazily load the trained model and a sample of test data for live feed."""
    global _live_model_cache, _live_X_cache
    try:
        with open(MODELS_DIR / "best_model.pkl", "rb") as f:
            _live_model_cache = pickle.load(f)
        with open(MODELS_DIR / "historical_samples.pkl", "rb") as f:
            hist = pickle.load(f)
        _live_X_cache = hist["X"]
        return True
    except Exception:
        return False


async def event_generator():
    while True:
        await asyncio.sleep(random.randint(2, 5))

        # Try to use real model predictions
        risk_high = False
        if _live_model_cache is not None and _live_X_cache is not None:
            try:
                row = _live_X_cache[random.randint(0, len(_live_X_cache) - 1)]
                prob = _live_model_cache.predict_proba([row])[0][1]
                risk_high = prob > 0.5
            except Exception:
                risk_high = random.random() < 0.1
        else:
            # Model not loaded yet — try once, fall back to random
            _load_live_model()
            risk_high = random.random() < 0.1

        payload = {
            "id": f"TXN-{uuid.uuid4().hex[:6].upper()}",
            "amount": random.randint(10, 5000),
            "status": "HOLD" if risk_high else "ALLOW",
            "risk": "High" if risk_high else "Low",
        }
        yield f"data: {json.dumps(payload)}\n\n"


@app.get("/api/live-feed")
async def live_feed(request: Request):
    return StreamingResponse(event_generator(), media_type="text/event-stream")
