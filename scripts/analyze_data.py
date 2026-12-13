#!/usr/bin/env python3
"""Analyze a CSV or Chartform project without sending it anywhere."""

import argparse
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

from chartform_data import DataError, analyze_csv, analyze_project


# This command connects terminal arguments to the data library. Keep reusable calculations in python/chartform_data.
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, metavar="PATH", help="UTF-8 input file, or - for stdin")
    parser.add_argument("--format", choices=("csv", "project"), required=True)
    parser.add_argument(
        "--numeric-columns",
        nargs="+",
        metavar="NAME",
        help="limit analysis to named columns (quote names that contain spaces)",
    )
    parser.add_argument("--output", default="-", metavar="PATH", help="JSON report file (default: stdout)")
    args = parser.parse_args()
    analyze = analyze_csv if args.format == "csv" else analyze_project

    try:
        # Use the same BOM handling and CSV newline rules for files and pipes.
        if args.input == "-":
            stream = io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8-sig", newline="")
            try:
                report = analyze(stream, args.numeric_columns)
            finally:
                stream.detach()
        else:
            with open(args.input, encoding="utf-8-sig", newline="") as stream:
                report = analyze(stream, args.numeric_columns)

        # Finish serializing the report before opening the destination for writing.
        output = json.dumps(report, indent=2, ensure_ascii=True, allow_nan=False) + "\n"
        if args.output == "-":
            sys.stdout.write(output)
        else:
            destination = Path(args.output)
            if args.input != "-" and destination.exists() and destination.samefile(args.input):
                raise DataError("output must be different from input")
            destination.write_text(output, encoding="utf-8")
    except (OSError, UnicodeError, DataError) as error:
        parser.exit(2, f"{parser.prog}: {error}\n")


if __name__ == "__main__":
    main()
