"""Modular Data Processing Operations.

Every data modification performed on a dataset is encapsulated into a separate,
self-contained function showcasing the work done:
- Adding/imputing values (statistical, group-based, and machine learning models)
- Removing exact and fuzzy duplicate records
- Detecting and handling outliers (capping, removal, nullifying, flagging)
- Formatting text (stripping footnotes, casing, email normalization)
- Reformatting phone numbers to E.164
- Standardizing categories with mapping and fuzzy matching
- Type coercion (currencies, integer rounding, dates, booleans)
- Validating and quarantining defective rows

Every function logs the exact row-level modifications and human-readable reasons to WorkTracker.
"""

from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from . import clean as clean_mod
from . import duplicates as dup_mod
from . import learned as learned_mod
from . import missing as miss_mod
from . import outliers as out_mod
from .audit import Audit
from .tracker import WorkTracker


def standardize_column_names(
    df: pd.DataFrame,
    rename: Optional[Dict[str, str]] = None,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Standardizes DataFrame column names to lowercase snake_case and applies custom rename mappings.

    Work Done:
    - Replaces special characters and spaces with underscores.
    - Resolves collision conflicts (e.g. 'Email' and 'E-mail' both becoming 'email').
    - Applies custom explicit renames from `rename` mapping.
    """
    return clean_mod.snake_columns(df, rename, audit, tracker=tracker)


def normalize_whitespace_and_nulls(
    df: pd.DataFrame,
    null_tokens: Optional[set] = None,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Normalizes string columns by trimming whitespace and converting placeholder null tokens to NaN.

    Work Done:
    - Trims leading/trailing whitespace and collapses repeated internal spaces.
    - Identifies placeholder tokens (e.g. 'N/A', 'null', 'none', '-') and converts them to genuine missing values.
    """
    tokens = null_tokens or set()
    return clean_mod.normalize(df, tokens, audit, tracker=tracker)


def clean_text_formatting(
    df: pd.DataFrame,
    col: str,
    spec: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Cleans textual formatting including footnote stripping, case conversion, and email lowercasing.

    Work Done:
    - Strips citation footnotes (e.g. '[1]') and trailing markers (e.g. '†', '*').
    - Applies text casing: title, lower, or upper case.
    - Lowercases email addresses.
    """
    df[col] = clean_mod.clean_text_formatting(df[col], col, spec, audit=audit, tracker=tracker)
    return df


def format_phone_numbers(
    df: pd.DataFrame,
    col: str,
    country_code: str = "1",
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Formats phone numbers to international standard E.164.

    Work Done:
    - Strips non-digits, leading trunk zeros, and prepends international country calling code.
    """
    df[col] = clean_mod.format_phone_numbers(df[col], col, country_code=country_code, audit=audit, tracker=tracker)
    return df


def standardize_category_mappings(
    df: pd.DataFrame,
    col: str,
    spec: Dict[str, Any],
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Standardizes category values using dictionary lookup and fuzzy matching against canonical categories.

    Work Done:
    - Applies exact dictionary mapping (e.g. 'usa' -> 'United States').
    - Performs fuzzy string matching to map misspelled variants to canonical values.
    """
    df[col] = clean_mod.standardize_category_mappings(df[col], col, spec, cfg, audit=audit, tracker=tracker)
    return df


def coerce_numeric_values(
    df: pd.DataFrame,
    col: str,
    target_type: str = "float",
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, pd.Series]:
    """Strips currency symbols, parses numeric values, and rounds integers.

    Work Done:
    - Strips currency signs ($ € £ ₹) and thousand commas.
    - Parses numeric floats and converts unparseable strings to NaN.
    - Rounds to whole numbers when target_type is 'int'.
    """
    num, lost = clean_mod.coerce_numeric_values(df[col], col, target_type=target_type, audit=audit, tracker=tracker)
    df[col] = num
    return df, lost


def coerce_datetime_values(
    df: pd.DataFrame,
    col: str,
    date_formats: Optional[List[str]] = None,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, pd.Series]:
    """Parses multi-format date strings into standard timestamps.

    Work Done:
    - Tries multiple configured date format masks with fallback.
    - Converts unparseable date strings to NaN.
    """
    d, lost = clean_mod.coerce_datetime_values(df[col], col, date_formats=date_formats, audit=audit, tracker=tracker)
    df[col] = d
    return df, lost


def coerce_boolean_values(
    df: pd.DataFrame,
    col: str,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, pd.Series]:
    """Parses boolean strings (yes/no, true/false, 1/0) into boolean values.

    Work Done:
    - Normalizes truthy and falsy representations into boolean values.
    - Converts unrecognized strings to NaN.
    """
    m, lost = clean_mod.coerce_boolean_values(df[col], col, audit=audit, tracker=tracker)
    df[col] = m
    return df, lost


def validate_and_quarantine_rows(
    df: pd.DataFrame,
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, List[int], Dict[int, List[str]]]:
    """Identifies and quarantines rows failing required field constraints or value checks.

    Work Done:
    - Detects rows where required fields are missing or invalid.
    - Logs explicit quarantine reasons for each affected row.
    - Removes quarantined rows from the working dataset.
    """
    required = [c for c, s in cfg.get("columns", {}).items() if s.get("required") and c in df.columns]
    quarantine = set()
    reasons: Dict[int, List[str]] = {}

    for c in required:
        idx = df.index[df[c].isna()]
        for i in idx:
            reasons.setdefault(i, []).append(f"missing_or_invalid_{c}")
            if tracker is not None:
                tracker.record(
                    row_id=i + 1,
                    stage="Quarantine",
                    function_name="validate_and_quarantine_rows",
                    action="Row Quarantined",
                    column=c,
                    before="<missing_or_invalid>",
                    after="[QUARANTINED]",
                    reason=f"Required column '{c}' is missing or invalid in this row.",
                )
        if audit is not None:
            audit.log("quarantine", c, "required_missing_or_invalid", len(idx))
        quarantine.update(idx)

    dropped_indices = sorted(quarantine)
    clean_df = df.drop(index=dropped_indices)
    return clean_df, dropped_indices, reasons


def remove_exact_duplicates(
    df: pd.DataFrame,
    dedupe_spec: Dict[str, Any],
    default_keys: Optional[List[str]] = None,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, pd.Index]:
    """Identifies and removes exact duplicate records matching on specified keys.

    Work Done:
    - Sorts records by completeness or timestamp ordering to select survivors.
    - Detects duplicate records on key columns.
    - Records the matching survivor row ID and reasons for each removed duplicate.
    """
    keys = default_keys or list(df.columns)
    dup_indices = dup_mod.exact(df, dedupe_spec, keys, audit or Audit(), tracker=tracker)
    clean_df = df.drop(index=dup_indices)
    return clean_df, dup_indices


def remove_fuzzy_duplicates(
    df: pd.DataFrame,
    dedupe_spec: Dict[str, Any],
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, pd.Index]:
    """Identifies and removes fuzzy near-duplicate records using blocking and similarity scores.

    Work Done:
    - Blocks records by prefix or blocking keys to accelerate comparisons.
    - Computes token sort similarity across specified columns.
    - Removes near-duplicates above threshold and records reason with survivor row ID.
    """
    dup_indices = dup_mod.fuzzy(df, dedupe_spec, cfg, audit or Audit(), tracker=tracker)
    clean_df = df.drop(index=dup_indices)
    return clean_df, dup_indices


def handle_outliers(
    df: pd.DataFrame,
    outlier_spec: Dict[str, Any],
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, List[Tuple[str, pd.Index]]]:
    """Detects and handles numeric outliers using IQR, Z-Score, or Isolation Forest.

    Work Done:
    - Calculates distribution thresholds (IQR: Q1 - 1.5*IQR, Q3 + 1.5*IQR; Z-Score; or Isolation Forest).
    - Applies configured action:
        * 'cap': Winsorizes outlier values to boundaries.
        * 'remove': Drops the row containing the outlier.
        * 'null': Converts outlier values to NaN for subsequent imputation.
        * 'flag': Creates a boolean '{col}_outlier' indicator column.
    - Records original value, capped/removed value, bounds, and reason for each affected row.
    """
    return out_mod.apply(df, outlier_spec, cfg, audit or Audit(), tracker=tracker)


def impute_missing_values(
    df: pd.DataFrame,
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> Tuple[pd.DataFrame, List[Tuple[str, pd.Index]]]:
    """Performs statistical missing value imputation (mean, median, mode, constant, or group-by).

    Work Done:
    - Identifies missing cells across columns.
    - Computes replacement values using column or group-level statistics.
    - Fills missing cells, creates '{col}_was_missing' indicator columns when requested.
    - Records before (<NaN>), newly added value, and statistical calculation reason in WorkTracker.
    """
    return miss_mod.impute(df, cfg, audit or Audit(), tracker=tracker)


def impute_learned_values(
    df: pd.DataFrame,
    cfg: Dict[str, Any],
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
    progress_fn: Optional[Any] = None,
) -> Tuple[pd.DataFrame, Optional[Dict[str, Any]]]:
    """Performs machine-learning based missing value imputation (auto-selected best model).

    Work Done:
    - Evaluates candidates (KNN, MICE / IterativeImputer, Denoising Autoencoder) on held-out validation cells.
    - Fits the winning model on observed data.
    - Imputes missing numeric values based on multivariate cross-column correlations.
    - Records before (<NaN>), newly added ML prediction, algorithm name, RMSE, and reason in WorkTracker.
    """
    return learned_mod.apply(df, cfg, audit or Audit(), tracker=tracker, progress_fn=progress_fn)


def sanitize_email_addresses(
    df: pd.DataFrame,
    column: str,
    auto_correct_domain: bool = True,
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Sanitizes email addresses: strips protocols/brackets, lowers case, and fixes domain typos.

    Work Done:
    - Strips 'mailto:', '<>', quotes, and leading/trailing whitespace.
    - Standardizes to lowercase.
    - Corrects popular domain misspellings (e.g. 'gamil.com' -> 'gmail.com', 'yaho.com' -> 'yahoo.com').
    - Logs modifications and exact domain correction reasons in WorkTracker.
    """
    df[column] = clean_mod.sanitize_email_addresses(
        df[column], column, auto_correct_domain=auto_correct_domain, audit=audit, tracker=tracker
    )
    return df


def normalize_postal_codes(
    df: pd.DataFrame,
    column: str,
    digits: int = 5,
    country: str = "US",
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Normalizes postal/zip codes by padding missing leading zeroes and formatting.

    Work Done:
    - Restores dropped leading zeroes (e.g. '1234' -> '01234' for 5-digit US ZIPs).
    - Formats 9-digit postal codes into standard ZIP+4 format ('123456789' -> '12345-6789').
    - Logs padding actions and rationale in WorkTracker.
    """
    df[column] = clean_mod.normalize_postal_codes(
        df[column], column, digits=digits, country=country, audit=audit, tracker=tracker
    )
    return df


def mask_sensitive_pii(
    df: pd.DataFrame,
    column: str,
    mode: str = "mask",
    audit: Optional[Audit] = None,
    tracker: Optional[WorkTracker] = None,
) -> pd.DataFrame:
    """Anonymizes or masks sensitive Personally Identifiable Information (PII) for privacy compliance.

    Work Done:
    - Replaces sensitive characters with asterisks (e.g. 'j***e@domain.com', '****-****-****-1234') or SHA-256 hashes.
    - Keeps format intact for downstream analytics while protecting individual privacy.
    - Logs anonymization audit events in WorkTracker.
    """
    df[column] = clean_mod.mask_sensitive_pii(df[column], column, mode=mode, audit=audit, tracker=tracker)
    return df


