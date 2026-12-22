"""Row-level work tracking and reason showcase module.

Tracks every discrete action performed on every row and cell across the pipeline:
- Value added (imputations, constant fills, ML learned imputations)
- Duplicates removed (exact, fuzzy)
- Outliers handled (capped, removed, nullified, flagged)
- Text and data cleaned (whitespace trimmed, null tokens, footnotes, phone formatting, casing, category mapping)
- Type coercion (currencies, integer rounding, date parsing, bool conversion)
- Quarantine and validations
"""

from typing import Any, Dict, List, Optional, Set, Tuple

import pandas as pd

WORK_LOG_COLUMNS = [
    "row_id",
    "stage",
    "function_name",
    "action",
    "column",
    "before_value",
    "after_value",
    "reason",
]


class WorkTracker:
    """Tracks discrete row-level and cell-level actions with full reasons."""

    def __init__(self):
        self.records: List[Dict[str, Any]] = []

    def record(
        self,
        row_id: int,
        stage: str,
        function_name: str,
        action: str,
        column: str,
        before: Any,
        after: Any,
        reason: str,
    ):
        """Record a single discrete action on a row."""
        self.records.append(
            {
                "row_id": int(row_id),
                "stage": str(stage),
                "function_name": str(function_name),
                "action": str(action),
                "column": str(column),
                "before_value": "" if pd.isna(before) else str(before),
                "after_value": "" if pd.isna(after) else str(after),
                "reason": str(reason),
            }
        )

    def frame(self) -> pd.DataFrame:
        """Return full work log as a DataFrame."""
        if not self.records:
            return pd.DataFrame(columns=WORK_LOG_COLUMNS)
        return pd.DataFrame(self.records, columns=WORK_LOG_COLUMNS)

    def get_modified_row_ids(self) -> Set[int]:
        """Set of 1-based row IDs that experienced at least one action."""
        return {r["row_id"] for r in self.records}

    def get_cell_work(self) -> Dict[Tuple[int, str], List[Dict[str, Any]]]:
        """Mapping from (row_id, column) to list of applied actions."""
        mapping: Dict[Tuple[int, str], List[Dict[str, Any]]] = {}
        for r in self.records:
            key = (r["row_id"], r["column"])
            mapping.setdefault(key, []).append(r)
        return mapping

    def row_summary(
        self,
        total_rows: int,
        clean_ids: Optional[Set[int]] = None,
        rejected_ids: Optional[Set[int]] = None,
    ) -> pd.DataFrame:
        """Produce a per-row summary indicating status, action count, and combined reasons."""
        clean_set = clean_ids or set()
        rejected_set = rejected_ids or set()

        by_row: Dict[int, List[Dict[str, Any]]] = {}
        for r in self.records:
            by_row.setdefault(r["row_id"], []).append(r)

        summary_rows = []
        for rid in range(1, total_rows + 1):
            row_recs = by_row.get(rid, [])
            total_actions = len(row_recs)

            if rid in rejected_set:
                status = "Quarantined / Rejected"
            elif rid in clean_set:
                status = "Clean (Modified)" if total_actions > 0 else "Clean (Untouched)"
            else:
                act_names = [r["action"].lower() for r in row_recs]
                if any("duplicate" in a for a in act_names):
                    status = "Duplicate Removed"
                elif any("outlier" in a for a in act_names):
                    status = "Outlier Removed"
                else:
                    status = "Dropped / Removed"

            cols_affected = list(dict.fromkeys(r["column"] for r in row_recs if r["column"] != "*"))
            action_names = list(dict.fromkeys(r["action"] for r in row_recs))
            reasons = [f"[{r['column']}] {r['action']}: {r['reason']}" for r in row_recs]

            summary_rows.append(
                {
                    "row_id": rid,
                    "status": status,
                    "actions_count": total_actions,
                    "actions": "; ".join(action_names) if action_names else "None",
                    "columns_affected": ", ".join(cols_affected) if cols_affected else "-",
                    "reasons": " | ".join(reasons) if reasons else "No changes required (already clean)",
                }
            )

        return pd.DataFrame(summary_rows)
