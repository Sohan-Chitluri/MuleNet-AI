def apply_mule_rules(feature_dict):
    violations = []
    rule_score = 0
    
    # Since columns are anonymized, we create simulated rules 
    # based on statistical outliers for demonstration
    for feature, value in feature_dict.items():
        if isinstance(value, (int, float)) and value > 3.0: # Assuming scaled data > 3 std devs
            violations.append(f"Anomalous high value detected in {feature}")
            rule_score += 10
        elif isinstance(value, (int, float)) and value < -3.0:
            violations.append(f"Anomalous low value detected in {feature}")
            rule_score += 10
            
    if len(violations) > 0:
        violations.append("Multiple risk indicators triggered rules engine.")
        
    rule_score = min(rule_score, 40)
    return rule_score, violations
