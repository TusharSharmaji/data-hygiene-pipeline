import pandas as pd
import pytest

from hygiene import (
    WorkTracker,
    clean_text_formatting,
    coerce_numeric_values,
    format_phone_numbers,
    handle_outliers,
    impute_missing_values,
    mask_sensitive_pii,
    normalize_postal_codes,
    normalize_whitespace_and_nulls,
    remove_exact_duplicates,
    remove_fuzzy_duplicates,
    run,
    sanitize_email_addresses,
    standardize_category_mappings,
    standardize_column_names,
    validate_and_quarantine_rows,
)


def test_standardize_column_names():
    tracker = WorkTracker()
    df = pd.DataFrame(columns=[" First Name ", "E-mail", "E-mail"])
    cleaned = standardize_column_names(df, rename={"e_mail": "contact_email"}, tracker=tracker)
    assert list(cleaned.columns) == ["first_name", "contact_email", "e_mail_1"]


def test_normalize_whitespace_and_nulls():
    tracker = WorkTracker()
    df = pd.DataFrame({"notes": ["  clean  ", "N/A", "keep", "null", "  two  spaces  "]})
    cleaned = normalize_whitespace_and_nulls(df, null_tokens={"n/a", "null"}, tracker=tracker)
    assert cleaned["notes"].iloc[0] == "clean"
    assert pd.isna(cleaned["notes"].iloc[1])
    assert pd.isna(cleaned["notes"].iloc[3])
    assert cleaned["notes"].iloc[4] == "two spaces"

    log = tracker.frame()
    actions = set(log["action"])
    assert "Whitespace Trimmed" in actions
    assert "Null Token Converted" in actions
    assert any("leading/trailing" in r for r in log["reason"])
    assert any("placeholder token" in r for r in log["reason"])


def test_clean_text_formatting():
    tracker = WorkTracker()
    df = pd.DataFrame({"name": ["Alice Smith [1]", "bob jones*", "CHARLIE BROWN"]})
    spec = {"strip_footnotes": True, "case": "title"}
    cleaned = clean_text_formatting(df, "name", spec, tracker=tracker)
    assert cleaned["name"].iloc[0] == "Alice Smith"
    assert cleaned["name"].iloc[1] == "Bob Jones"
    assert cleaned["name"].iloc[2] == "Charlie Brown"

    log = tracker.frame()
    assert any("Footnote" in a for a in log["action"])
    assert any("Case Converted" in a for a in log["action"])


def test_format_phone_numbers():
    tracker = WorkTracker()
    df = pd.DataFrame({"phone": ["9876543210", "+1 415 555 2671"]})
    cleaned = format_phone_numbers(df, "phone", country_code="91", tracker=tracker)
    assert cleaned["phone"].iloc[0] == "+919876543210"
    log = tracker.frame()
    assert "Phone Formatted" in set(log["action"])
    assert "E.164" in log["reason"].iloc[0]


def test_standardize_category_mappings():
    tracker = WorkTracker()
    df = pd.DataFrame({"country": ["usa", "u.s.a.", "Indai", "India"]})
    spec = {
        "mapping": {"usa": "United States", "u.s.a.": "United States"},
        "canonical": ["United States", "India"],
        "fuzzy_threshold": 75,
    }
    cfg = {"defaults": {"fuzzy_threshold": 75}}
    cleaned = standardize_category_mappings(df, "country", spec, cfg, tracker=tracker)
    assert cleaned["country"].iloc[0] == "United States"
    assert cleaned["country"].iloc[1] == "United States"
    assert cleaned["country"].iloc[2] == "India"
    assert cleaned["country"].iloc[3] == "India"

    log = tracker.frame()
    assert "Category Mapped" in set(log["action"])
    assert "Fuzzy Category Matched" in set(log["action"])


