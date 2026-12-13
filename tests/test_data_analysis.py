# Check command-line and library behaviour against the same CSV and Chartform project conventions.
import io
import json
import subprocess
import sys
import tempfile
import unittest
from decimal import Decimal
from pathlib import Path


REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "python"))

from chartform_data import DataError, analyze_csv, analyze_project


class DataAnalysisTests(unittest.TestCase):
    def test_csv_quoted_records_missing_zero_and_mixed_values(self):
        data = io.StringIO(
            'Item,Sales,Rate,Note\r\n'
            '"A, Inc.",0,20%,"first\r\nsecond"\r\n'
            'B,-2.5,0.5,stuff\r\n'
            'C,,$1,stuff\r\n'
            'D,4.25, ,stuff\r\n'
        )
        report = analyze_csv(data)
        self.assertEqual(report["row_count"], 4)
        sales, rate = report["numeric_columns"]
        self.assertEqual(sales, {
            "name": "Sales", "count": 3, "missing": 1, "non_numeric": 0,
            "sum": "1.75", "mean": "0.5833333333333333333333333333333333",
            "min": "-2.5", "max": "4.25",
        })
        self.assertEqual(rate, {
            "name": "Rate", "count": 1, "missing": 1, "non_numeric": 2,
            "sum": "0.5", "mean": "0.5", "min": "0.5", "max": "0.5",
        })

    def test_csv_scans_past_the_browser_row_limit(self):
        def records():
            yield "Label,Value\n"
            for _ in range(20_000):
                yield "x,\n"
            yield "x,8\n"

        report = analyze_csv(records())
        self.assertEqual(report["row_count"], 20_001)
        self.assertEqual(report["numeric_columns"][0]["missing"], 20_000)
        self.assertEqual(report["numeric_columns"][0]["sum"], "8")

    def test_explicit_metric_can_be_empty_or_all_invalid(self):
        report = analyze_csv(
            io.StringIO("ID,Metric\n1,NaN\n2,Infinity\n3,--\n4,\n"),
            ["Metric"],
        )
        self.assertEqual(report["numeric_columns"], [{
            "name": "Metric", "count": 0, "missing": 1, "non_numeric": 3,
            "sum": None, "mean": None, "min": None, "max": None,
        }])
        with self.assertRaisesRegex(DataError, "unknown numeric columns"):
            analyze_csv(io.StringIO("ID,Metric\n"), ["Absent"])

    def test_decimal_sum_survives_cancellation_across_exponents(self):
        data = io.StringIO("Value\n1e309\n1e-900\n-1e309\n8e-900\n")
        result = analyze_csv(data)["numeric_columns"][0]
        self.assertEqual(Decimal(result["sum"]), Decimal("9e-900"))
        self.assertEqual(Decimal(result["mean"]), Decimal("2.25e-900"))
        self.assertEqual(Decimal(result["max"]), Decimal("1e309"))
        self.assertEqual(Decimal(result["min"]), Decimal("-1e309"))

    def test_bad_header_row_width_and_decimal_range_are_rejected(self):
        cases = (
            ("Metric, Metric \n1,2\n", "duplicate header"),
            ("Metric, \n1,2\n", "non-blank"),
            ("Metric,Label\n1\n", "CSV line 2: expected 2 cells"),
            ('Metric\n"1', "CSV line 2"),
            ("Metric\n1e5000000\n", "CSV line 2, column 'Metric': decimal exceeds"),
        )
        for data, message in cases:
            with self.subTest(data=data), self.assertRaisesRegex(DataError, message):
                analyze_csv(io.StringIO(data))

    # Treat the active chart as the source for a project analysis.
    def test_project_uses_active_chart_and_reports_non_number_cells(self):
        project = io.StringIO(
            '{"headers":["Category","Measure","Blank"],'
            '"rows":[["001",0,null],["002",0.100000000000000001,null],'
            '["003","2",null],["004",true,null]],'
            '"deck":{"active":0,"slides":[null,{"headers":["Other","Value"],"rows":[["A",99]]}]}}'
        )
        report = analyze_project(project)
        self.assertEqual(report["category_column"], "Category")
        self.assertEqual(report["row_count"], 4)
        measure, blank = report["numeric_columns"]
        self.assertEqual(measure, {
            "name": "Measure", "count": 2, "missing": 0, "non_numeric": 2,
            "sum": "0.100000000000000001", "mean": "0.0500000000000000005",
            "min": "0", "max": "0.100000000000000001",
        })
        self.assertEqual(blank["missing"], 4)
        self.assertIsNone(blank["mean"])

    def test_project_rejects_invalid_json_constants_and_categories(self):
        for value in ("NaN", "Infinity", "-Infinity"):
            with self.subTest(value=value), self.assertRaisesRegex(DataError, "invalid JSON numeric constant"):
                analyze_project(io.StringIO('{"headers":["X","Y"],"rows":[["A",' + value + "]]}"))
        with self.assertRaisesRegex(DataError, "project row 1: category"):
            analyze_project(io.StringIO('{"headers":["X","Y"],"rows":[[8,2]]}'))

    # Check encoding, standard streams and output files at the CLI boundary.
    def test_cli_reads_utf8_bom_stdin_and_writes_json_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            report_path = Path(tmp) / "summary.json"
            result = self.run_cli(
                b"\xef\xbb\xbfProduct,Net Sales\r\nA,12.45\r\n",
                "--numeric-columns", "Net Sales", "--output", str(report_path),
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, b"")
            report = json.loads(report_path.read_text())
            self.assertEqual(report["numeric_columns"][0]["sum"], "12.45")

    def test_cli_rejects_invalid_utf8_without_emitting_json(self):
        result = self.run_cli(b"Metric\n\xff\n")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stdout, b"")
        self.assertIn(b"utf-8", result.stderr)
        self.assertNotIn(b"Traceback", result.stderr)

    def test_cli_prints_machine_readable_json_by_default(self):
        result = self.run_cli(b"Net Sales\n1.10\n2.32\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report["numeric_columns"][0]["mean"], "1.71")

    @staticmethod
    def run_cli(data, *arguments):
        return subprocess.run(
            [sys.executable, "-B", str(REPO / "scripts" / "analyze_data.py"),
             "--input", "-", "--format", "csv", *arguments],
            input=data, capture_output=True, check=False,
        )


if __name__ == "__main__":
    unittest.main()
