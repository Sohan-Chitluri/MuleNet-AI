from sklearn.ensemble import RandomForestClassifier, IsolationForest
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix, precision_recall_curve, auc
import pickle
import os
import datetime

def train_and_select_best_model(X_train, X_test, y_train, y_test):
    # 1. Supervised Models
    models = {
        'RandomForest': RandomForestClassifier(n_estimators=100, random_state=42, class_weight='balanced', n_jobs=-1),
        'XGBoost': XGBClassifier(n_estimators=100, random_state=42, scale_pos_weight=(len(y_train)-sum(y_train))/sum(y_train), eval_metric='logloss'),
        'LightGBM': LGBMClassifier(n_estimators=100, random_state=42, class_weight='balanced')
    }

    best_pr_auc = -1
    best_model = None
    best_name = ""
    best_metrics = {}

    for name, model in models.items():
        print(f"Training Supervised {name}...")
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        probs = model.predict_proba(X_test)[:, 1] if hasattr(model, "predict_proba") else preds

        acc = accuracy_score(y_test, preds)
        prec = precision_score(y_test, preds, zero_division=0)
        rec = recall_score(y_test, preds, zero_division=0)
        f1 = f1_score(y_test, preds, zero_division=0)
        roc_auc = roc_auc_score(y_test, probs)
        
        # Calculate PR-AUC
        precision_curve, recall_curve, _ = precision_recall_curve(y_test, probs)
        pr_auc = auc(recall_curve, precision_curve)
        
        cm = confusion_matrix(y_test, preds).tolist()
        tn, fp, fn, tp = cm[0][0], cm[0][1], cm[1][0], cm[1][1]
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0

        metrics = {
            'model_version': f"v1.{datetime.datetime.now().strftime('%m%d')}",
            'model_name': name,
            'accuracy': acc,
            'precision': prec,
            'recall': rec,
            'f1_score': f1,
            'roc_auc': roc_auc,
            'pr_auc': pr_auc,
            'false_positive_rate': fpr,
            'confusion_matrix': cm
        }

        print(f"{name} Metrics: PR-AUC={pr_auc:.4f}, Recall={rec:.4f}, FPR={fpr:.4f}")

        # Prioritize PR-AUC for imbalanced fraud datasets
        if pr_auc > best_pr_auc:
            best_pr_auc = pr_auc
            best_model = model
            best_name = name
            best_metrics = metrics

    # 2. Unsupervised Anomaly Detection Engine
    print("Training Unsupervised Isolation Forest...")
    iso_forest = IsolationForest(n_estimators=100, contamination=0.01, random_state=42)
    # Train only on normal data for better anomaly representation
    X_train_normal = X_train[y_train == 0]
    iso_forest.fit(X_train_normal)

    os.makedirs('models', exist_ok=True)
    with open('models/best_model.pkl', 'wb') as f:
        pickle.dump(best_model, f)
        
    with open('models/iso_forest.pkl', 'wb') as f:
        pickle.dump(iso_forest, f)
        
    return best_name, best_model, iso_forest, best_metrics
