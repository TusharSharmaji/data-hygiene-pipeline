import numpy as np
import pandas as pd


def stat(x, how):
    if how == "mode":
        m = x.mode()
        return m.iloc[0] if len(m) else np.nan
    return getattr(x, how)()


def impute(df, cfg, audit, tracker=None):
    drops = []
    for c, spec in cfg["columns"].items():
        if c not in df.columns:
            continue
        how = spec.get("missing", "keep")
        m = df[c].isna()
        n = int(m.sum())
        if not n or how in ("keep", "auto"):
            continue
        if how == "drop":
            drops.append((f"missing_{c}", df.index[m]))
            if tracker is not None:
                for idx in df.index[m]:
                    tracker.record(
                        row_id=idx + 1,
                        stage="Missing",
                        function_name="impute_missing_values",
                        action="Missing Row Dropped",
                        column=c,
                        before="<NaN>",
                        after="[REMOVED]",
                        reason=f"Column '{c}' has missing value and strategy is 'drop'. Row dropped.",
                    )
            audit.log("missing", c, "drop_rows", n)
            continue
        if spec.get("flag"):
            df[f"{c}_was_missing"] = m
        s = df[c]
        g = spec.get("group_by")
        if how in ("mean", "median", "mode"):
            if g and g in df.columns:
                fill = df.groupby(g)[c].transform(lambda x: stat(x, how))
                filled = s.fillna(fill)
            else:
                filled = s
            if filled.isna().any():
                filled = filled.fillna(stat(s, how))
            detail = f"group_by {g}" if g else ""
        elif how == "constant":
            filled = s.fillna(spec["fill_value"])
            detail = f"value {spec['fill_value']}"
        else:
            raise ValueError(f"column '{c}': unknown missing strategy '{how}'")
        if spec.get("type") == "int":
            filled = filled.round()

        if tracker is not None:
            for idx in df.index[m]:
                imputed_val = filled.loc[idx]
                val_str = (
                    f"{imputed_val:.0f}"
                    if spec.get("type") == "int"
                    else (
                        f"{imputed_val:.2f}"
                        if isinstance(imputed_val, (float, np.floating))
                        else str(imputed_val)
                    )
                )
                reason = (
                    f"Missing value in '{c}' was imputed with {how} value ({val_str})"
                    + (f" grouped by '{g}'" if g else " from column distribution")
                    + "."
                )
                action_name = "Value Added (Constant Fill)" if how == "constant" else "Value Added (Statistical Impute)"
                tracker.record(
                    row_id=idx + 1,
                    stage="Imputation",
                    function_name="impute_missing_values",
                    action=action_name,
                    column=c,
                    before="<NaN>",
                    after=val_str,
                    reason=reason,
                )

        df[c] = filled
        audit.log("missing", c, f"impute_{how}", n, detail)
    return df, drops
