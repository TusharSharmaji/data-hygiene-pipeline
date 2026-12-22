import numpy as np
import pandas as pd
import pytest

from hygiene import learned, run
from hygiene.autoconfig import infer_config


def numeric_frame(n=300, seed=0):
    rng = np.random.default_rng(seed)
    a = rng.normal(size=n)
    df = pd.DataFrame({"a": a, "b": 2 * a + rng.normal(scale=0.3, size=n), "c": -a + rng.normal(scale=0.5, size=n), "d": rng.normal(size=n)})
    df["k"] = rng.integers(0, 5, size=n)
    holes = rng.random(df.shape) < 0.15
    out = df.astype(object).mask(holes, "N/A")
    return df, out.astype(str)


def cfg_for(raw, **imp):
    cfg = infer_config(raw, impute=True)
    cfg["imputation"].update(imp)
    return cfg


def test_dae_rule_matches_study():
    assert learned.dae_cfg(178) == (500, 64)
    assert learned.dae_cfg(3000) == (125, 128)
    assert learned.dae_cfg(1000) == (375, 64)
    assert learned.dae_cfg(100000)[0] == 100


def test_infer_config_default_does_not_impute():
    _, raw = numeric_frame()
    assert all("missing" not in s for s in infer_config(raw)["columns"].values())
    assert any(s.get("missing") == "auto" for s in infer_config(raw, impute=True)["columns"].values())


def test_infer_config_skips_id_like_and_mostly_missing():
    n = 100
    raw = pd.DataFrame({"id": [str(i) for i in range(n)], "x": [str(i % 7) for i in range(n)], "y": ["1.5"] * 30 + [""] * 70})
    cols = infer_config(raw, impute=True)["columns"]
    assert "missing" not in cols["id"]
    assert "missing" not in cols["y"]
    assert cols["x"].get("missing") == "auto"


