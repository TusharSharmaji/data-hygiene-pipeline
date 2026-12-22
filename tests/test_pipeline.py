import io

import pandas as pd
import pytest

from hygiene import load, run
from hygiene.audit import Audit
from hygiene.clean import normalize, snake_columns, to_phone
from hygiene.config import prepare_config
from hygiene.synth import generate
from hygiene.validate import invalid_mask, parse_dates

CFG = {
    "rename": {"e_mail": "email"},
    "columns": {
        "id": {"type": "string", "required": True},
        "name": {"type": "string", "case": "title"},
        "email": {"type": "string", "validate": "email", "required": True},
        "phone": {"type": "string", "validate": "phone"},
        "age": {"type": "int", "min": 0, "max": 120, "missing": "median", "flag": True},
        "country": {
            "type": "category",
            "canonical": ["India", "United States"],
            "mapping": {"usa": "United States", "u.s.a.": "United States"},
        },
        "joined": {"type": "date", "format": ["%Y-%m-%d", "%d/%m/%Y"]},
        "spend": {"type": "float", "min": 0},
    },
    "dedupe": {"keys": ["email"], "fuzzy": {"columns": ["name"], "block_on": ["phone"], "threshold": 90}},
    "outliers": {"method": "iqr", "columns": ["spend"], "action": "flag"},
}


def frame(rows):
    return pd.DataFrame(rows, columns=["ID", "Name", "E-mail", "Phone", "Age", "Country", "Joined", "Spend"]).astype(str)


@pytest.fixture
def messy():
    return frame(
        [
            ["1", "  alice smith ", "ALICE@X.COM", "98765 43210", "30", "usa", "2023-01-05", "$1,200.50"],
            ["2", "Bob Lee", "bob@x.com", "+91-90000-11111", "N/A", "india", "05/02/2023", "900"],
            ["3", "Alice Smith", "alice@x.com", "9876543210", "31", "U.S.A.", "2023-01-05", "1,250"],
            ["4", "Alise Smith", "alice2@y.com", "+919876543210", "29", "Indai", "2023-01-06", "1000"],
            ["", "No Id", "noid@x.com", "9111122223", "40", "India", "2023-01-07", "100"],
            ["6", "Bad Mail", "not-an-email", "9111122224", "200", "India", "garbage", "abc"],
            ["7", "Carl Roe", "carl@x.com", "123", "50", "India", "2023-02-01", "50000"],
            ["8", "Dina Poe", "dina@x.com", "9333344445", "35", "India", "2023-02-02", "1100"],
        ]
    )


def test_snake_and_rename():
    df = snake_columns(pd.DataFrame(columns=[" Full Name ", "E-mail", "E-mail"]), {"e_mail": "email"}, Audit())
    assert list(df.columns) == ["full_name", "email", "e_mail_1"]


def test_null_tokens_and_trim():
    df = normalize(pd.DataFrame({"a": ["  x  ", "N/A", "", "null", "y"]}), {"n/a", "", "null"}, Audit())
    assert df["a"].tolist()[0] == "x" and df["a"].isna().sum() == 3


@pytest.mark.parametrize(
    "raw,expected",
    [("98765 43210", "+919876543210"), ("09876543210", "+919876543210"), ("+1 (415) 555-2671", "+14155552671"), ("123", "123")],
)
def test_phone(raw, expected):
    assert to_phone(raw, "91") == expected


def test_multi_format_dates():
    s = pd.Series(["2023-01-05", "05/02/2023", "nope", None])
    d = parse_dates(s, ["%Y-%m-%d", "%d/%m/%Y"])
    assert d.iloc[0] == pd.Timestamp("2023-01-05") and d.iloc[1] == pd.Timestamp("2023-02-05")
    assert d.isna().tolist() == [False, False, True, True]


def test_invalid_mask_rules():
    assert invalid_mask(pd.Series(["a@b.com", "bad", None]), {"validate": "email"}).tolist() == [False, True, False]
    assert invalid_mask(pd.Series([5, -1, 200, None]), {"type": "int", "min": 0, "max": 120}).tolist() == [False, True, True, False]


def test_end_to_end(messy):
    original = messy.copy()
    r = run(messy, CFG)
    pd.testing.assert_frame_equal(messy, original)
    clean = r.clean
    assert len(clean) + len(r.rejected) + (len(messy) - len(clean) - len(r.rejected)) == len(messy)
    assert clean["email"].is_unique
    assert set(clean["country"].dropna()) <= {"India", "United States"}
    assert clean["name"].str.istitle().all()
    assert str(clean["age"].dtype) == "Int64"
    assert clean["age"].notna().all()
    assert "age_was_missing" in clean.columns
    reasons = " ".join(r.rejected["reject_reason"])
    assert "missing_id" in reasons and "invalid_email" in reasons and "duplicate_exact" in reasons
    assert "duplicate_fuzzy" in reasons
    assert r.after["overall"] > r.before["overall"]
    assert r.rejected["row_id"].is_unique


