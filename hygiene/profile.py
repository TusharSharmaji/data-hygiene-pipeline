import pandas as pd


def profile(df):
    rows = []
    for c in df.columns:
        s = df[c]
        numeric = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
        ranged = numeric or pd.api.types.is_datetime64_any_dtype(s)
        rows.append(
            {
                "column": c,
                "dtype": str(s.dtype),
                "nulls": int(s.isna().sum()),
                "null_pct": round(float(s.isna().mean()) * 100, 2) if len(s) else 0.0,
                "unique": int(s.nunique(dropna=True)),
                "min": s.min() if ranged and s.notna().any() else "",
                "max": s.max() if ranged and s.notna().any() else "",
                "sample": ", ".join(map(str, s.dropna().unique()[:3])),
            }
        )
    return pd.DataFrame(rows)
