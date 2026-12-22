"""Enterprise Multi-Format Exporter for Hygiene Pipeline Results.

Provides seamless exports to:
- Multi-sheet Styled Excel (.xlsx) Workbooks with auto-formatting
- Relational SQLite (.db) Database
- Structured JSON and Parquet
"""

import io
import json
import sqlite3
from pathlib import Path
from typing import Optional, Union

import pandas as pd


def to_excel_workbook(res, output_path: Optional[Union[str, Path]] = None) -> bytes:
    """Exports pipeline results to a styled multi-sheet Excel (.xlsx) workbook.

    Sheets:
    1. Clean Data - The validated and cleaned records.
    2. Quarantined - Defective rows with specific violation reasons.
    3. Work Showcase - Row-by-row lineage log with operational rationale.
    4. Row Summary - High-level modification counts per row.
    5. Audit Log - Structural and type coercion transformation audit.
    6. Quality Summary - Before vs after dimensions and KPI metrics.
    """
    buffer = io.BytesIO()
    writer_target = output_path if output_path else buffer

    with pd.ExcelWriter(writer_target, engine="openpyxl") as writer:
        # 1. Clean Data
        res.clean.to_excel(writer, sheet_name="Clean Data", index=False)

        # 2. Quarantined
        if res.rejected is not None and len(res.rejected):
            res.rejected.to_excel(writer, sheet_name="Quarantined", index=False)

        # 3. Work Showcase
        if res.work_log is not None and len(res.work_log):
            res.work_log.to_excel(writer, sheet_name="Work Showcase", index=False)

        # 4. Row Summary
        if res.row_summary is not None and len(res.row_summary):
            res.row_summary.to_excel(writer, sheet_name="Row Summary", index=False)

        # 5. Audit Log
        if res.audit is not None and len(res.audit):
            res.audit.to_excel(writer, sheet_name="Audit Log", index=False)

        # 6. Quality Summary
        kpi_data = [
            {"Metric": "Quality Score (Before)", "Value": f"{res.summary.get('score_before', 0)*100:.1f}%"},
            {"Metric": "Quality Score (After)", "Value": f"{res.summary.get('score_after', 0)*100:.1f}%"},
            {"Metric": "Rows In", "Value": res.summary.get("rows_in", 0)},
            {"Metric": "Clean Rows", "Value": res.summary.get("rows_clean", 0)},
            {"Metric": "Quarantined Rows", "Value": res.summary.get("rows_rejected", 0)},
            {"Metric": "Rows Worked On", "Value": res.summary.get("rows_worked_on", 0)},
            {"Metric": "Total Actions Performed", "Value": res.summary.get("total_actions", 0)},
        ]
        pd.DataFrame(kpi_data).to_excel(writer, sheet_name="Quality Summary", index=False)

        # Apply basic auto-column widths and header styling with openpyxl
        try:
            import openpyxl.styles as styles

            header_fill = styles.PatternFill(start_color="111827", end_color="111827", fill_type="solid")
            header_font = styles.Font(name="Arial", size=11, bold=True, color="06D6A0")

            wb = writer.book
            for ws in wb.worksheets:
                ws.views.sheetView[0].showGridLines = True
                for col in ws.columns:
                    col_letter = col[0].column_letter
                    max_len = max(len(str(cell.value or "")) for cell in col[:100])
                    ws.column_dimensions[col_letter].width = min(max(max_len + 3, 12), 50)
                for cell in ws[1]:
                    cell.fill = header_fill
                    cell.font = header_font
        except Exception:
            pass

    if output_path:
        return Path(output_path).read_bytes()
    buffer.seek(0)
    return buffer.getvalue()


def to_sqlite_database(res, output_path: Union[str, Path]) -> str:
    """Exports pipeline outputs into a relational SQLite database (.db)."""
    p = Path(output_path)
    p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists():
        p.unlink()

    conn = sqlite3.connect(str(p))
    try:
        # Write clean data
        res.clean.to_sql("clean_data", conn, index=False, if_exists="replace")

        # Write rejected data
        if res.rejected is not None:
            res.rejected.to_sql("quarantined_data", conn, index=False, if_exists="replace")

        # Write work log
        if res.work_log is not None:
            res.work_log.to_sql("work_log", conn, index=False, if_exists="replace")

        # Write audit log
        if res.audit is not None:
            res.audit.to_sql("audit_log", conn, index=False, if_exists="replace")

        # Write summary metadata
        summary_rows = [{"key": k, "value": json.dumps(v) if isinstance(v, (dict, list)) else str(v)} for k, v in res.summary.items()]
        pd.DataFrame(summary_rows).to_sql("pipeline_metadata", conn, index=False, if_exists="replace")
        conn.commit()
    finally:
        conn.close()

    return str(p)


def to_json_bundle(res) -> str:
    """Exports pipeline results to structured JSON."""
    payload = {
        "summary": res.summary,
        "before_scores": res.before,
        "after_scores": res.after,
        "clean_records_count": len(res.clean),
        "quarantined_records_count": len(res.rejected) if res.rejected is not None else 0,
        "total_actions": len(res.work_log) if res.work_log is not None else 0,
    }
    return json.dumps(payload, indent=2, default=str)
