from sklearn.neighbors import NearestNeighbors
import pandas as pd
import numpy as np
import pickle
import os

def build_behavioral_graph(X_data, account_ids, n_neighbors=5):
    """
    Constructs an entity similarity graph based on behavioral features.
    Instead of relying on nonexistent transaction linkage, it groups accounts
    that behave similarly.
    """
    # Fit NearestNeighbors
    nn = NearestNeighbors(n_neighbors=n_neighbors, metric='cosine')
    nn.fit(X_data)
    
    distances, indices = nn.kneighbors(X_data)
    
    edges = []
    for i in range(len(X_data)):
        source_id = account_ids[i]
        for j in range(1, n_neighbors): # Skip 0 as it is the node itself
            target_idx = indices[i][j]
            target_id = account_ids[target_idx]
            similarity = 1 - distances[i][j] # Cosine similarity
            
            # Only add edge if similarity is high enough
            if similarity > 0.8:
                edges.append({
                    "source": source_id,
                    "target": target_id,
                    "similarity": float(similarity)
                })
                
    return edges

def find_similar_cases(target_account_features, X_historical, historical_ids, n_cases=3):
    """
    Finds historical cases with similar behavioral patterns for the Copilot.
    """
    if len(X_historical) == 0: return []
    
    nn = NearestNeighbors(n_neighbors=min(n_cases, len(X_historical)), metric='cosine')
    nn.fit(X_historical)
    
    distances, indices = nn.kneighbors([target_account_features])
    
    similar_cases = []
    for j in range(len(indices[0])):
        idx = indices[0][j]
        acc_id = historical_ids[idx]
        sim = 1 - distances[0][j]
        similar_cases.append({"account_id": acc_id, "similarity": float(sim)})
        
    return similar_cases
