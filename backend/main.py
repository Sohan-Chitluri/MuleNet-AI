import uuid
import os
import pickle
import json
import asyncio
import random
import pandas as pd
from fastapi import FastAPI, UploadFile, File, BackgroundTasks, Depends, Request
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

app = FastAPI(title="AI Fraud & Mule Detection API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def _train_task():
    db = SessionLocal()
    try:
        filepath = '../DataSet.csv'
        # Pass target_col=None to auto-detect
        X_train, X_test, y_train, y_test, features = process_data(filepath)
        
        best_name, best_model, iso_forest, best_metrics = train_and_select_best_model(X_train, X_test, y_train, y_test)
        
        db.query(ModelMetrics).delete()
        metric_record = ModelMetrics(**best_metrics)
        db.add(metric_record)
        
        db.query(Account).delete()
        
        sample_X = X_test.head(100)
        sample_y = y_test.head(100)
        
        # Predict Probabilities
        if hasattr(best_model, "predict_proba"):
            probs = best_model.predict_proba(sample_X)[:, 1]
        else:
            probs = best_model.predict(sample_X)
            
        # Unsupervised Anomaly Scores (-1 for anomaly, 1 for normal)
        iso_preds = iso_forest.predict(sample_X)
        iso_scores = iso_forest.score_samples(sample_X) # Lower is more anomalous
            
        account_ids = []
        accounts_to_add = []
        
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
                violations.append("Isolation Forest detected severe zero-day anomaly.")
            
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
                suggested_action=action_sug
            )
            accounts_to_add.append(acc)
            
        db.add_all(accounts_to_add)
        db.commit()
        
        # Build Similarity Graph for the dashboard
        edges = build_behavioral_graph(sample_X.values, account_ids, n_neighbors=4)
        with open('models/graph_data.json', 'w') as f:
            json.dump({"nodes": account_ids, "edges": edges}, f)
            
        # Save sample data for copilot
        with open('models/historical_samples.pkl', 'wb') as f:
            pickle.dump({"X": sample_X.values, "ids": account_ids}, f)

    except Exception as e:
        print("Error during training:", e)
    finally:
        db.close()

@app.post("/api/train")
def trigger_training(background_tasks: BackgroundTasks):
    background_tasks.add_task(_train_task)
    return {"message": "Pipeline started."}

@app.get("/api/accounts")
def get_accounts(db: Session = Depends(get_db)):
    return db.query(Account).order_by(Account.risk_score.desc()).all()

@app.get("/api/accounts/{account_id}")
def get_account(account_id: str, db: Session = Depends(get_db)):
    return db.query(Account).filter(Account.account_id == account_id).first()

class UpdateCaseModel(BaseModel):
    status: str
    notes: str
    user_role: str

@app.put("/api/accounts/{account_id}")
def update_account(account_id: str, update: UpdateCaseModel, db: Session = Depends(get_db)):
    acc = db.query(Account).filter(Account.account_id == account_id).first()
    if not acc:
        return {"error": "Not found"}
        
    old_status = acc.status
    acc.status = update.status
    acc.investigator_notes = update.notes
    
    # Audit log
    log = AuditLog(
        user_role=update.user_role,
        action=f"Changed status {old_status} -> {update.status}",
        target_id=account_id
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
    
    similar = []
    if req.intent == "similar":
        try:
            with open('models/historical_samples.pkl', 'rb') as f:
                hist = pickle.load(f)
            # Find the feature vector of current account... 
            # (We mock it here since we don't store X back, just for demo)
            target_X = hist["X"][0] # Mocked picking first
            similar = find_similar_cases(target_X, hist["X"], hist["ids"], n_cases=3)
        except:
            pass
            
    res = copilot_response(req.intent, {"account_id": acc.account_id, "risk_score": acc.risk_score, "status": acc.status}, similar)
    return {"response": res}

@app.get("/api/models/metrics")
def get_metrics(db: Session = Depends(get_db)):
    return db.query(ModelMetrics).order_by(ModelMetrics.id.desc()).first()

@app.get("/api/graph")
def get_graph():
    try:
        with open('models/graph_data.json', 'r') as f:
            return json.load(f)
    except:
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
        "fpr": metric.false_positive_rate if metric else 0.0
    }

async def event_generator():
    while True:
        await asyncio.sleep(random.randint(2, 5))
        is_fraud = random.random() < 0.1
        yield f"data: {json.dumps({'id': f'TXN-{uuid.uuid4().hex[:6].upper()}', 'amount': random.randint(10, 5000), 'status': 'HOLD' if is_fraud else 'ALLOW', 'risk': 'High' if is_fraud else 'Low'})}\n\n"

@app.get("/api/live-feed")
async def live_feed(request: Request):
    return StreamingResponse(event_generator(), media_type="text/event-stream")
