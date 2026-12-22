import hashlib
import re

import pandas as pd
from rapidfuzz import fuzz, process

from .validate import BOOL, invalid_mask, is_text, parse_dates

COMMON_EMAIL_DOMAIN_TYPOS = {
    "gmai.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gmaill.com": "gmail.com",
    "gmial.com": "gmail.com",
    "gmaik.com": "gmail.com",
    "gmai.co": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "yaho.co": "yahoo.com",
    "hotmial.com": "hotmail.com",
    "hotmaill.com": "hotmail.com",
    "hotamail.com": "hotmail.com",
    "outlok.com": "outlook.com",
    "outloo.com": "outlook.com",
    "iclud.com": "icloud.com",
    "iclou.com": "icloud.com",
    "prton.me": "proton.me",
    "protom.me": "proton.me",
}


def changed(a, b):
    return int((a.notna() & (a != b)).sum())


FOOTNOTE = re.compile(r"\[[^\]]*\]")
TRAILING_MARK = re.compile(r"\s*[†‡§¶*]+\s*$")


def strip_notes(s):
    if not is_text(s):
        return s
    mask = s.notna()
    res = s.copy()
    res[mask] = s[mask].astype(str).str.replace(FOOTNOTE, "", regex=True).str.replace(TRAILING_MARK, "", regex=True).str.strip()
    return res


def snake(name):
    return re.sub(r"[^0-9a-zA-Z]+", "_", str(name).strip()).strip("_").lower() or "col"


def snake_columns(df, rename, audit, tracker=None):
    old = list(df.columns)
    new = [snake(c) for c in old]
    seen = {}
    for i, c in enumerate(new):
        seen[c] = seen.get(c, 0) + 1
        if seen[c] > 1:
            new[i] = f"{c}_{seen[c] - 1}"
    new = [(rename or {}).get(c, c) for c in new]
    df.columns = new
    n = sum(a != b for a, b in zip(old, new))
    if audit is not None:
        audit.log("structural", "*", "standardize_column_names", len(df) if n else 0, f"{n} columns renamed")
    return df


def normalize(df, tokens, audit, tracker=None):
    for c in df.columns:
        s = df[c]
        if not is_text(s):
            continue
        mask = s.notna()
        t = s.copy()
        t[mask] = s[mask].astype(str).str.strip().str.replace(r"\s+", " ", regex=True)
        trim_changed = s.notna() & (s != t)
        if audit is not None:
            audit.log("structural", c, "trim_whitespace", int(trim_changed.sum()))
        if tracker is not None and trim_changed.any():
            for idx in df.index[trim_changed]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Normalize",
                    function_name="normalize_whitespace_and_nulls",
                    action="Whitespace Trimmed",
                    column=c,
                    before=s.loc[idx],
                    after=t.loc[idx],
                    reason=f"Trimmed leading/trailing whitespace and normalized multiple spaces in '{c}'.",
                )

        null = t.isna() | t.map(lambda v: str(v).lower() in tokens if pd.notna(v) else False)
        null_converted = t.notna() & null
        if audit is not None:
            audit.log("structural", c, "null_tokens_to_missing", int(null_converted.sum()))
        if tracker is not None and null_converted.any():
            for idx in df.index[null_converted]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Normalize",
                    function_name="normalize_whitespace_and_nulls",
                    action="Null Token Converted",
                    column=c,
                    before=t.loc[idx],
                    after="<NaN>",
                    reason=f"Recognized placeholder token '{t.loc[idx]}' in '{c}' as missing value and converted to NaN.",
                )
        df[c] = t.mask(null)
    return df


def mapping_from(m):
    if not m:
        return None
    if isinstance(m, dict):
        return {str(k).lower(): v for k, v in m.items()}
    frame = pd.read_csv(m, dtype=str)
    return {str(k).lower(): v for k, v in zip(frame.iloc[:, 0], frame.iloc[:, 1])}


