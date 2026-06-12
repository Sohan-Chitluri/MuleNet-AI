def generate_explanation(risk_score, violations, shap_contributions, action_suggestion="HOLD"):
    explanation = f"Account Risk Evaluation: {risk_score:.1f}/100. "
    
    if risk_score > 75:
        explanation += "CRITICAL RISK: Severe behavioral anomalies detected matching known mule typologies.\n\n"
    elif risk_score > 50:
        explanation += "HIGH RISK: Suspicious activity patterns require manual review.\n\n"
    else:
        explanation += "LOW/MEDIUM RISK: Behavior aligns with normal baselines.\n\n"

    if violations:
        explanation += "Behavioral Anomalies (Isolation Forest & Rules):\n"
        for v in violations[:3]:
            explanation += f"- {v}\n"
        explanation += "\n"
        
    if shap_contributions:
        explanation += "Supervised AI Model Key Drivers:\n"
        for item in shap_contributions[:3]:
            feat = item['feature']
            val = item['value']
            direction = "increased" if val > 0 else "decreased"
            explanation += f"- Feature '{feat}' strongly {direction} the fraud probability score.\n"
            
    explanation += f"\nRecommended Action: {action_suggestion} for Analyst Review."
    if risk_score > 75:
        explanation += "\nPreparation of Suspicious Activity Summary (FIU-compatible) advised."
        
    return explanation

def copilot_response(intent, account_data, similar_cases=[]):
    if intent == "similar":
        if not similar_cases:
            return "No historical cases with high behavioral similarity found."
        res = "Historical accounts exhibiting similar behavioral fingerprints:\n"
        for c in similar_cases:
            res += f"- {c['account_id']} ({c['similarity']*100:.1f}% similarity)\n"
        return res
    
    elif intent == "why_mule":
        return "The AI engine flagged this as a mule account because its unsupervised anomaly score (Isolation Forest) strongly deviates from normal customer baselines, and its supervised feature vectors align with confirmed mule clusters. The rapid velocity and anomalous timing are primary drivers."
        
    elif intent == "sar":
        return f"""[SUSPICIOUS ACTIVITY SUMMARY - DRAFT]
Account: {account_data.get('account_id', 'UNKNOWN')}
Risk Score: {account_data.get('risk_score', 'UNKNOWN')}
Reason for Filing: The AI Fraud Engine detected behavioral patterns consistent with illicit proceeds circulation (Mule Activity).
Key Indicators: High similarity to known bad actors, anomalous transaction timing.
Action Taken: {account_data.get('status', 'Under Review')}
"""
    elif intent == "action":
        return "1. Hold pending outward transfers.\n2. Request Enhanced Due Diligence (EDD) documentation from the customer.\n3. Review linked beneficiaries for broader network infection."
    
    return "I am the Investigator Copilot. How can I assist you with this case?"
