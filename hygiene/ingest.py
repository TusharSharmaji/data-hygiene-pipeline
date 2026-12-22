from pathlib import Path

import pandas as pd


def excel_sheets(source, name=None):
    ext = Path(name or str(source)).suffix.lower()
    if ext not in (".xlsx", ".xls"):
        return []
    if hasattr(source, "seek"):
        source.seek(0)
    xl = pd.ExcelFile(source)
    return list(xl.sheet_names)


def load(source, name=None, sheet=None):
    ext = Path(name or str(source)).suffix.lower()
    if hasattr(source, "seek"):
        source.seek(0)
    df = None
    if ext in (".csv", ".tsv", ".txt"):
        sep = "\t" if ext == ".tsv" else ","
        error = None
        for enc in ("utf-8-sig", "latin-1"):
            try:
                if hasattr(source, "seek"):
                    source.seek(0)
                df = pd.read_csv(source, dtype=str, keep_default_na=False, encoding=enc, sep=sep)
                break
            except UnicodeDecodeError as e:
                error = e
            except pd.errors.EmptyDataError:
                raise ValueError(f"file is empty: {name or str(source)}")
        if df is None:
            raise error
    elif ext in (".xlsx", ".xls"):
        if hasattr(source, "seek"):
            source.seek(0)
        sheet_arg = 0 if sheet is None else sheet
        df = pd.read_excel(source, sheet_name=sheet_arg, dtype=str, keep_default_na=False)
    elif ext == ".json":
        df = pd.read_json(source)
    elif ext == ".parquet":
        df = pd.read_parquet(source)
    else:
        raise ValueError(
            f"unsupported file type: '{ext or name}'. Supported types: .csv, .tsv, .txt, .xlsx, .xls, .json, .parquet"
        )

    if df.empty or len(df.columns) == 0:
        raise ValueError(f"file is empty: {name or str(source)}")
    return df
