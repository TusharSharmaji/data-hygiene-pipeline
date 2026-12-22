import argparse
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import wilcoxon
from sklearn.datasets import fetch_california_housing, fetch_openml, load_breast_cancer, load_diabetes, load_wine

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from hygiene.learned import run_method, select

DATASETS = [
    "california",
    "cancer",
    "wine",
    "diabetes_sk",
    "pima",
    "banknote",
    "transfusion",
    "ilpd",
    "vehicle",
    "segment",
    "ionosphere",
    "glass",
]


def load_dataset(name):
    if name == "california":
        df = fetch_california_housing(as_frame=True).data.iloc[:3000]
    elif name == "cancer":
        df = load_breast_cancer(as_frame=True).data
    elif name == "wine":
        df = load_wine(as_frame=True).data
    elif name == "diabetes_sk":
        df = load_diabetes(as_frame=True).data
    elif name == "pima":
        df = fetch_openml("diabetes", version=1, as_frame=True, parser="auto").data
    elif name == "banknote":
        df = fetch_openml("banknote-authentication", version=1, as_frame=True, parser="auto").data
    elif name == "transfusion":
        df = fetch_openml("blood-transfusion-service-center", version=1, as_frame=True, parser="auto").data
    elif name == "ilpd":
        df = fetch_openml("ilpd", version=1, as_frame=True, parser="auto").data
    elif name == "vehicle":
        df = fetch_openml("vehicle", version=1, as_frame=True, parser="auto").data
    elif name == "segment":
        df = fetch_openml("segment", version=1, as_frame=True, parser="auto").data
    elif name == "ionosphere":
        df = fetch_openml("ionosphere", version=1, as_frame=True, parser="auto").data
    elif name == "glass":
        df = fetch_openml("glass", version=1, as_frame=True, parser="auto").data
    else:
        raise ValueError(f"unknown dataset: {name}")

    df = pd.DataFrame(df).copy()
    for c in df.columns:
        if not pd.api.types.is_numeric_dtype(df[c]):
            df[c] = pd.factorize(df[c])[0]
    df = df.loc[:, df.nunique() > 1]
    if len(df) > 3000:
        df = df.iloc[:3000]
    arr = df.to_numpy(dtype=float)
    mu = np.nanmean(arr, axis=0)
    sd = np.nanstd(arr, axis=0)
    sd = np.where(~np.isfinite(sd) | (sd == 0), 1.0, sd)
    mu = np.where(np.isfinite(mu), mu, 0.0)
    return (arr - mu) / sd


def make_mcar(Z, rate, rng):
    n, d = Z.shape
    m = rng.random((n, d)) < rate
    for i in np.where(m.all(axis=1))[0]:
        m[i, rng.integers(0, d)] = False
    for j in np.where(m.all(axis=0))[0]:
        m[rng.integers(0, n), j] = False
    return m


def make_mar(Z, rate, rng):
    n, d = Z.shape
    m = np.zeros((n, d), dtype=bool)
    for j in range(d):
        k = (j + 1) % d
        col = Z[:, k]
        sd = np.std(col)
        z = (col - np.mean(col)) / (sd if sd > 0 else 1.0)
        p = 1.0 / (1.0 + np.exp(-z))
        p = np.clip(p * (rate / max(1e-5, p.mean())), 0.01, 0.95)
        m[:, j] = rng.random(n) < p
    for i in np.where(m.all(axis=1))[0]:
        m[i, rng.integers(0, d)] = False
    for j in np.where(m.all(axis=0))[0]:
        m[rng.integers(0, n), j] = False
    return m


def run_experiment(datasets, mechanisms, rates, seeds, out_csv):
    results = []
    total = len(datasets) * len(mechanisms) * len(rates) * len(seeds)
    count = 0

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for dname in datasets:
            Z = load_dataset(dname)
            for mech in mechanisms:
                for rate in rates:
                    for seed in seeds:
                        count += 1
                        rng = np.random.default_rng(seed)
                        if mech == "mcar":
                            mask = make_mcar(Z, rate, rng)
                        else:
                            mask = make_mar(Z, rate, rng)

                        Z_eval = Z.copy()
                        Z_eval[mask] = np.nan
                        truth = Z[mask]

                        t0 = time.time()
                        sel = select(Z_eval, seed, t0 + 60)
                        if sel is None or not sel[0]:
                            continue
                        scores = sel[0]
                        chosen = min(scores, key=scores.get)

                        rmses = {}
                        for m in ("mean", "knn", "mice", "dae"):
                            try:
                                filled = run_method(m, Z_eval, Z_eval, seed, time.time() + 60)
                                err = filled[mask] - truth
                                rmses[m] = float(np.sqrt(np.mean(err ** 2)))
                            except Exception:
                                rmses[m] = float("nan")

                        row = {
                            "dataset": dname,
                            "mechanism": mech,
                            "rate": rate,
                            "seed": seed,
                            "selected": chosen,
                            "rmse_selected": rmses.get(chosen, float("nan")),
                            "rmse_mice": rmses.get("mice", float("nan")),
                            "rmse_dae": rmses.get("dae", float("nan")),
                            "rmse_oracle": min(v for v in rmses.values() if np.isfinite(v)),
                            "rmse_mean": rmses.get("mean", float("nan")),
                            "rmse_knn": rmses.get("knn", float("nan")),
                        }
                        results.append(row)
                        print(
                            f"[{count}/{total}] {dname:<12} {mech} {int(rate * 100)}% s{seed}: "
                            f"sel={chosen} (rmse={row['rmse_selected']:.3f}) "
                            f"mice={row['rmse_mice']:.3f} dae={row['rmse_dae']:.3f} "
                            f"oracle={row['rmse_oracle']:.3f}"
                        )

    df_res = pd.DataFrame(results)
    out_path = Path(out_csv)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df_res.to_csv(out_path, index=False)
    print(f"\nSaved results to {out_path}")
    print_summary(df_res)
    return df_res


