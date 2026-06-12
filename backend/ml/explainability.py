import shap

def get_shap_explanation(model, X_sample):
    try:
        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(X_sample)
        
        if isinstance(shap_values, list):
            shap_values = shap_values[1]
            
        if len(shap_values.shape) == 3: # Some models output (samples, features, classes)
            shap_values = shap_values[:, :, 1]
            
        feature_names = X_sample.columns.tolist()
        shap_vals = shap_values[0].tolist()
        
        contributions = sorted(zip(feature_names, shap_vals), key=lambda x: abs(x[1]), reverse=True)
        return [{"feature": f, "value": v} for f, v in contributions[:10]]
    except Exception as e:
        print(f"SHAP error: {e}")
        return []
