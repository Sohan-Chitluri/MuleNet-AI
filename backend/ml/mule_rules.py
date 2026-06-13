import pickle
import os

_STATS_CACHE = None

def _load_feature_stats():
    """Lazily load feature means/stds saved during training for z-score computation."""
    global _STATS_CACHE
    if _STATS_CACHE is not None:
        return _STATS_CACHE
    try:
        preprocessor_path = os.path.join(os.path.dirname(__file__), '..', 'models', 'preprocessor.pkl')
        with open(preprocessor_path, 'rb') as f:
            prep = pickle.load(f)
        _STATS_CACHE = {
            'means': prep.get('feature_means', {}),
            'stds': prep.get('feature_stds', {}),
        }
    except Exception:
        _STATS_CACHE = {'means': {}, 'stds': {}}
    return _STATS_CACHE


def apply_mule_rules(feature_dict):
    """
    Apply rules based on z-score outlier detection using training distribution statistics.
    A feature value > 2.5 or < -2.5 standard deviations from the training mean is flagged.
    """
    violations = []
    rule_score = 0

    stats = _load_feature_stats()
    means = stats['means']
    stds = stats['stds']

    for feature, value in feature_dict.items():
        if not isinstance(value, (int, float)):
            continue
        mean = means.get(feature)
        std = stds.get(feature)

        if mean is None or std is None:
            # Fallback: flag raw extremes if no stats available (e.g., pre-training)
            if value > 1e6:
                violations.append(f"Extreme value detected in '{feature}'")
                rule_score += 5
            continue

        z_score = (value - mean) / max(std, 1e-9)

        if z_score > 2.5:
            violations.append(f"High anomaly in '{feature}' (+{z_score:.1f} σ above normal baseline)")
            rule_score += 10
        elif z_score < -2.5:
            violations.append(f"Low anomaly in '{feature}' ({z_score:.1f} σ below normal baseline)")
            rule_score += 8  # Slightly lower — not all low values are risky

    if len(violations) > 0:
        violations.append("Multiple risk indicators triggered the rules engine.")

    rule_score = min(rule_score, 40)
    return rule_score, violations
