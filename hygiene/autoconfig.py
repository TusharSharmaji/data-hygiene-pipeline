import warnings

import pandas as pd

from .audit import Audit
from .clean import normalize, snake_columns, strip_notes
from .config import NULL_TOKENS
from .validate import BOOL, EMAIL


def infer_config(raw, impute=False, impute_categorical=False):
    df = snake_columns(raw.copy(), {}, Audit())
    df = normalize(df, set(NULL_TOKENS), Audit())
    cols = {}
    for c in df.columns:
        s = df[c].dropna()
        if s.empty:
            cols[c] = {"type": "string"}
            continue
        sample = s.astype(str).head(1000)
        stripped = strip_notes(sample)
        num = pd.to_numeric(stripped.str.replace(r"[,$₹€£\s]", "", regex=True), errors="coerce")
        if num.notna().mean() >= 0.9:
            integer = bool((num.dropna() % 1 == 0).all())
            cols[c] = {"type": "int" if integer else "float"}
            idlike = integer and len(s) > 20 and s.nunique() / len(s) > 0.98
            if impute and not idlike and df[c].isna().mean() <= 0.5:
                cols[c]["missing"] = "auto"
            continue
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            dates = pd.to_datetime(sample, errors="coerce", format="mixed")
        if dates.notna().mean() >= 0.9 and sample.str.contains(r"\d").mean() >= 0.9:
            cols[c] = {"type": "date"}
        elif sample.str.match(EMAIL).mean() >= 0.8 or "email" in c or "e_mail" in c:
            cols[c] = {"type": "string", "validate": "email"}
        elif any(k in c for k in ("phone", "mobile", "tel", "cell")):
            cols[c] = {"type": "string", "validate": "phone"}
        elif any(k in c for k in ("zip", "postal", "postcode", "zipcode")):
            cols[c] = {"type": "string", "validate": "postal_code"}
        elif s.nunique() <= 3 and set(sample.str.lower()) <= set(BOOL):
            cols[c] = {"type": "bool"}
        elif s.nunique() <= 50 and s.nunique() / len(s) < 0.2:
            cols[c] = {"type": "category"}
            if impute_categorical and df[c].isna().mean() <= 0.5:
                cols[c]["missing"] = "mode"
                cols[c]["flag"] = True
        else:
            cols[c] = {"type": "string"}
        marked = (stripped != sample).mean()
        if cols[c]["type"] in ("string", "category") and marked >= 0.05 and stripped.eq("").mean() < 0.5:
            cols[c]["strip_footnotes"] = True
    out = {
        "columns": cols,
        "dedupe": {"keep": "most_complete"},
        "outliers": {"method": "iqr", "action": "flag"},
    }
    if impute:
        out["imputation"] = {"mode": "auto"}
    return out


def explain_untouched(raw, cfg=None):
    df = snake_columns(raw.copy(), {}, Audit())
    df = normalize(df, set(NULL_TOKENS), Audit())
    cols = cfg.get("columns", {}) if cfg else {}
    reasons = {}
    for c in df.columns:
        if cfg and cols.get(c, {}).get("missing") in ("mean", "median", "mode", "constant", "drop", "auto"):
            continue
        s = df[c].dropna()
        n = len(s)
        miss = df[c].isna().mean()
        if len(df) < 30:
            reasons[c] = f"Column '{c}' was left untouched because the dataset has fewer than 30 rows."
            continue
        if miss > 0.5:
            reasons[c] = f"Column '{c}' was left untouched because it is more than 50% empty ({miss * 100:.1f}% missing)."
            continue
        if n == 0 or s.nunique() <= 1:
            reasons[c] = f"Column '{c}' was left untouched because it is constant with no variation."
            continue
        sample = s.astype(str).head(1000)
        stripped = strip_notes(sample)
        num = pd.to_numeric(stripped.str.replace(r"[,$₹€£\s]", "", regex=True), errors="coerce")
        if num.notna().mean() >= 0.9:
            integer = bool((num.dropna() % 1 == 0).all())
            if integer and n > 20 and s.nunique() / n > 0.98:
                reasons[c] = f"Column '{c}' was left untouched because it appears to be an ID column with unique values."
                continue
    return reasons

