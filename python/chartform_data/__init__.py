"""Offline numeric summaries for CSVs and exported Chartform project data."""

import csv
import json
import re
from dataclasses import dataclass
from decimal import Context, Decimal, DecimalException, Inexact
from typing import Iterable, Optional, Sequence, TextIO


DECIMAL_LITERAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[Ee][+-]?[0-9]+)?")
MAX_DECIMAL_EXPONENT = 10_000
MEAN_PRECISION = 34


class DataError(ValueError):
    """The input cannot be analyzed in the requested format."""


# Parse before doing arithmetic. A missing observation and a measured zero have different effects on averages.
def _number(value, project):
    if isinstance(value, Decimal):
        number = value
    elif not project and DECIMAL_LITERAL.fullmatch(value):
        try:
            number = Decimal(value)
        except DecimalException as error:
            raise DataError("decimal literal is out of range") from error
    else:
        return None

    if not number.is_finite():
        return None
    if number.is_zero():
        return Decimal(0)
    if abs(number.as_tuple().exponent) > MAX_DECIMAL_EXPONENT or abs(number.adjusted()) > MAX_DECIMAL_EXPONENT:
        raise DataError(f"decimal exceeds the supported exponent range of ±{MAX_DECIMAL_EXPONENT}")
    return number


# Choose decimal precision for the operands before accumulating column totals.
def _exact_add(left, right):
    if left.is_zero():
        return right
    if right.is_zero():
        return left
    lowest_place = min(left.as_tuple().exponent, right.as_tuple().exponent)
    highest_place = max(left.adjusted(), right.adjusted())
    return Context(prec=highest_place - lowest_place + 2).add(left, right)


def _mean(total, count):
    # A terminating quotient can need extra places after division by powers of 2 or 5.
    exact_context = Context(prec=len(total.as_tuple().digits) + count.bit_length() + MEAN_PRECISION)
    divisor = Decimal(count)
    result = exact_context.divide(total, divisor)
    if exact_context.flags[Inexact]:
        return Context(prec=MEAN_PRECISION).divide(total, divisor)
    return result


@dataclass
class _Column:
    count: int = 0
    missing: int = 0
    non_numeric: int = 0
    total: Decimal = Decimal(0)
    minimum: Optional[Decimal] = None
    maximum: Optional[Decimal] = None

    def add(self, value, project):
        if not project:
            value = value.strip() or None
        if value is None:
            self.missing += 1
            return
        number = _number(value, project)
        if number is None:
            self.non_numeric += 1
            return

        self.count += 1
        self.total = _exact_add(self.total, number)
        self.minimum = number if self.minimum is None else min(self.minimum, number)
        self.maximum = number if self.maximum is None else max(self.maximum, number)

    def report(self, name):
        return {
            "name": name,
            "count": self.count,
            "missing": self.missing,
            "non_numeric": self.non_numeric,
            "sum": str(self.total) if self.count else None,
            "mean": str(_mean(self.total, self.count)) if self.count else None,
            "min": str(self.minimum) if self.count else None,
            "max": str(self.maximum) if self.count else None,
        }


def _headers(values):
    if not isinstance(values, list) or not values:
        raise DataError("expected a non-empty header row")
    headers = []
    seen = set()
    for index, value in enumerate(values, start=1):
        if not isinstance(value, str) or not value.strip():
            raise DataError(f"header in column {index} must be non-blank text")
        name = value.strip()
        if name in seen:
            raise DataError(f"duplicate header {name!r} in column {index}")
        headers.append(name)
        seen.add(name)
    return headers


# Project rows reserve column zero for categories. CSV files may have numeric first columns.
def _analyze(headers, records, numeric_columns, project=False):
    names = set(headers[1:] if project else headers)
    explicit = numeric_columns is not None
    if explicit:
        selected = set(numeric_columns)
        unknown = selected.difference(names)
        if unknown:
            raise DataError("unknown numeric columns: " + ", ".join(repr(name) for name in sorted(unknown)))
        names = selected
    columns = [(index, name, _Column()) for index, name in enumerate(headers) if name in names]
    # Only automatic CSV discovery drops columns without any numeric observations.
    infer = not project and not explicit
    row_count = 0
    for location, row in records:
        if not isinstance(row, list) or len(row) != len(headers):
            actual = len(row) if isinstance(row, list) else "a non-array row"
            raise DataError(f"{location}: expected {len(headers)} cells, got {actual}")
        if project and not isinstance(row[0], str):
            raise DataError(f"{location}: category in column {headers[0]!r} must be text")
        row_count += 1
        for index, name, column in columns:
            try:
                column.add(row[index], project)
            except DataError as error:
                raise DataError(f"{location}, column {name!r}: {error}") from error

    report = {
        "format": "project" if project else "csv",
        "row_count": row_count,
        "headers": headers,
        "numeric_columns": [column.report(name) for _, name, column in columns if not infer or column.count],
    }
    if project:
        report["category_column"] = headers[0]
    return report


# Start here for delimited files. Follow the parsed headers and rows into the shared analysis code.
def analyze_csv(lines: Iterable[str], numeric_columns: Optional[Sequence[str]] = None):
    """Summarize CSV records in one pass without retaining rows."""
    reader = csv.reader(lines, strict=True)
    try:
        headers = _headers(next((row for row in reader if row), None))
        records = ((f"CSV line {reader.line_num}", row) for row in reader if row)
        return _analyze(headers, records, numeric_columns)
    except csv.Error as error:
        raise DataError(f"CSV line {reader.line_num}: {error}") from error


def _invalid_json_constant(value):
    raise DataError(f"invalid JSON numeric constant {value}")


# A project already contains structured rows. Reuse the same analysis rules so comparisons with CSV imports stay meaningful.
def analyze_project(stream: TextIO, numeric_columns: Optional[Sequence[str]] = None):
    """Summarize the active chart in an exported project JSON file."""
    try:
        project = json.load(stream, parse_int=Decimal, parse_float=Decimal, parse_constant=_invalid_json_constant)
    except (json.JSONDecodeError, DecimalException) as error:
        raise DataError(f"invalid project JSON: {error}") from error
    if not isinstance(project, dict):
        raise DataError("project JSON must be an object with headers and rows")
    headers = _headers(project.get("headers"))
    if len(headers) < 2:
        raise DataError("project must contain a category column and at least one numeric column")
    rows = project.get("rows")
    if not isinstance(rows, list):
        raise DataError("project rows must be an array")
    records = ((f"project row {index}", row) for index, row in enumerate(rows, start=1))
    return _analyze(headers, records, numeric_columns, project=True)
