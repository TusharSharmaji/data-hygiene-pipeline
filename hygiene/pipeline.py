import json
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, List, Optional

import pandas as pd

from . import learned, outliers
from .audit import Audit
from .clean import cast_types, clean_column, normalize, snake_columns
from .config import prepare_config
from .duplicates import exact, fuzzy
from .missing import impute
from .profile import profile
from .report import build_html
from .score import quality_score
from .tracker import WorkTracker


@dataclass
class Result:
    clean: pd.DataFrame
    rejected: pd.DataFrame
    audit: pd.DataFrame
    before: dict
    after: dict
    profile_before: pd.DataFrame
    profile_after: pd.DataFrame
    summary: dict
    work_log: Optional[pd.DataFrame] = None
    row_summary: Optional[pd.DataFrame] = None
    clean_row_ids: Optional[List[int]] = None
    raw: Optional[pd.DataFrame] = None


def run(df_raw, cfg, progress_fn=None, tracker=None):
    cfg = prepare_config(cfg)
    if tracker is None:
        tracker = WorkTracker()
    audit = Audit(tracker=tracker)
    reasons = defaultdict(list)
    dropped = []

    raw = snake_columns(df_raw.copy(), cfg["rename"], audit, tracker=tracker)
    raw.index = pd.RangeIndex(len(raw))
    base = normalize(raw.copy(), cfg["null_tokens"], audit, tracker=tracker)
    profile_before = profile(base)
    before = quality_score(base, cfg, strict=True)
    work = base.copy()

    def reject(frame, idx, reason):
        idx = list(idx)
        for i in idx:
            reasons[i].append(reason)
        dropped.extend(idx)
        return frame.drop(index=idx)

    for col, spec in cfg["columns"].items():
        if col not in work.columns:
            audit.log("schema", col, "column_missing_in_input", len(work))
            continue
        clean_column(work, col, spec, cfg, audit, reasons, tracker=tracker)

    required = [c for c, s in cfg["columns"].items() if s.get("required") and c in work.columns]
    quarantine = set()
    for c in required:
        idx = work.index[work[c].isna()]
        for i in idx:
            if f"invalid_{c}" not in reasons[i]:
                reasons[i].append(f"missing_{c}")
            orig_val = raw.loc[i, c] if c in raw.columns else "<missing>"
            tracker.record(
                row_id=i + 1,
                stage="Quarantine",
                function_name="validate_and_quarantine_rows",
                action="Row Quarantined",
                column=c,
                before=orig_val,
                after="[QUARANTINED]",
                reason=f"Required column '{c}' is missing or invalid in input.",
            )
        audit.log("quarantine", c, "required_missing_or_invalid", len(idx))
        quarantine.update(idx)
    dropped.extend(quarantine)
    work = work.drop(index=sorted(quarantine))

    d = cfg["dedupe"]
    if d is not None:
        work = reject(work, exact(work, d, list(cfg["columns"]), audit, tracker=tracker), "duplicate_exact")
        if d.get("fuzzy"):
            work = reject(work, fuzzy(work, d, cfg, audit, tracker=tracker), "duplicate_fuzzy")

    if cfg["outliers"]:
        work, drops = outliers.apply(work, cfg["outliers"], cfg, audit, tracker=tracker)
        for reason, idx in drops:
            work = reject(work, idx.intersection(work.index), reason)

    work, imputation = learned.apply(work, cfg, audit, tracker=tracker, progress_fn=progress_fn)
    work, drops = impute(work, cfg, audit, tracker=tracker)
    for reason, idx in drops:
        work = reject(work, idx.intersection(work.index), reason)

    surviving_indices = work.index.copy()
    surviving_row_ids = [i + 1 for i in surviving_indices]

    work = cast_types(work, cfg).reset_index(drop=True)
    profile_after = profile(work)
    after = quality_score(work, cfg)

    ids = sorted(set(dropped))
    rejected = raw.loc[ids].copy()
    rejected.insert(0, "row_id", rejected.index + 1)
    rejected["reject_reason"] = ["; ".join(dict.fromkeys(reasons[i])) for i in ids]
    rejected = rejected.reset_index(drop=True)

    audit_df = audit.frame()
    work_log_df = tracker.frame()
    clean_ids_set = set(surviving_row_ids)
    rejected_ids_set = set(rejected["row_id"].tolist())
    row_summary_df = tracker.row_summary(len(raw), clean_ids=clean_ids_set, rejected_ids=rejected_ids_set)
    clean_worked_row_ids = tracker.get_modified_row_ids().intersection(clean_ids_set)

    summary = {
        "rows_in": int(len(raw)),
        "rows_clean": int(len(work)),
        "rows_rejected": int(len(rejected)),
        "rows_worked_on": int(len(tracker.get_modified_row_ids())),
        "clean_rows_worked_on": int(len(clean_worked_row_ids)),
        "total_actions": int(len(work_log_df)),
        "changes_logged": int(audit_df["rows_affected"].sum()) if len(audit_df) else 0,
        "score_before": before["overall"],
        "score_after": after["overall"],
    }
    if imputation is not None:
        summary["imputation"] = imputation
    return Result(
        clean=work,
        rejected=rejected,
        audit=audit_df,
        before=before,
        after=after,
        profile_before=profile_before,
        profile_after=profile_after,
        summary=summary,
        work_log=work_log_df,
        row_summary=row_summary_df,
        clean_row_ids=surviving_row_ids,
        raw=raw,
    )


def save(result, outdir, stem="dataset", parquet=False, excel=False, sqlite=False):
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    paths = {
        "clean": out / f"{stem}_clean.csv",
        "rejected": out / f"{stem}_rejected.csv",
        "audit": out / f"{stem}_audit.csv",
        "report": out / f"{stem}_report.html",
        "summary": out / f"{stem}_summary.json",
    }
    result.clean.to_csv(paths["clean"], index=False)
    result.rejected.to_csv(paths["rejected"], index=False)
    result.audit.to_csv(paths["audit"], index=False)
    if result.work_log is not None:
        paths["work_log"] = out / f"{stem}_work_log.csv"
        result.work_log.to_csv(paths["work_log"], index=False)
    if result.row_summary is not None:
        paths["row_summary"] = out / f"{stem}_row_summary.csv"
        result.row_summary.to_csv(paths["row_summary"], index=False)
    paths["report"].write_text(build_html(result, stem), encoding="utf-8")
    paths["summary"].write_text(
        json.dumps({"summary": result.summary, "before": result.before, "after": result.after}, indent=2), encoding="utf-8"
    )
    if parquet:
        paths["parquet"] = out / f"{stem}_clean.parquet"
        result.clean.to_parquet(paths["parquet"], index=False)
    if excel:
        from .export import to_excel_workbook
        paths["excel"] = out / f"{stem}_full_report.xlsx"
        to_excel_workbook(result, paths["excel"])
    if sqlite:
        from .export import to_sqlite_database
        paths["sqlite"] = out / f"{stem}_database.db"
        to_sqlite_database(result, paths["sqlite"])
    return paths
