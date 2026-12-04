import json
from pathlib import Path
import tempfile
import unittest

import main as pipeline_main
from test_parser import assert_matches_schema


PROJECT_ROOT = Path(__file__).resolve().parent.parent
TEST_CASES_DIR = PROJECT_ROOT / "test_cases"

BLOCK_OPENERS = (
    "alt",
    "par",
    "opt",
    "loop",
    "break",
    "critical",
    "group ",
)


def _assert_plantuml_well_formed(case: unittest.TestCase, puml: str) -> None:
    lines = [line.strip() for line in puml.splitlines() if line.strip()]
    case.assertEqual(lines[0], "@startuml")
    case.assertEqual(lines[-1], "@enduml")

    depth = 0
    activates = 0
    deactivates = 0
    for line in lines:
        if line == "end":
            depth -= 1
            case.assertGreaterEqual(depth, 0, f"Unmatched 'end' in PlantUML:\n{puml}")
        elif line.startswith("group ") or any(
            line == kw or line.startswith(f"{kw} ") for kw in BLOCK_OPENERS if not kw.endswith(" ")
        ):
            depth += 1
        elif line.startswith("activate "):
            activates += 1
        elif line.startswith("deactivate "):
            deactivates += 1

    case.assertEqual(depth, 0, f"Unclosed PlantUML fragment block (depth={depth})")
    case.assertEqual(
        activates,
        deactivates,
        f"Unbalanced activate/deactivate counts ({activates} vs {deactivates})",
    )


class EndToEndPipelineTests(unittest.TestCase):
    def test_all_test_case_files_compile_and_validate(self) -> None:
        case_files = sorted(TEST_CASES_DIR.glob("*.json"))
        self.assertGreaterEqual(len(case_files), 5, "Expected at least 5 test cases in test_cases/")

        for case_path in case_files:
            with self.subTest(case=case_path.name):
                result = pipeline_main.run_case_file(case_path)
                assert_matches_schema(self, result["document"])
                _assert_plantuml_well_formed(self, result["plantuml"])

    def test_login_case_matches_checked_in_example_semantics(self) -> None:
        result = pipeline_main.run_case_file(TEST_CASES_DIR / "01_login_retry.json")
        puml = result["plantuml"]
        for expected in (
            "title Login and Retry Flow",
            'actor "Client" as L0',
            'participant "AuthService" as L1',
            'database "UserDB" as L2',
            "loop (1, 3) [retry]",
            "opt valid",
            "alt ok",
            "ref over L0, L2 : SessionStart",
            "else not ok",
            "note over L0, L2 : raise<U+005B>AuthFailed<U+005D>",
        ):
            self.assertIn(expected, puml)

    def test_cli_all_cases_and_save_ast(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "rendered"
            code = pipeline_main.main(
                ["--all-cases", str(TEST_CASES_DIR), "-o", str(out_dir), "--save-ast"]
            )
            self.assertEqual(code, 0)
            puml_files = sorted(out_dir.glob("*.puml"))
            ast_files = sorted(out_dir.glob("*.ast.json"))
            self.assertEqual(len(puml_files), len(list(TEST_CASES_DIR.glob("*.json"))))
            self.assertEqual(len(ast_files), len(puml_files))

            for ast_file, puml_file in zip(ast_files, puml_files):
                assert_matches_schema(self, json.loads(ast_file.read_text(encoding="utf-8")))
                _assert_plantuml_well_formed(self, puml_file.read_text(encoding="utf-8"))

    def test_cli_raw_expression_with_markdown_git(self) -> None:
        md_git = """
| i | C | Ξ | N | Γ | Λ | Θ_in | Θ_out | Π |
|---|---|---|---|---|---|---|---|---|
| i1 | - | Client | call | Server | ping | id | - | - |
| i2 | ok | Server | return | Client | pong | - | status | - |
"""
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            git_md = tmp_path / "git.md"
            puml_out = tmp_path / "ping.puml"
            ast_out = tmp_path / "ping.ast.json"
            git_md.write_text(md_git, encoding="utf-8")

            code = pipeline_main.main(
                [
                    "--expr",
                    "i1 >> (opt[ok]: i2)",
                    "--git",
                    str(git_md),
                    "--title",
                    "Ping Flow",
                    "-o",
                    str(puml_out),
                    "--ast-out",
                    str(ast_out),
                ]
            )
            self.assertEqual(code, 0)
            assert_matches_schema(self, json.loads(ast_out.read_text(encoding="utf-8")))
            _assert_plantuml_well_formed(self, puml_out.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
