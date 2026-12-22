import numpy as np
import pandas as pd
from rapidfuzz import fuzz, process

from .validate import is_text


def key_frame(df, keys):
    k = df[keys].copy()
    for c in k.columns:
        if is_text(k[c]):
            mask = k[c].notna()
            k.loc[mask, c] = k.loc[mask, c].astype(str).str.strip().str.lower()
    return k


def survivor_order(df, spec):
    if spec.get("keep") == "latest" and spec.get("order_by") in df.columns:
        return df[spec["order_by"]].sort_values(ascending=False, kind="stable", na_position="last").index
    return df.notna().sum(axis=1).sort_values(ascending=False, kind="stable").index


def exact(df, spec, default_keys, audit, tracker=None):
    explicit = [k for k in (spec.get("keys") or []) if k in df.columns]
    keys = explicit or [k for k in default_keys if k in df.columns] or list(df.columns)
    order = survivor_order(df, spec)
    kf = key_frame(df, keys).loc[order]
    dup = kf.duplicated(keep="first")
    if explicit:
        dup &= kf.notna().all(axis=1)
    idx = kf.index[dup]
    survivors = kf.loc[~dup]

    if tracker is not None and len(idx):
        survivor_lookup = {}
        for s_idx in survivors.index:
            tup = tuple(survivors.loc[s_idx, keys])
            if tup not in survivor_lookup:
                survivor_lookup[tup] = s_idx
        for dup_i in idx:
            tup = tuple(kf.loc[dup_i, keys])
            surv_i = survivor_lookup.get(tup)
            surv_str = f"surviving row #{surv_i + 1}" if surv_i is not None else "surviving row"
            key_vals = ", ".join(f"{k}='{kf.loc[dup_i, k]}'" for k in keys)
            reason = (
                f"Exact duplicate of {surv_str} matching on key column(s): [{key_vals}]. "
                f"Removed to enforce uniqueness (keep='{spec.get('keep', 'most_complete')}')."
            )
            tracker.record(
                row_id=dup_i + 1,
                stage="Deduplicate",
                function_name="remove_exact_duplicates",
                action="Exact Duplicate Removed",
                column=",".join(keys),
                before=f"Row #{dup_i + 1}",
                after="[REMOVED]",
                reason=reason,
            )

    audit.log("duplicates", ",".join(keys), "exact_duplicates_removed", len(idx), f"keep={spec.get('keep', 'most_complete')}")
    return idx


def text_of(df, cols):
    t = df[cols[0]].fillna("").astype(str)
    for c in cols[1:]:
        t = t + " " + df[c].fillna("").astype(str)
    return t.str.lower().str.replace(r"[^a-z0-9 ]", "", regex=True).str.strip()


def fuzzy(df, spec, cfg, audit, tracker=None):
    f = spec["fuzzy"]
    cols = [c for c in f["columns"] if c in df.columns]
    block = [c for c in (f.get("block_on") or []) if c in df.columns]
    thr = f.get("threshold", cfg["defaults"]["fuzzy_threshold"])
    cap = f.get("max_block", 3000)
    if not cols:
        return df.index[:0]
    eligible = df[cols + block].notna().all(axis=1)
    sub = df[eligible]
    if sub.empty:
        return df.index[:0]
    text = text_of(sub, cols)
    if block:
        key = sub[block[0]].astype(str)
        for c in block[1:]:
            key = key + "|" + sub[c].astype(str)
    else:
        key = text.str[:2]
    order = survivor_order(df, spec)
    rank = pd.Series(np.arange(len(order)), index=order)
    parent = {}

    def find(x):
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    skipped = 0
    for _, group_idx in text.groupby(key).groups.items():
        group_idx = list(group_idx)
        if len(group_idx) < 2:
            continue
        if len(group_idx) > cap:
            skipped += len(group_idx)
            continue
        vals = text.loc[group_idx].tolist()
        mat = process.cdist(vals, vals, scorer=fuzz.token_sort_ratio, score_cutoff=thr, workers=-1)
        for i, j in np.argwhere(np.triu(mat > 0, 1)):
            a, b = find(group_idx[i]), find(group_idx[j])
            if a != b:
                parent[b] = a
    clusters = {}
    for x in list(parent):
        clusters.setdefault(find(x), []).append(x)
    drop = []
    dropped_pairs = []
    for members in clusters.values():
        members.sort(key=lambda m: rank[m])
        survivor = members[0]
        for m in members[1:]:
            drop.append(m)
            dropped_pairs.append((m, survivor))
    idx = pd.Index(drop)

    if tracker is not None:
        for dup_i, surv_i in dropped_pairs:
            reason = (
                f"Fuzzy duplicate of surviving row #{surv_i + 1} with similarity >= {thr}% on column(s) [{', '.join(cols)}]. "
                f"Removed to eliminate near-duplicate records."
            )
            tracker.record(
                row_id=dup_i + 1,
                stage="Deduplicate",
                function_name="remove_fuzzy_duplicates",
                action="Fuzzy Duplicate Removed",
                column=",".join(cols),
                before=f"Row #{dup_i + 1}",
                after="[REMOVED]",
                reason=reason,
            )

    note = f"cols={cols} block={block} threshold={thr}" + (f" skipped_oversized_rows={skipped}" if skipped else "")
    audit.log("duplicates", ",".join(cols), "fuzzy_duplicates_removed", len(idx), note)
    return idx