def test_coerce_numeric_values():
    tracker = WorkTracker()
    df = pd.DataFrame({"price": ["$1,200.75", "950", "abc", "50.8"]})
    cleaned, lost = coerce_numeric_values(df, "price", target_type="int", tracker=tracker)
    assert cleaned["price"].iloc[0] == 1201.0
    assert cleaned["price"].iloc[1] == 950.0
    assert pd.isna(cleaned["price"].iloc[2])
    assert cleaned["price"].iloc[3] == 51.0
    assert bool(lost.iloc[2]) is True

    log = tracker.frame()
    actions = set(log["action"])
    assert "Currency/Separators Stripped" in actions
    assert "Unparseable Number Nullified" in actions
    assert "Integer Rounded" in actions


def test_remove_exact_duplicates():
    tracker = WorkTracker()
    df = pd.DataFrame({"email": ["a@x.com", "b@x.com", "a@x.com"], "score": [10, 20, 10]})
    spec = {"keys": ["email"], "keep": "most_complete"}
    cleaned, dups = remove_exact_duplicates(df, spec, tracker=tracker)
    assert len(cleaned) == 2
    assert 2 in dups
    log = tracker.frame()
    assert "Exact Duplicate Removed" in set(log["action"])
    assert "surviving row #1" in log["reason"].iloc[0]


def test_handle_outliers():
    tracker = WorkTracker()
    df = pd.DataFrame({"val": [10.0, 12.0, 11.0, 10.5, 11.5, 1000.0]})
    spec = {"method": "iqr", "action": "cap", "columns": ["val"]}
    cfg = {"columns": {"val": {"type": "float"}}, "defaults": {"iqr_k": 1.5}}
    cleaned, drops = handle_outliers(df, spec, cfg, tracker=tracker)
    assert cleaned["val"].iloc[5] < 100.0
    log = tracker.frame()
    assert "Outlier Capped" in set(log["action"])
    assert "IQR bounds" in log["reason"].iloc[0]


def test_impute_missing_values():
    tracker = WorkTracker()
    df = pd.DataFrame({"age": [20.0, 30.0, 40.0, None]})
    cfg = {"columns": {"age": {"type": "int", "missing": "median"}}}
    cleaned, drops = impute_missing_values(df, cfg, tracker=tracker)
    assert cleaned["age"].iloc[3] == 30.0
    log = tracker.frame()
    assert "Value Added (Statistical Impute)" in set(log["action"])
    assert "imputed with median" in log["reason"].iloc[0]


def test_pipeline_tracks_and_reasons():
    raw = pd.DataFrame(
        [
            ["1", " Alice ", "alice@x.com", "9876543210", "30", "$1,000"],
            ["2", "Bob", "bob@x.com", "9111122223", "N/A", "500"],
            ["3", "Alice", "alice@x.com", "9876543210", "30", "1000"],  # dup of row 1
            ["4", "", "bad-email", "123", "30", "200"],  # invalid required email
            ["5", "Carol", "carol@x.com", "9222233334", "32", "600"],
            ["6", "Dan", "dan@x.com", "9333344445", "34", "700"],
            ["7", "Eve", "eve@x.com", "9444455556", "35", "50000"],  # spend outlier
        ],
        columns=["ID", "Name", "Email", "Phone", "Age", "Spend"],
    )
    cfg = {
        "rename": {},
        "columns": {
            "id": {"type": "string", "required": True},
            "name": {"type": "string", "case": "title"},
            "email": {"type": "string", "validate": "email", "required": True},
            "phone": {"type": "string", "validate": "phone"},
            "age": {"type": "int", "missing": "median"},
            "spend": {"type": "float"},
        },
        "dedupe": {"keys": ["email"]},
        "outliers": {"method": "iqr", "columns": ["spend"], "action": "cap"},
    }

    result = run(raw, cfg)
    assert result.work_log is not None
    assert len(result.work_log) > 0
    assert result.row_summary is not None
    assert len(result.row_summary) == len(raw)

    log = result.work_log
    actions = set(log["action"])
    assert "Whitespace Trimmed" in actions
    assert "Null Token Converted" in actions
    assert "Exact Duplicate Removed" in actions
    assert "Value Added (Statistical Impute)" in actions
    assert "Outlier Capped" in actions

    # Verify reasons exist for every recorded work item
    assert (log["reason"].str.strip() != "").all()


