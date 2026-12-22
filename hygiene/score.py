from .duplicates import key_frame
from .validate import invalid_mask


def has_rules(spec):
    return spec.get("type", "string") in ("int", "float", "date", "bool") or any(
        k in spec for k in ("validate", "regex", "allowed", "canonical", "min", "max")
    )


def quality_score(df, cfg, strict=False):
    cols = [c for c in cfg["columns"] if c in df.columns]
    n = len(df)
    if not n or not cols:
        return {"completeness": 1.0, "validity": 1.0, "uniqueness": 1.0, "overall": 1.0}
    completeness = 1 - df[cols].isna().to_numpy().sum() / (n * len(cols))
    bad = total = 0
    for c in cols:
        spec = cfg["columns"][c]
        if has_rules(spec):
            total += int(df[c].notna().sum())
            bad += int(invalid_mask(df[c], spec, strict).sum())
    validity = 1 - bad / total if total else 1.0
    d = cfg["dedupe"] or {}
    explicit = [k for k in (d.get("keys") or []) if k in df.columns]
    kf = key_frame(df, explicit or cols)
    dup = kf.duplicated()
    if explicit:
        dup &= kf.notna().all(axis=1)
    uniqueness = 1 - int(dup.sum()) / n
    w = cfg["weights"]
    overall = (w["completeness"] * completeness + w["validity"] * validity + w["uniqueness"] * uniqueness) / sum(w.values())
    return {
        "completeness": round(float(completeness), 4),
        "validity": round(float(validity), 4),
        "uniqueness": round(float(uniqueness), 4),
        "overall": round(float(overall), 4),
    }
