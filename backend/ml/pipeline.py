import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import LabelEncoder
from sklearn.feature_selection import VarianceThreshold
import pickle
import os

def process_data(filepath, target_col=None):
    df = pd.read_csv(filepath)

    # Target Selection: Support configurable target. If none provided, infer the most imbalanced binary column
    if not target_col:
        binary_cols = [c for c in df.columns if df[c].nunique() == 2]
        if binary_cols:
            # Find the one with highest imbalance
            imbalances = [(c, df[c].value_counts(normalize=True).min()) for c in binary_cols]
            imbalances.sort(key=lambda x: x[1])
            target_col = imbalances[0][0]
        else:
            target_col = df.columns[-1]  # Fallback

    y = df[target_col]
    X = df.drop(columns=[target_col])

    numeric_cols = X.select_dtypes(include=['int64', 'float64']).columns
    categorical_cols = X.select_dtypes(include=['object', 'category']).columns

    num_imputer = SimpleImputer(strategy='median')
    cat_imputer = SimpleImputer(strategy='most_frequent')

    if len(numeric_cols) > 0:
        X[numeric_cols] = num_imputer.fit_transform(X[numeric_cols])
    if len(categorical_cols) > 0:
        X[categorical_cols] = cat_imputer.fit_transform(X[categorical_cols])

    label_encoders = {}
    for col in categorical_cols:
        le = LabelEncoder()
        X[col] = le.fit_transform(X[col].astype(str))
        label_encoders[col] = le

    selector = VarianceThreshold(threshold=0.01)
    X_selected = selector.fit_transform(X)

    selected_features = X.columns[selector.get_support()]
    X = pd.DataFrame(X_selected, columns=selected_features)

    # Note: Removed StandardScaler. Tree-based models (XGBoost, LightGBM, RF) and Isolation Forests
    # do not require feature scaling, and keeping features unscaled improves SHAP interpretability.
    # We instead save per-feature statistics (mean, std) so the rules engine can compute z-scores.
    feature_means = X.mean().to_dict()
    feature_stds = X.std().replace(0, 1).to_dict()  # Replace 0 std to avoid division by zero

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    os.makedirs('models', exist_ok=True)
    with open('models/preprocessor.pkl', 'wb') as f:
        pickle.dump({
            'num_imputer': num_imputer,
            'cat_imputer': cat_imputer,
            'label_encoders': label_encoders,
            'variance_selector': selector,
            'features': selected_features.tolist(),
            'target_col': target_col,
            'feature_means': feature_means,
            'feature_stds': feature_stds,
        }, f)

    return X_train, X_test, y_train, y_test, selected_features.tolist()
