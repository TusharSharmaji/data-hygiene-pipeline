import re

import pandas as pd

EMAIL = re.compile(r"^[\w.+-]+@[\w-]+(\.[\w-]+)+$")
PHONE = re.compile(r"^\+\d{10,15}$")
BOOL = {
    "true": True, "t": True, "yes": True, "y": True, "1": True,
    "false": False, "f": False, "no": False, "n": False, "0": False,
}


def is_text(s):
    if isinstance(s.dtype, pd.StringDtype):
        return True
    if s.dtype != object:
        return False
    non_null = s.dropna()
    if non_null.empty:
        return False
    inferred = pd.api.types.infer_dtype(non_null, skipna=True)
    return inferred in ("string", "mixed", "mixed-integer") and any(isinstance(v, str) for v in non_null.iloc[:50])


def timestamp(v):
    return pd.Timestamp.today().normalize() if str(v).lower() == "today" else pd.Timestamp(v)


def parse_dates(s, formats, strict=False):
    fm = [formats] if isinstance(formats, str) else list(formats or [])
    if strict and fm:
        fm = fm[:1]
    if not fm:
        return pd.to_datetime(s, errors="coerce", format="mixed")
    out = pd.Series(pd.NaT, index=s.index, dtype="datetime64[us]")
    for f in fm:
        out = out.fillna(pd.to_datetime(s, format=f, errors="coerce").astype("datetime64[us]"))
    return out


def expected(spec):
    vals = spec.get("allowed") or spec.get("canonical")
    return set(vals) if vals else None


def invalid_mask(s, spec, strict=False):
    nn = s.notna()
    bad = pd.Series(False, index=s.index)
    t = spec.get("type", "string")
    if t in ("int", "float"):
        num = pd.to_numeric(s, errors="coerce").astype("float64")
        bad |= nn & num.isna()
        if "min" in spec:
            bad |= num < spec["min"]
        if "max" in spec:
            bad |= num > spec["max"]
        return bad.fillna(False).astype(bool)
    if t == "date":
        d = s if pd.api.types.is_datetime64_any_dtype(s) else parse_dates(s, spec.get("format"), strict)
        bad |= nn & d.isna()
        if "min" in spec:
            bad |= d < timestamp(spec["min"])
        if "max" in spec:
            bad |= d > timestamp(spec["max"])
        return bad.fillna(False).astype(bool)
    st = s.astype(str)
    if t == "bool":
        bad |= nn & ~st.str.strip().str.lower().isin(BOOL)
    if spec.get("validate") == "email":
        bad |= nn & ~st.str.match(EMAIL)
    if spec.get("validate") == "phone":
        bad |= nn & ~st.str.match(PHONE)
    if spec.get("regex"):
        bad |= nn & ~st.str.match(spec["regex"])
    exp = expected(spec)
    if exp:
        bad |= nn & ~st.isin(exp)
    return bad.fillna(False).astype(bool)
