import pandas as pd


def bounds(x, method, cfg):
    if method == "zscore":
        mu, sd = x.mean(), x.std()
        z = cfg["defaults"]["zscore"]
        return mu - z * sd, mu + z * sd
    q1, q3 = x.quantile(0.25), x.quantile(0.75)
    k = cfg["defaults"]["iqr_k"]
    return q1 - k * (q3 - q1), q3 + k * (q3 - q1)


def apply(df, spec, cfg, audit, tracker=None):
    method = spec.get("method", "iqr")
    action = spec.get("action", "flag")
    cols = [
        c
        for c in (
            spec.get("columns")
            or [c for c, s in cfg["columns"].items() if s.get("type") in ("int", "float")]
        )
        if c in df.columns
    ]
    drops = []
    if method == "isolation":
        from sklearn.ensemble import IsolationForest

        X = df[cols].astype("float64")
        X = X.fillna(X.median())
        pred = IsolationForest(contamination=spec.get("contamination", 0.02), random_state=0).fit_predict(X)
        mask = pd.Series(pred == -1, index=df.index)
        affected_idx = df.index[mask]
        if action == "remove":
            drops.append(("outlier_row", affected_idx))
        else:
            df["is_outlier"] = mask

        if tracker is not None:
            for idx in affected_idx:
                act_name = "Outlier Removed" if action == "remove" else "Outlier Flagged"
                after_val = "[REMOVED]" if action == "remove" else "True (is_outlier)"
                reason = (
                    f"Multivariate anomaly detected by Isolation Forest across columns [{', '.join(cols)}]. "
                    f"{'Row quarantined and removed.' if action == 'remove' else 'Flagged in is_outlier column.'}"
                )
                tracker.record(
                    row_id=idx + 1,
                    stage="Outliers",
                    function_name="handle_outliers",
                    action=act_name,
                    column=",".join(cols),
                    before=f"Row #{idx + 1}",
                    after=after_val,
                    reason=reason,
                )

        audit.log("outliers", ",".join(cols), f"isolation_{action}", int(mask.sum()))
        return df, drops

    for c in cols:
        x = df[c].astype("float64")
        lo, hi = bounds(x.dropna(), method, cfg)
        mask = ((x < lo) | (x > hi)).fillna(False)
        n = int(mask.sum())
        affected_idx = df.index[mask]

        if action == "flag":
            df[f"{c}_outlier"] = mask
        elif action == "cap":
            df[c] = x.clip(lo, hi)
        elif action == "null":
            df[c] = x.mask(mask)
        elif action == "remove":
            drops.append((f"outlier_{c}", affected_idx))

        if tracker is not None and n > 0:
            for idx in affected_idx:
                orig_val = x.loc[idx]
                if action == "cap":
                    capped_val = min(max(orig_val, lo), hi)
                    act_name = "Outlier Capped"
                    after_val = f"{capped_val:.2f}"
                    reason = (
                        f"Outlier in '{c}' (value: {orig_val:.2f}) was outside {method.upper()} bounds [{lo:.2f}, {hi:.2f}]. "
                        f"Capped to boundary value {capped_val:.2f}."
                    )
                elif action == "remove":
                    act_name = "Outlier Removed"
                    after_val = "[REMOVED]"
                    reason = (
                        f"Outlier in '{c}' (value: {orig_val:.2f}) exceeded {method.upper()} bounds [{lo:.2f}, {hi:.2f}]. "
                        f"Entire row removed from clean output."
                    )
                elif action == "null":
                    act_name = "Outlier Nullified"
                    after_val = "<NaN>"
                    reason = (
                        f"Outlier in '{c}' (value: {orig_val:.2f}) exceeded {method.upper()} bounds [{lo:.2f}, {hi:.2f}]. "
                        f"Value converted to NaN for handling/imputation."
                    )
                elif action == "flag":
                    act_name = "Outlier Flagged"
                    after_val = f"{orig_val:.2f} (flagged)"
                    reason = (
                        f"Outlier in '{c}' (value: {orig_val:.2f}) exceeded {method.upper()} bounds [{lo:.2f}, {hi:.2f}]. "
                        f"Flagged in '{c}_outlier'."
                    )
                tracker.record(
                    row_id=idx + 1,
                    stage="Outliers",
                    function_name="handle_outliers",
                    action=act_name,
                    column=c,
                    before=f"{orig_val:.2f}",
                    after=after_val,
                    reason=reason,
                )

        audit.log("outliers", c, f"{method}_{action}", n, f"bounds [{lo:.2f}, {hi:.2f}]")
    return df, drops