def test_survivor_is_most_complete():
    df = frame([["1", "A One", "a@x.com", "", "", "India", "", ""], ["2", "A One", "A@x.com", "9876543210", "30", "India", "2023-01-01", "10"]])
    r = run(df, {**CFG, "dedupe": {"keys": ["email"]}, "outliers": None})
    assert r.clean["id"].tolist() == ["2"]


def test_outlier_cap():
    df = frame([[str(i), f"N{i}", f"n{i}@x.com", "", "30", "India", "2023-01-01", str(v)] for i, v in enumerate([10, 11, 12, 11, 10, 12, 9, 1000])])
    r = run(df, {**CFG, "outliers": {"method": "iqr", "columns": ["spend"], "action": "cap"}})
    assert r.clean["spend"].max() < 100


def test_idempotent():
    raw = generate(800, seed=7)
    cfg = {
        "rename": {"e_mail": "email", "phone_number": "phone"},
        "columns": {
            "customer_id": {"type": "string", "required": True},
            "full_name": {"type": "string", "case": "title"},
            "email": {"type": "string", "validate": "email", "required": True},
            "phone": {"type": "string", "validate": "phone"},
            "age": {"type": "int", "min": 18, "max": 100, "missing": "median"},
            "country": {"type": "category", "canonical": ["India", "United States", "United Kingdom", "Canada", "Australia"]},
            "signup_date": {"type": "date", "format": ["%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%b %d, %Y"]},
            "annual_spend": {"type": "float", "min": 0, "missing": "median"},
            "is_active": {"type": "bool"},
        },
        "dedupe": {"keys": ["email"], "fuzzy": {"columns": ["full_name"], "block_on": ["phone"]}},
    }
    first = run(raw, cfg).clean
    again = run(load(io.StringIO(first.to_csv(index=False)), "x.csv"), cfg)
    cols = list(cfg["columns"])
    assert first[cols].to_csv(index=False) == again.clean[cols].to_csv(index=False)
    assert len(again.rejected) == 0


def test_score_improves_on_synthetic():
    cfg = {
        "rename": {"e_mail": "email"},
        "columns": {
            "email": {"type": "string", "validate": "email", "required": True},
            "age": {"type": "int", "min": 18, "max": 100, "missing": "median"},
            "signup_date": {"type": "date", "format": ["%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%b %d, %Y"]},
        },
        "dedupe": {"keys": ["email"]},
    }
    r = run(generate(1500, seed=1), cfg)
    assert r.after["overall"] > r.before["overall"] and r.after["validity"] == 1.0 and r.after["uniqueness"] == 1.0


def test_bad_type_rejected():
    with pytest.raises(ValueError):
        prepare_config({"columns": {"a": {"type": "money"}}})


def test_dedupe_disabled(messy):
    r = run(messy, {**CFG, "dedupe": False})
    assert not r.rejected["reject_reason"].str.contains("duplicate").any()


def test_footnotes_not_imputed_over_real_values():
    df = pd.DataFrame({"gross": ["$229,100,000[b]", "$100", "$200", "$300"], "tour": ["Sticky Tour ‡[4][a]", "Red Tour *", "Plain", "Other[1]"], "ref": ["[1]", "[2]", "[3]", "[4]"]})
    cfg = {"columns": {"gross": {"type": "float", "missing": "median"}, "tour": {"type": "string", "strip_footnotes": True}}}
    r = run(df, cfg)
    assert r.clean["gross"].tolist() == [229100000.0, 100.0, 200.0, 300.0]
    assert r.clean["tour"].tolist() == ["Sticky Tour", "Red Tour", "Plain", "Other"]


def test_autoconfig_handles_footnoted_numbers():
    from hygiene.autoconfig import infer_config

    df = pd.DataFrame({"peak": ["1[4]", "2[7]", "", "3"] * 5, "ref": ["[1]", "[2]", "[3]", "[4]"] * 5, "name": ["A †", "B ‡[a]", "C", "D"] * 5})
    cfg = infer_config(df)
    assert cfg["columns"]["peak"]["type"] == "int"
    assert "strip_footnotes" not in cfg["columns"]["ref"]
    assert cfg["columns"]["name"]["strip_footnotes"] is True
    assert "missing" not in cfg["columns"]["peak"]


def test_excel_multi_sheet_selection():
    from hygiene.ingest import excel_sheets, load

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame({"col_a": [1, 2]}).to_excel(writer, sheet_name="Alpha", index=False)
        pd.DataFrame({"col_b": [3, 4]}).to_excel(writer, sheet_name="Beta", index=False)

    buf.seek(0)
    sheets = excel_sheets(buf, "test.xlsx")
    assert sheets == ["Alpha", "Beta"]

    buf.seek(0)
    df_beta = load(buf, "test.xlsx", sheet="Beta")
    assert list(df_beta.columns) == ["col_b"]
    assert len(df_beta) == 2


def test_unsupported_file_type_raises():
    from hygiene.ingest import load

    buf = io.StringIO("sample text")
    with pytest.raises(ValueError, match="unsupported file type"):
        load(buf, "data.docx")


def test_empty_file_raises():
    from hygiene.ingest import load

    buf = io.StringIO("")
    with pytest.raises(ValueError, match="file is empty"):
        load(buf, "empty.csv")