def test_non_string_object_columns_do_not_raise_str_accessor_error():
    """Verify that object columns containing non-strings (ints, floats, bools) do not trigger AttributeError."""
    df = pd.DataFrame(
        {
            "id": [1, 2, 3],
            "score": [10.5, 20.0, None],
            "active": [True, False, True],
            "name": ["alice", "bob", "carol"],
        },
        dtype=object,
    )
    cfg = {
        "rename": {},
        "columns": {
            "id": {"type": "int", "required": True},
            "score": {"type": "float", "missing": "mean"},
            "active": {"type": "bool"},
            "name": {"type": "string", "case": "title"},
        },
        "dedupe": {"keys": ["id"]},
    }
    result = run(df, cfg)
    assert len(result.clean) == 3
    assert result.clean["name"].tolist() == ["Alice", "Bob", "Carol"]
    assert result.clean["score"].isna().sum() == 0


def test_sanitize_email_addresses():
    tracker = WorkTracker()
    df = pd.DataFrame({"email": ["<mailto:ALICE@GAMIL.COM>", "bob@yaho.co", "carol@domain.org"]})
    cleaned = sanitize_email_addresses(df, "email", auto_correct_domain=True, tracker=tracker)
    assert cleaned["email"].iloc[0] == "alice@gmail.com"
    assert cleaned["email"].iloc[1] == "bob@yahoo.com"
    assert cleaned["email"].iloc[2] == "carol@domain.org"

    log = tracker.frame()
    assert "Email Domain Typo Corrected" in set(log["action"])
    assert any("gmail.com" in r for r in log["reason"])


def test_normalize_postal_codes():
    tracker = WorkTracker()
    df = pd.DataFrame({"zip": ["1234", "94105", "123456789"]})
    cleaned = normalize_postal_codes(df, "zip", digits=5, tracker=tracker)
    assert cleaned["zip"].iloc[0] == "01234"
    assert cleaned["zip"].iloc[1] == "94105"
    assert cleaned["zip"].iloc[2] == "12345-6789"

    log = tracker.frame()
    assert "Postal Code Normalized" in set(log["action"])
    assert any("Padded" in r for r in log["reason"])


def test_mask_sensitive_pii():
    tracker = WorkTracker()
    df = pd.DataFrame({
        "card": ["4111222233334444", "5500111122223333"],
        "secret": ["top_secret_token", "confidential"],
    })
    cleaned = mask_sensitive_pii(df, "card", mode="mask", tracker=tracker)
    assert cleaned["card"].iloc[0] == "****-****-****-4444"
    assert cleaned["card"].iloc[1] == "****-****-****-3333"

    cleaned = mask_sensitive_pii(cleaned, "secret", mode="hash", tracker=tracker)
    assert len(cleaned["secret"].iloc[0]) == 16
    assert cleaned["secret"].iloc[0] != "top_secret_token"

    log = tracker.frame()
    assert "PII Masked" in set(log["action"])
    assert "PII Hashed" in set(log["action"])


def test_export_excel_and_sqlite(tmp_path):
    import sqlite3
    from pathlib import Path
    from hygiene.export import to_excel_workbook, to_sqlite_database

    df = pd.DataFrame({"name": ["Alice", "Bob"], "age": [30, 40]})
    cfg = {"rename": {}, "columns": {"name": {"type": "string"}, "age": {"type": "int"}}, "dedupe": {"keys": ["name"]}}
    res = run(df, cfg)

    # Test Excel
    excel_bytes = to_excel_workbook(res)
    assert len(excel_bytes) > 0
    assert excel_bytes.startswith(b"PK")  # Zip/Excel signature

    # Test SQLite
    db_file = tmp_path / "test.db"
    db_path = to_sqlite_database(res, db_file)
    assert Path(db_path).exists()
    conn = sqlite3.connect(db_path)
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table';").fetchall()]
    assert "clean_data" in tables
    assert "work_log" in tables
    conn.close()