def to_phone(v, cc):
    digits = re.sub(r"\D", "", str(v))
    if len(digits) == 10:
        return f"+{cc}{digits}"
    if len(digits) == 11 and digits.startswith("0"):
        return f"+{cc}{digits[1:]}"
    if 11 <= len(digits) <= 15:
        return f"+{digits}"
    return digits


def clean_text_formatting(s, col, spec, audit=None, tracker=None):
    """Separate function: strip footnotes, apply casing, and lowercase emails."""
    if not is_text(s):
        return s
    t = spec.get("type", "string")
    mask = s.notna()

    if spec.get("strip_footnotes") or t in ("int", "float"):
        new = strip_notes(s)
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, "strip_footnotes", int(chg.sum()))
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Standardize",
                    function_name="clean_text_formatting",
                    action="Footnotes Stripped",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason=f"Removed trailing citation footnote or annotation markers from '{col}'.",
                )
        s = new.mask(new == "")

    if spec.get("case"):
        case_attr = spec["case"]
        new = s.copy()
        new[mask] = getattr(s[mask].astype(str).str, case_attr)()
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, f"case_{case_attr}", int(chg.sum()))
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Standardize",
                    function_name="clean_text_formatting",
                    action=f"Case Converted ({case_attr.title()})",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason=f"Standardized text casing to {case_attr} case in '{col}'.",
                )
        s = new

    if spec.get("validate") == "email":
        new = s.copy()
        new[mask] = s[mask].astype(str).str.lower()
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, "email_lowercase", int(chg.sum()))
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Standardize",
                    function_name="clean_text_formatting",
                    action="Email Lowercased",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason="Standardized email address to lowercase format.",
                )
        s = new

    return s


def format_phone_numbers(s, col, country_code="1", audit=None, tracker=None):
    """Separate function: format phone numbers to standard E.164."""
    if not is_text(s):
        return s
    new = s.map(lambda v: to_phone(v, country_code), na_action="ignore")
    chg = s.notna() & (s != new)
    if audit is not None:
        audit.log("standardize", col, "phone_e164", int(chg.sum()))
    if tracker is not None and chg.any():
        for idx in s.index[chg]:
            tracker.record(
                row_id=idx + 1,
                stage="Standardize",
                function_name="format_phone_numbers",
                action="Phone Formatted",
                column=col,
                before=s.loc[idx],
                after=new.loc[idx],
                reason=f"Reformatted phone number to standard international E.164 (+{country_code}) format.",
            )
    return new


def clean_single_email(val, auto_correct_domain=True):
    if pd.isna(val):
        return val
    txt = str(val).strip()
    txt = txt.strip("<>\"' \t\r\n")
    txt = re.sub(r"^mailto:\s*", "", txt, flags=re.IGNORECASE)
    txt = txt.strip("<>\"' \t\r\n")
    txt = txt.lower()
    if "@" in txt:
        parts = txt.split("@")
        if len(parts) == 2:
            local_part, domain = parts[0].strip(), parts[1].strip()
            if auto_correct_domain and domain in COMMON_EMAIL_DOMAIN_TYPOS:
                domain = COMMON_EMAIL_DOMAIN_TYPOS[domain]
            txt = f"{local_part}@{domain}"
    return txt


