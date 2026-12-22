import pandas as pd

from .tracker import WORK_LOG_COLUMNS, WorkTracker

COLUMNS = ["step", "column", "rule", "rows_affected", "detail"]


class Audit:
    def __init__(self, tracker=None):
        self.rows = []
        self.tracker = tracker or WorkTracker()

    def log(self, step, column, rule, rows, detail=""):
        if rows:
            self.rows.append(
                {"step": step, "column": column, "rule": rule, "rows_affected": int(rows), "detail": detail}
            )

    def frame(self):
        return pd.DataFrame(self.rows, columns=COLUMNS)