def test_auto_imputes_flags_and_audits(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    truth, raw = numeric_frame()
    res = run(raw, cfg_for(raw))
    for c in ["a", "b", "c", "d"]:
        assert res.clean[c].isna().sum() == 0
        assert res.clean[f"{c}_was_imputed"].sum() == (raw[c] == "N/A").sum()
    rules = set(res.audit.loc[res.audit["step"] == "missing", "rule"])
    assert len(rules) == 1 and next(iter(rules)).startswith("impute_auto_")
    im = res.summary["imputation"]
    assert im["method"] in ("mean", "knn", "mice")
    assert "dae" in im["skipped"]
    assert set(im["scores"]) == {"mean", "knn", "mice"}


def test_imputed_values_are_better_than_mean_on_correlated_data(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    truth, raw = numeric_frame(n=400)
    res = run(raw, cfg_for(raw))
    m = (raw["b"] == "N/A").to_numpy()
    got = res.clean["b"].to_numpy()[m]
    assert np.sqrt(np.mean((got - truth["b"].to_numpy()[m]) ** 2)) < np.sqrt(np.mean((truth["b"].mean() - truth["b"].to_numpy()[m]) ** 2))


def test_values_stay_in_observed_range_and_ints_are_whole(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    _, raw = numeric_frame()
    res = run(raw, cfg_for(raw))
    obs = pd.to_numeric(raw["k"], errors="coerce").dropna()
    assert res.clean["k"].min() >= obs.min() and res.clean["k"].max() <= obs.max()
    assert str(res.clean["k"].dtype) == "Int64"


def test_off_switch_keeps_missing_and_logs():
    _, raw = numeric_frame()
    res = run(raw, cfg_for(raw, mode="off"))
    assert res.clean["a"].isna().sum() == (raw["a"] == "N/A").sum()
    assert "impute_off_kept_missing" in set(res.audit["rule"])
    assert not any(c.endswith("_was_imputed") for c in res.clean.columns)


def test_raw_unchanged_and_idempotent(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    _, raw = numeric_frame()
    before = raw.copy()
    cfg = cfg_for(raw)
    first = run(raw, cfg)
    second = run(raw, cfg)
    assert raw.equals(before)
    pd.testing.assert_frame_equal(first.clean, second.clean)


def test_single_numeric_column_falls_back_to_median():
    raw = pd.DataFrame({"x": [f"{i % 9}.5" if i % 5 else "" for i in range(60)], "t": ["a", "b"] * 30})
    res = run(raw, cfg_for(raw))
    assert res.clean["x"].isna().sum() == 0
    assert "impute_median" in set(res.audit["rule"])
    assert res.summary["imputation"]["method"] == "median"


def test_too_few_known_values_falls_back_to_median():
    raw = pd.DataFrame({"x": ["1", "2", "", "4"] * 10, "y": ["2", "", "5", "8"] * 10})
    res = run(raw, cfg_for(raw))
    assert res.clean[["x", "y"]].isna().sum().sum() == 0
    assert "impute_median" in set(res.audit["rule"])


def test_dae_path_is_scored_and_can_be_selected(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: True)
    calls = []

    def fake_dae(Xfit, Xall, seed, deadline):
        calls.append(Xall.shape)
        return learned.sk_impute("mice", Xfit, Xall, seed) * 0.99

    monkeypatch.setattr(learned, "dae_impute", fake_dae)
    _, raw = numeric_frame()
    res = run(raw, cfg_for(raw))
    assert "dae" in res.summary["imputation"]["scores"]
    assert len(calls) >= 1


def test_failed_imputer_is_skipped_not_fatal(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: True)

    def boom(*a, **k):
        raise TimeoutError("too slow")

    monkeypatch.setattr(learned, "dae_impute", boom)
    _, raw = numeric_frame()
    res = run(raw, cfg_for(raw))
    assert res.clean["a"].isna().sum() == 0
    assert "dae" in res.summary["imputation"]["skipped"]


def test_large_input_is_subsampled_for_fitting(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    monkeypatch.setattr(learned, "MAX_ROWS", 200)
    _, raw = numeric_frame(n=500)
    res = run(raw, cfg_for(raw))
    assert res.summary["imputation"]["fit_rows"] == 200
    assert res.clean["a"].isna().sum() == 0


def test_dae_runs_and_fills_when_torch_is_installed():
    pytest.importorskip("torch")
    import time

    rng = np.random.default_rng(0)
    X = rng.normal(size=(120, 4))
    X[:, 1] = X[:, 0] * 2
    Xm = X.copy()
    Xm[rng.random(X.shape) < 0.2] = np.nan
    out = learned.dae_impute(Xm, Xm, 0, time.time() + 60)
    assert np.isfinite(out).all()
    assert np.allclose(out[~np.isnan(Xm)], Xm[~np.isnan(Xm)])


def test_explain_untouched_reasons():
    from hygiene.autoconfig import explain_untouched

    df = pd.DataFrame(
        {
            "mostly_empty": ["1"] * 10 + [""] * 90,
            "id_col": [str(i) for i in range(100)],
            "const_col": ["42"] * 100,
            "normal_col": [str(i % 5) for i in range(100)],
        }
    )
    reasons = explain_untouched(df)
    assert "mostly_empty" in reasons and "50% empty" in reasons["mostly_empty"]
    assert "id_col" in reasons and "ID" in reasons["id_col"]
    assert "const_col" in reasons and "constant" in reasons["const_col"]
    assert "normal_col" not in reasons

    df_small = pd.DataFrame({"a": [1, 2, 3], "b": [4, 5, 6]})
    small_reasons = explain_untouched(df_small)
    assert "a" in small_reasons and "fewer than 30 rows" in small_reasons["a"]


def test_html_report_imputation_section(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    from hygiene.report import build_html

    truth, raw = numeric_frame(n=300)
    cfg = cfg_for(raw)
    res = run(raw, cfg)
    html_text = build_html(res, "test_report")
    assert "<h2>Learned Imputation Benchmark</h2>" in html_text
    assert "Selected model:" in html_text
    assert "Model RMSE Scores" in html_text
    assert "Expected Error per Column" in html_text


def test_progress_feedback_called(monkeypatch):
    monkeypatch.setattr(learned, "torch_ok", lambda: False)
    messages = []
    truth, raw = numeric_frame(n=300)
    cfg = cfg_for(raw)
    run(raw, cfg, progress_fn=messages.append)
    assert len(messages) > 0
    assert any("Imputation" in m or "imputer" in m or "validation" in m for m in messages)


def test_time_limit_stops_dae_early_message():
    pytest.importorskip("torch")
    import time

    X = np.random.normal(size=(100, 4))
    with pytest.raises(TimeoutError, match="time limit stopped DAE early"):
        learned.dae_impute(X, X, 42, time.time() - 10)


def test_categorical_mode_imputation_autoconfig():
    from hygiene.autoconfig import infer_config

    raw = pd.DataFrame(
        {
            "cat": ["apple", "banana", "apple", "apple", ""] * 20,
            "val": [str(i) for i in range(100)],
        }
    )
    cfg_off = infer_config(raw, impute=True, impute_categorical=False)
    assert cfg_off["columns"]["cat"]["type"] == "category"
    assert "missing" not in cfg_off["columns"]["cat"]

    cfg_on = infer_config(raw, impute=True, impute_categorical=True)
    assert cfg_on["columns"]["cat"]["type"] == "category"
    assert cfg_on["columns"]["cat"]["missing"] == "mode"
    assert cfg_on["columns"]["cat"]["flag"] is True

    res = run(raw, cfg_on)
    assert res.clean["cat"].isna().sum() == 0
    assert "cat_was_missing" in res.clean.columns
    assert (res.clean["cat_was_missing"] == (raw["cat"] == "")).all()
    assert "impute_mode" in set(res.audit["rule"])




