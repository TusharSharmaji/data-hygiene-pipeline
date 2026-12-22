import argparse
import sys
from pathlib import Path

import yaml

from hygiene.autoconfig import infer_config
from hygiene.config import load_config
from hygiene.ingest import load
from hygiene.pipeline import run, save
from hygiene.synth import generate


def cmd_run(a):
    df = load(a.input, sheet=getattr(a, "sheet", None))
    cfg = (
        load_config(a.config)
        if a.config
        else infer_config(df, a.impute, impute_categorical=getattr(a, "impute_categorical", False))
    )
    if a.impute and not a.config:
        cfg["imputation"]["max_seconds"] = a.max_seconds

    def cli_progress(msg):
        if a.impute:
            print(f"  [impute] {msg}")

    result = run(df, cfg, progress_fn=cli_progress if a.impute else None)
    paths = save(
        result,
        a.out,
        Path(a.input).stem,
        parquet=a.parquet,
        excel=getattr(a, "excel", False),
        sqlite=getattr(a, "sqlite", False),
    )
    s = result.summary
    print(f"rows in        {s['rows_in']:,}")
    print(f"rows clean     {s['rows_clean']:,}")
    print(f"rows rejected  {s['rows_rejected']:,}")
    print(f"rows worked on {s.get('rows_worked_on', 0):,}")
    print(f"total actions  {s.get('total_actions', 0):,}")
    print(f"changes logged {s['changes_logged']:,}")
    for k in ("completeness", "validity", "uniqueness", "overall"):
        print(f"{k:<14} {result.before[k] * 100:5.1f}% -> {result.after[k] * 100:5.1f}%")
    im = s.get("imputation")
    if im and im.get("method"):
        print(f"imputer        {im['method']} {im.get('scores', '')}")
    if im and im.get("dae_note"):
        print(f"dae note       {im['dae_note']}")
    for k, p in paths.items():
        print(f"{k:<14} {p}")
    if a.min_score is not None and result.after["overall"] * 100 < a.min_score:
        print(f"FAILED: quality score {result.after['overall'] * 100:.1f}% is below {a.min_score}%", file=sys.stderr)
        return 1
    return 0


def cmd_generate(a):
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    generate(a.rows, a.seed).to_csv(out, index=False)
    print(f"wrote {out}")
    return 0


def cmd_infer(a):
    cfg = infer_config(
        load(a.input, sheet=getattr(a, "sheet", None)),
        impute_categorical=getattr(a, "impute_categorical", False),
    )
    text = yaml.safe_dump(cfg, sort_keys=False)
    if a.out:
        Path(a.out).write_text(text)
        print(f"wrote {a.out}")
    else:
        print(text)
    return 0


def main():
    p = argparse.ArgumentParser(prog="hygiene")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--input", required=True)
    r.add_argument("--config")
    r.add_argument("--out", default="outputs")
    r.add_argument("--parquet", action="store_true")
    r.add_argument("--excel", action="store_true", help="Export multi-sheet Excel report (.xlsx)")
    r.add_argument("--sqlite", action="store_true", help="Export relational SQLite database (.db)")
    r.add_argument("--min-score", type=float)
    r.add_argument("--impute", action="store_true")
    r.add_argument("--impute-categorical", action="store_true")
    r.add_argument("--sheet")
    r.add_argument("--max-seconds", type=int, default=120)
    r.set_defaults(fn=cmd_run)
    g = sub.add_parser("generate")
    g.add_argument("--rows", type=int, default=5000)
    g.add_argument("--seed", type=int, default=42)
    g.add_argument("--out", default="data/raw/customers_messy.csv")
    g.set_defaults(fn=cmd_generate)
    i = sub.add_parser("infer")
    i.add_argument("--input", required=True)
    i.add_argument("--out")
    i.add_argument("--impute-categorical", action="store_true")
    i.add_argument("--sheet")
    i.set_defaults(fn=cmd_infer)
    a = p.parse_args()
    sys.exit(a.fn(a))


if __name__ == "__main__":
    main()