def sanitize_email_addresses(s, col, auto_correct_domain=True, audit=None, tracker=None):
    """Separate function: sanitize email address syntax, lowercase, and autocorrect domain typos."""
    if not is_text(s):
        return s
    mask = s.notna()
    new = s.copy()
    new[mask] = s[mask].map(lambda v: clean_single_email(v, auto_correct_domain=auto_correct_domain))
    chg = s.notna() & (s != new)
    if audit is not None:
        audit.log("standardize", col, "email_sanitized", int(chg.sum()))
    if tracker is not None and chg.any():
        for idx in s.index[chg]:
            orig_val = s.loc[idx]
            new_val = new.loc[idx]
            orig_domain = str(orig_val).split("@")[-1].lower() if "@" in str(orig_val) else ""
            new_domain = str(new_val).split("@")[-1].lower() if "@" in str(new_val) else ""
            if orig_domain != new_domain:
                reason = f"Corrected common domain typo '{orig_domain}' to canonical '{new_domain}' and normalized email."
                action_name = "Email Domain Typo Corrected"
            else:
                reason = f"Normalized email address '{orig_val}' to canonical lowercase format '{new_val}'."
                action_name = "Email Sanitized"
            tracker.record(
                row_id=idx + 1,
                stage="Standardize",
                function_name="sanitize_email_addresses",
                action=action_name,
                column=col,
                before=orig_val,
                after=new_val,
                reason=reason,
            )
    return new


def normalize_postal_codes(s, col, digits=5, country="US", audit=None, tracker=None):
    """Separate function: pad leading zeroes and format standard postal/zip codes."""
    if not is_text(s) and not pd.api.types.is_numeric_dtype(s):
        return s

    def _fix_zip(v):
        if pd.isna(v):
            return v
        txt = str(v).strip()
        if txt.endswith(".0"):
            txt = txt[:-2]
        if txt.isdigit() and len(txt) < digits:
            return txt.zfill(digits)
        if len(txt) == 9 and txt.isdigit():
            return f"{txt[:5]}-{txt[5:]}"
        return txt

    new = s.map(_fix_zip)
    chg = s.notna() & (s != new)
    if audit is not None:
        audit.log("standardize", col, "postal_code_normalized", int(chg.sum()))
    if tracker is not None and chg.any():
        for idx in s.index[chg]:
            tracker.record(
                row_id=idx + 1,
                stage="Standardize",
                function_name="normalize_postal_codes",
                action="Postal Code Normalized",
                column=col,
                before=s.loc[idx],
                after=new.loc[idx],
                reason=f"Padded missing leading zeroes or formatted postal code from '{s.loc[idx]}' to '{new.loc[idx]}'.",
            )
    return new


def mask_sensitive_pii(s, col, mode="mask", audit=None, tracker=None):
    """Separate function: anonymize or pseudonymize sensitive PII fields (GDPR/HIPAA)."""
    if s.empty:
        return s

    def _mask_val(v):
        if pd.isna(v):
            return v
        txt = str(v)
        if mode == "hash":
            return hashlib.sha256(txt.encode("utf-8")).hexdigest()[:16]
        if "@" in txt:
            parts = txt.split("@")
            local, domain = parts[0], parts[1]
            if len(local) <= 2:
                masked_local = local[0] + "*"
            else:
                masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
            return f"{masked_local}@{domain}"
        digits = re.sub(r"\D", "", txt)
        if len(digits) in (15, 16):
            return f"****-****-****-{digits[-4:]}"
        if len(digits) == 9:
            return f"***-**-{digits[-4:]}"
        if len(txt) <= 4:
            return "*" * len(txt)
        return txt[:2] + "*" * (len(txt) - 4) + txt[-2:]

    new = s.map(_mask_val)
    chg = s.notna() & (s != new)
    if audit is not None:
        audit.log("privacy", col, f"pii_{mode}", int(chg.sum()))
    if tracker is not None and chg.any():
        for idx in s.index[chg]:
            tracker.record(
                row_id=idx + 1,
                stage="Privacy",
                function_name="mask_sensitive_pii",
                action=f"PII {mode.title()}ed",
                column=col,
                before=s.loc[idx],
                after=new.loc[idx],
                reason=f"Protected sensitive personal data in '{col}' using {mode} transformation.",
            )
    return new


