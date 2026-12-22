import copy
from pathlib import Path

import yaml

TYPES = {"string", "category", "int", "float", "date", "bool"}
NULL_TOKENS = ["", "na", "n/a", "#n/a", "nan", "null", "none", "nil", "-", "--", "?", "missing"]
WEIGHTS = {"completeness": 0.3, "validity": 0.4, "uniqueness": 0.3}
DEFAULTS = {"phone_country_code": "91", "fuzzy_threshold": 85, "iqr_k": 1.5, "zscore": 3.0}
IMPUTATION = {"mode": "auto", "max_seconds": 120, "flag": True, "seed": 42}
DEFAULT_RULES_PATH = Path(__file__).resolve().parents[1] / "config" / "rules.yaml"


def load_config(source):
    if isinstance(source, dict):
        return source
    path = Path(str(source))
    text = path.read_text(encoding="utf-8") if path.exists() else str(source)
    return yaml.safe_load(text) or {}


def prepare_config(cfg):
    out = copy.deepcopy(cfg or {})
    out["rename"] = out.get("rename") or {}
    out["columns"] = {k: (v or {}) for k, v in (out.get("columns") or {}).items()}
    for name, spec in out["columns"].items():
        if spec.get("type", "string") not in TYPES:
            raise ValueError(f"column '{name}': unknown type '{spec.get('type')}', expected one of {sorted(TYPES)}")
    out["null_tokens"] = {str(t).lower() for t in (out.get("null_tokens") or NULL_TOKENS)}
    out["weights"] = {**WEIGHTS, **(out.get("weights") or {})}
    out["defaults"] = {**DEFAULTS, **(out.get("defaults") or {})}
    out["imputation"] = {**IMPUTATION, **(out.get("imputation") or {})}
    d = out.get("dedupe", {})
    out["dedupe"] = None if d is False else (d or {})
    out["outliers"] = out.get("outliers") or None
    return out