def safe_wilcoxon(x, y):
    diff = x - y
    valid = np.isfinite(diff) & (diff != 0)
    if valid.sum() < 5:
        return float("nan"), float("nan")
    try:
        res = wilcoxon(x[valid], y[valid])
        return float(res.statistic), float(res.pvalue)
    except Exception:
        return float("nan"), float("nan")


def print_summary(df):
    valid = df.dropna(subset=["rmse_selected", "rmse_mice", "rmse_dae", "rmse_oracle"])
    n = len(valid)
    print(f"\n{'=' * 75}\nEVALUATION SUMMARY ({n} runs)\n{'=' * 75}")

    stats = []
    for col in ("rmse_mean", "rmse_knn", "rmse_mice", "rmse_dae", "rmse_selected", "rmse_oracle"):
        stats.append(
            {
                "Method": col.replace("rmse_", "").capitalize(),
                "Mean RMSE": valid[col].mean(),
                "Std RMSE": valid[col].std(),
                "Median RMSE": valid[col].median(),
            }
        )
    print(pd.DataFrame(stats).to_string(index=False))

    print("\nWin Counts (Lowest RMSE among candidate methods):")
    methods = ["mean", "knn", "mice", "dae"]
    wins = {m: 0 for m in methods}
    for _, row in valid.iterrows():
        vals = {m: row[f"rmse_{m}"] for m in methods if np.isfinite(row[f"rmse_{m}"])}
        best = min(vals, key=vals.get)
        wins[best] += 1
    for m, count in wins.items():
        print(f"  {m.upper():<6}: {count:3d} wins ({count / n * 100:5.1f}%)")

    print("\nSelector Decisions:")
    for m, count in valid["selected"].value_counts().items():
        print(f"  Chose {m.upper():<6}: {count:3d} times ({count / n * 100:5.1f}%)")

    matched_oracle = (valid["rmse_selected"] == valid["rmse_oracle"]).sum()
    print(f"  Matched Oracle: {matched_oracle:3d} / {n} ({matched_oracle / n * 100:5.1f}%)")

    print("\nHead-to-Head Comparisons:")
    sel_vs_dae_win = (valid["rmse_selected"] < valid["rmse_dae"]).sum()
    sel_vs_dae_tie = (valid["rmse_selected"] == valid["rmse_dae"]).sum()
    sel_vs_dae_loss = (valid["rmse_selected"] > valid["rmse_dae"]).sum()
    print(f"  Selected vs Always-DAE  : {sel_vs_dae_win} wins, {sel_vs_dae_tie} ties, {sel_vs_dae_loss} losses")

    sel_vs_mice_win = (valid["rmse_selected"] < valid["rmse_mice"]).sum()
    sel_vs_mice_tie = (valid["rmse_selected"] == valid["rmse_mice"]).sum()
    sel_vs_mice_loss = (valid["rmse_selected"] > valid["rmse_mice"]).sum()
    print(f"  Selected vs Always-MICE : {sel_vs_mice_win} wins, {sel_vs_mice_tie} ties, {sel_vs_mice_loss} losses")

    dae_vs_mice_win = (valid["rmse_dae"] < valid["rmse_mice"]).sum()
    dae_vs_mice_tie = (valid["rmse_dae"] == valid["rmse_mice"]).sum()
    dae_vs_mice_loss = (valid["rmse_dae"] > valid["rmse_mice"]).sum()
    print(f"  Always-DAE vs Always-MICE: {dae_vs_mice_win} wins, {dae_vs_mice_tie} ties, {dae_vs_mice_loss} losses")

    print("\nWilcoxon Signed-Rank Tests:")
    w_stat, p_val = safe_wilcoxon(valid["rmse_selected"], valid["rmse_dae"])
    print(f"  Selected vs Always-DAE  : stat={w_stat:.1f}, p={p_val:.4g}")

    w_stat, p_val = safe_wilcoxon(valid["rmse_selected"], valid["rmse_mice"])
    print(f"  Selected vs Always-MICE : stat={w_stat:.1f}, p={p_val:.4g}")

    w_stat, p_val = safe_wilcoxon(valid["rmse_dae"], valid["rmse_mice"])
    print(f"  Always-DAE vs Always-MICE: stat={w_stat:.1f}, p={p_val:.4g}")

    w_stat, p_val = safe_wilcoxon(valid["rmse_selected"], valid["rmse_oracle"])
    print(f"  Selected vs Oracle      : stat={w_stat:.1f}, p={p_val:.4g}")
    print(f"{'=' * 75}\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--datasets", nargs="+", default=DATASETS)
    parser.add_argument("--mechanisms", nargs="+", default=["mcar", "mar"])
    parser.add_argument("--rates", nargs="+", type=float, default=[0.10, 0.25, 0.40])
    parser.add_argument("--seeds", nargs="+", type=int, default=[42, 43, 44])
    parser.add_argument("--out", default="experiments/selector_evaluation.csv")
    args = parser.parse_args()

    run_experiment(args.datasets, args.mechanisms, args.rates, args.seeds, args.out)


if __name__ == "__main__":
    main()