def standardize_category_mappings(s, col, spec, cfg, audit=None, tracker=None):
    """Separate function: map dictionary and fuzzy-match canonical categories."""
    if not is_text(s):
        return s
    mp = mapping_from(spec.get("mapping"))
    if mp:
        new = s.map(lambda v: mp.get(str(v).lower(), v) if pd.notna(v) else v)
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, "mapping", int(chg.sum()))
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Standardize",
                    function_name="standardize_category_mappings",
                    action="Category Mapped",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason=f"Mapped category value '{s.loc[idx]}' to '{new.loc[idx]}' based on mapping dictionary.",
                )
        s = new

    canon = spec.get("canonical")
    if canon:
        lut = {c.lower(): c for c in canon}
        thr = spec.get("fuzzy_threshold", cfg["defaults"]["fuzzy_threshold"])
        fix = {}
        for v in s.dropna().unique():
            k = str(v).lower()
            if k in lut:
                fix[v] = lut[k]
            else:
                r = process.extractOne(k, list(lut), scorer=fuzz.WRatio, score_cutoff=thr)
                if r:
                    fix[v] = lut[r[0]]
        new = s.map(fix).fillna(s)
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, "canonical_fuzzy_match", int(chg.sum()), f"threshold {thr}")
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Standardize",
                    function_name="standardize_category_mappings",
                    action="Fuzzy Category Matched",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason=f"Fuzzy matched misspelled category '{s.loc[idx]}' to canonical '{new.loc[idx]}' (similarity threshold: {thr}%).",
                )
        s = new
    return s


def coerce_numeric_values(s, col, target_type="float", audit=None, tracker=None):
    """Separate function: strip currency, convert numeric, and round integers."""
    if is_text(s):
        mask = s.notna()
        new = s.copy()
        new[mask] = s[mask].astype(str).str.replace(r"[,$₹€£\s]", "", regex=True)
        chg = s.notna() & (s != new)
        if audit is not None:
            audit.log("standardize", col, "strip_currency_and_separators", int(chg.sum()))
        if tracker is not None and chg.any():
            for idx in s.index[chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Coerce",
                    function_name="coerce_numeric_values",
                    action="Currency/Separators Stripped",
                    column=col,
                    before=s.loc[idx],
                    after=new.loc[idx],
                    reason=f"Removed currency symbols and thousand comma separators from '{col}'.",
                )
        s = new

    num = pd.to_numeric(s, errors="coerce").astype("float64")
    lost = s.notna() & num.isna()
    if audit is not None:
        audit.log("coerce", col, "unparseable_number_to_missing", int(lost.sum()))
    if tracker is not None and lost.any():
        for idx in s.index[lost]:
            tracker.record(
                row_id=idx + 1,
                stage="Coerce",
                function_name="coerce_numeric_values",
                action="Unparseable Number Nullified",
                column=col,
                before=s.loc[idx],
                after="<NaN>",
                reason=f"Unparseable non-numeric value '{s.loc[idx]}' in '{col}' coerced to NaN.",
            )

    if target_type == "int":
        rounded = num.round()
        round_chg = num.notna() & (rounded != num)
        if audit is not None:
            audit.log("coerce", col, "round_to_integer", int(round_chg.sum()))
        if tracker is not None and round_chg.any():
            for idx in num.index[round_chg]:
                tracker.record(
                    row_id=idx + 1,
                    stage="Coerce",
                    function_name="coerce_numeric_values",
                    action="Integer Rounded",
                    column=col,
                    before=num.loc[idx],
                    after=rounded.loc[idx],
                    reason=f"Rounded float value {num.loc[idx]} to nearest whole integer {rounded.loc[idx]}.",
                )
        num = rounded

    return num, lost


def coerce_datetime_values(s, col, date_formats=None, audit=None, tracker=None):
    """Separate function: parse date strings into standard datetimes."""
    d = s if pd.api.types.is_datetime64_any_dtype(s) else parse_dates(s, date_formats)
    lost = s.notna() & d.isna()
    if audit is not None:
        audit.log("coerce", col, "unparseable_date_to_missing", int(lost.sum()))
    if tracker is not None and lost.any():
        for idx in s.index[lost]:
            tracker.record(
                row_id=idx + 1,
                stage="Coerce",
                function_name="coerce_datetime_values",
                action="Unparseable Date Nullified",
                column=col,
                before=s.loc[idx],
                after="<NaN>",
                reason=f"Date string '{s.loc[idx]}' could not be parsed with configured formats and was coerced to NaN.",
            )
    return d, lost


