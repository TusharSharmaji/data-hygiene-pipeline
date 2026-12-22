import math
import time

import numpy as np
import pandas as pd

MAX_ROWS = 3000
MAX_COLS = 40
HOLD = 0.10
MIN_HOLD = 50
ORDER = ("mean", "knn", "mice", "dae")


def dae_cfg(n):
    return int(min(500, max(100, round(3000 / math.ceil(n / 128))))), (128 if n >= 2000 else 64)


def torch_ok():
    try:
        import torch  # noqa: F401
        return True
    except ImportError:
        return False


DAE_NOTES = {}


def dae_impute(Xfit, Xall, seed, deadline, progress_fn=None):
    import torch
    from torch import nn

    dev = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(seed)
    n, d = Xfit.shape
    epochs, h = dae_cfg(n)
    net = nn.Sequential(
        nn.Linear(2 * d, h), nn.ReLU(), nn.Linear(h, h // 2), nn.ReLU(), nn.Linear(h // 2, h), nn.ReLU(), nn.Linear(h, d)
    ).to(dev)

    def fwd(x, o):
        return net(torch.cat([x * o, o], dim=1))

    Xt = torch.tensor(np.nan_to_num(Xfit), dtype=torch.float32, device=dev)
    Ot = torch.tensor(~np.isnan(Xfit), dtype=torch.float32, device=dev)
    opt = torch.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=1e-5)
    done = 0
    for _ in range(epochs):
        if time.time() > deadline:
            break
        perm = torch.randperm(n, device=dev)
        for i in range(0, n, 128):
            idx = perm[i:i + 128]
            x, o = Xt[idx], Ot[idx]
            p = torch.empty(len(idx), 1, device=dev).uniform_(0.1, 0.5)
            drop = (torch.rand_like(o) < p) & (o > 0)
            pred = fwd(x, o * (~drop).float())
            loss = (((pred - x) ** 2) * drop.float()).sum() / drop.float().sum().clamp(min=1)
            opt.zero_grad()
            loss.backward()
            opt.step()
        done += 1
        if progress_fn and (done % 50 == 0 or done == epochs):
            progress_fn(f"DAE epoch {done}/{epochs}")
    if done < epochs:
        msg = f"time limit stopped DAE early after {done}/{epochs} epochs"
        DAE_NOTES["last"] = msg
        if progress_fn:
            progress_fn(msg)
    else:
        DAE_NOTES["last"] = None
    if done < max(10, epochs // 5):
        raise TimeoutError(f"time limit stopped DAE early after {done}/{epochs} epochs")
    net.eval()
    obs = ~np.isnan(Xall)
    with torch.no_grad():
        pred = fwd(
            torch.tensor(np.nan_to_num(Xall), dtype=torch.float32, device=dev),
            torch.tensor(obs, dtype=torch.float32, device=dev),
        ).cpu().numpy()
    return np.where(obs, Xall, pred)


def sk_impute(method, Xfit, Xall, seed):
    from sklearn.experimental import enable_iterative_imputer  # noqa: F401
    from sklearn.impute import IterativeImputer, KNNImputer, SimpleImputer

    imp = {
        "mean": SimpleImputer(strategy="mean", keep_empty_features=True),
        "knn": KNNImputer(n_neighbors=5, keep_empty_features=True),
        "mice": IterativeImputer(max_iter=10, random_state=seed, keep_empty_features=True),
    }[method]
    if Xfit is Xall:
        return imp.fit_transform(Xfit)
    return imp.fit(Xfit).transform(Xall)


def run_method(method, Xfit, Xall, seed, deadline, progress_fn=None):
    if method == "dae":
        try:
            return dae_impute(Xfit, Xall, seed, deadline, progress_fn=progress_fn)
        except TypeError:
            return dae_impute(Xfit, Xall, seed, deadline)
    return sk_impute(method, Xfit, Xall, seed)


def available():
    skipped = {}
    methods = list(ORDER)
    if not torch_ok():
        methods.remove("dae")
        skipped["dae"] = "torch not installed"
    return methods, skipped


def select(Z, seed, deadline, progress_fn=None):
    rng = np.random.default_rng(seed)
    cells = np.argwhere(~np.isnan(Z))
    k = int(len(cells) * HOLD)
    if k < MIN_HOLD:
        return None
    hit = cells[rng.choice(len(cells), k, replace=False)]
    r, c = hit[:, 0], hit[:, 1]
    Zm = Z.copy()
    Zm[r, c] = np.nan
    truth = Z[r, c]
    methods, skipped = available()
    scores, per_col = {}, {}
    for m in methods:
        if progress_fn:
            progress_fn(f"Scoring {m.upper()} on held-out validation cells...")
        try:
            err = run_method(m, Zm, Zm, seed, deadline, progress_fn)[r, c] - truth
            if not np.isfinite(err).all():
                raise ValueError("non-finite output")
            scores[m] = float(np.sqrt(np.mean(err ** 2)))
            per_col[m] = {int(j): float(np.sqrt(np.mean(err[c == j] ** 2))) for j in np.unique(c) if (c == j).sum() >= 5}
            if progress_fn:
                progress_fn(f"{m.upper()} scored validation RMSE: {scores[m]:.4f}")
        except Exception as e:
            skipped[m] = f"{type(e).__name__}: {e}"[:90]
            if progress_fn:
                progress_fn(f"{m.upper()} skipped: {skipped[m]}")
    return scores, per_col, skipped, k


def write_back(df, c, miss, vals, spec, opts, audit, rule, detail, tracker=None):
    s = pd.to_numeric(df[c], errors="coerce").astype(float)
    obs = s[~miss]
    vals = np.clip(vals, obs.min(), obs.max())
    if spec.get("type") == "int":
        vals = np.round(vals)
    out = s.to_numpy().copy()
    out[miss] = vals
    if opts["flag"]:
        df[f"{c}_was_imputed"] = miss
    df[c] = out
    audit.log("missing", c, rule, int(miss.sum()), detail)
    if tracker is not None and miss.any():
        method_name = rule.replace("impute_auto_", "").upper()
        miss_indices = df.index[miss]
        for idx, imp_val in zip(miss_indices, vals):
            val_str = f"{imp_val:.0f}" if spec.get("type") == "int" else f"{imp_val:.2f}"
            tracker.record(
                row_id=idx + 1,
                stage="Imputation",
                function_name="impute_learned_values",
                action="Value Added (Learned ML Impute)",
                column=c,
                before="<NaN>",
                after=val_str,
                reason=f"Missing numeric value in '{c}' imputed with {val_str} using auto-selected ML algorithm ({method_name}). {detail}",
            )


def median_fill(df, c, spec, opts, audit, reason, tracker=None):
    s = pd.to_numeric(df[c], errors="coerce").astype(float)
    miss = s.isna().to_numpy()
    if s.notna().any():
        write_back(df, c, miss, np.full(int(miss.sum()), s.median()), spec, opts, audit, "impute_median", f"fallback: {reason}", tracker=tracker)
    else:
        audit.log("missing", c, "impute_skipped", int(miss.sum()), "no observed values")


def apply(df, cfg, audit, tracker=None, progress_fn=None):
    cols = cfg["columns"]
    opts = cfg["imputation"]
    targets = [c for c, s in cols.items() if c in df.columns and s.get("missing") == "auto" and df[c].isna().any()]
    if not targets:
        return df, None
    if opts["mode"] == "off":
        for c in targets:
            audit.log("missing", c, "impute_off_kept_missing", int(df[c].isna().sum()), "imputation switched off")
        return df, {"method": None, "reason": "imputation switched off", "columns": {}}
    t0 = time.time()
    budget = float(opts["max_seconds"])
    seed = int(opts["seed"])
    num = {}
    for c, s in cols.items():
        if c in df.columns and s.get("type") in ("int", "float"):
            v = pd.to_numeric(df[c], errors="coerce").astype(float)
            n = v.notna().sum()
            if n and v.nunique() > 1 and not (s.get("type") == "int" and n > 20 and v.nunique() / n > 0.98 and c not in targets):
                num[c] = v
    usable = [c for c in targets if c in num]
    for c in targets:
        if c not in num:
            median_fill(df, c, cols[c], opts, audit, "column is constant or has no observed values", tracker=tracker)
    usable, overflow = usable[:MAX_COLS], usable[MAX_COLS:]
    names = usable + sorted((c for c in num if c not in usable), key=lambda c: num[c].isna().mean())[: max(0, MAX_COLS - len(usable))]
    if len(names) < 2 or len(df) < 30:
        for c in usable + overflow:
            median_fill(df, c, cols[c], opts, audit, "fewer than 2 numeric columns or 30 rows", tracker=tracker)
        return df, {"method": "median", "reason": "too little numeric data for learned imputation", "columns": {}}
    for c in overflow:
        median_fill(df, c, cols[c], opts, audit, f"more than {MAX_COLS} numeric columns", tracker=tracker)
    X = np.column_stack([num[c].to_numpy() for c in names])
    rng = np.random.default_rng(seed)
    pos = np.sort(rng.choice(len(X), MAX_ROWS, replace=False)) if len(X) > MAX_ROWS else np.arange(len(X))
    mu = np.nanmean(X[pos], axis=0)
    sd = np.nanstd(X[pos], axis=0)
    sd = np.where(~np.isfinite(sd) | (sd == 0), 1.0, sd)
    mu = np.where(np.isfinite(mu), mu, 0.0)
    Zall = (X - mu) / sd
    Zfit = Zall[pos]
    if progress_fn:
        progress_fn(f"Validating imputation algorithms on 10% masked sample across {len(names)} columns...")
    sel = select(Zfit, seed, t0 + 0.5 * budget, progress_fn)
    if sel is None or not sel[0]:
        for c in usable:
            median_fill(df, c, cols[c], opts, audit, "too few known values to validate a learned imputer", tracker=tracker)
        return df, {"method": "median", "reason": "too few known values to validate a learned imputer", "columns": {}}
    scores, per_col, skipped, k = sel
    chosen, filled = None, None
    for m in sorted(scores, key=scores.get):
        try:
            if progress_fn:
                progress_fn(f"Fitting chosen imputer: {m.upper()}...")
            out = run_method(m, Zfit, Zall, seed, t0 + budget, progress_fn)
            if np.isfinite(out).all():
                chosen, filled = m, out
                break
        except Exception as e:
            skipped[m] = f"final fit failed: {type(e).__name__}: {e}"[:90]
            if progress_fn:
                progress_fn(f"{m.upper()} final fit failed: {skipped[m]}")
    if chosen is None:
        for c in usable:
            median_fill(df, c, cols[c], opts, audit, "no learned imputer could be fitted", tracker=tracker)
        return df, {"method": "median", "reason": "no learned imputer could be fitted", "skipped": skipped, "columns": {}}
    ranking = ", ".join(f"{m} {scores[m]:.3f}" for m in sorted(scores, key=scores.get))
    info = {
        "method": chosen,
        "scores": {m: round(v, 4) for m, v in scores.items()},
        "hidden_cells": int(k),
        "fit_rows": int(len(Zfit)),
        "context_columns": len(names),
        "skipped": skipped,
        "dae_note": DAE_NOTES.get("last"),
        "columns": {},
    }
    for c in usable:
        j = names.index(c)
        miss = np.isnan(X[:, j])
        e = per_col[chosen].get(j, scores[chosen])
        dae_msg = f"; {DAE_NOTES['last']}" if DAE_NOTES.get("last") else ""
        detail = (
            f"selected {chosen} by hiding {HOLD:.0%} of known values (n={k}); rmse on standardized scale: {ranking}; "
            f"expected error ~{e * sd[j]:.4g} in original units; values clipped to observed range{dae_msg}"
        )
        write_back(df, c, miss, filled[miss, j] * sd[j] + mu[j], cols[c], opts, audit, f"impute_auto_{chosen}", detail, tracker=tracker)
        info["columns"][c] = {"imputed": int(miss.sum()), "expected_error": float(e * sd[j]), "expected_rmse_std": float(e)}
    info["seconds"] = round(time.time() - t0, 1)
    if progress_fn:
        progress_fn(f"Imputation completed: {chosen.upper()} applied to {len(usable)} columns in {info['seconds']}s")
    return df, info