def coerce_boolean_values(s, col, audit=None, tracker=None):
    """Separate function: parse boolean representations."""
    m = s.astype(str).str.strip().str.lower().map(BOOL).astype(object).where(s.notna())
    lost = s.notna() & m.isna()
    if audit is not None:
        audit.log("coerce", col, "unparseable_bool_to_missing", int(lost.sum()))
    if tracker is not None and lost.any():
        for idx in s.index[lost]:
            tracker.record(
                row_id=idx + 1,
                stage="Coerce",
                function_name="coerce_boolean_values",
                action="Unparseable Boolean Nullified",
                column=col,
                before=s.loc[idx],
                after="<NaN>",
                reason=f"Value '{s.loc[idx]}' is not a recognized boolean representation; coerced to NaN.",
            )
    return m, lost


def clean_column(df, col, spec, cfg, audit, reasons, tracker=None):
    """Orchestrates cleaning of a single column across formatting, mapping, and type coercion."""
    s = df[col]
    t = spec.get("type", "string")
    lost = pd.Series(False, index=s.index)

    if is_text(s):
        s = clean_text_formatting(s, col, spec, audit=audit, tracker=tracker)
        if spec.get("validate") == "phone":
            cc = cfg["defaults"]["phone_country_code"]
            s = format_phone_numbers(s, col, country_code=cc, audit=audit, tracker=tracker)
        elif spec.get("validate") == "email" or spec.get("email_autocorrect"):
            s = sanitize_email_addresses(s, col, auto_correct_domain=True, audit=audit, tracker=tracker)
        elif spec.get("validate") == "postal_code" or spec.get("postal_code"):
            s = normalize_postal_codes(s, col, audit=audit, tracker=tracker)
        s = standardize_category_mappings(s, col, spec, cfg, audit=audit, tracker=tracker)

    if spec.get("pii"):
        s = mask_sensitive_pii(s, col, mode=spec.get("pii", "mask"), audit=audit, tracker=tracker)

    if t in ("int", "float"):
        s, lost = coerce_numeric_values(s, col, target_type=t, audit=audit, tracker=tracker)
    elif t == "date":
        s, lost = coerce_datetime_values(s, col, date_formats=spec.get("format"), audit=audit, tracker=tracker)
    elif t == "bool":
        s, lost = coerce_boolean_values(s, col, audit=audit, tracker=tracker)

    bad = invalid_mask(s, spec)
    if audit is not None:
        audit.log("validate", col, "invalid_value_to_missing", int(bad.sum()))

    if tracker is not None and bad.any():
        for idx in df.index[bad]:
            orig_val = df.loc[idx, col]
            tracker.record(
                row_id=idx + 1,
                stage="Validate",
                function_name="clean_column",
                action="Invalid Value Nullified",
                column=col,
                before=orig_val,
                after="<NaN>",
                reason=f"Value '{orig_val}' violated validation constraints (min/max/regex) for column '{col}'.",
            )

    if spec.get("required"):
        for i in df.index[bad | lost]:
            reasons[i].append(f"invalid_{col}")

    df[col] = s.mask(bad)
    return df


def cast_types(df, cfg):
    for c, spec in cfg["columns"].items():
        if c not in df.columns:
            continue
        t = spec.get("type", "string")
        if t == "int":
            df[c] = pd.to_numeric(df[c], errors="coerce").round().astype("Int64")
        elif t == "float":
            df[c] = pd.to_numeric(df[c], errors="coerce").astype("float64")
        elif t == "bool":
            df[c] = df[c].astype("boolean")
    return df
