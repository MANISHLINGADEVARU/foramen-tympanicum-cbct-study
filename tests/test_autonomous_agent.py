"""End-to-end integration tests for the ForamenTympanicumAutonomousAgent."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ft_agent.agent import ForamenTympanicumAutonomousAgent


class TestAutonomousAgent(unittest.TestCase):
    def test_end_to_end_demo_pipeline(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "outputs"
            demo_csv = Path(tmp) / "demo.csv"
            agent = ForamenTympanicumAutonomousAgent(enable_llm=False, verbose=False)
            result = agent.run(output_dir=out_dir, demo_seed=42, save_demo_csv_path=demo_csv)

            # Verify CONSORT eligibility screening removed the 4 injected ineligible scans
            self.assertEqual(result["eligibility"].total_patients_input, 104)
            self.assertEqual(result["eligibility"].included_patients_count, 100)
            self.assertEqual(result["eligibility"].excluded_patients_count, 4)

            # Verify 50M / 50F and 200 temporal bones
            sample = result["statistics"]["sample"]
            self.assertEqual(sample["n_patients"], 100)
            self.assertEqual(sample["n_temporal_bones"], 200)
            self.assertEqual(sample["n_males"], 50)
            self.assertEqual(sample["n_females"], 50)

            # Verify all QA checks passed
            self.assertTrue(all(chk.passed for chk in result["qa_checks"]))

            # Verify all deliverables exist and are non-empty
            deliv = result["deliverables"]
            self.assertTrue(Path(deliv["markdown_report"]).exists())
            self.assertTrue(Path(deliv["interactive_dashboard"]).exists())
            self.assertTrue(Path(deliv["spss_ready_csv"]).exists())
            self.assertTrue(Path(deliv["execution_trace_json"]).exists())
            self.assertEqual(len(deliv["figures"]), 4)
            for fig_path in deliv["figures"].values():
                self.assertTrue(Path(fig_path).read_text(encoding="utf-8").startswith("<svg"))

            # Verify trace JSON is valid and has all 7 autonomous stages
            trace = json.loads(Path(deliv["execution_trace_json"]).read_text(encoding="utf-8"))
            self.assertEqual(len(trace["agent_steps"]), 7)

            # Verify re-running with the saved CSV produces identical statistics
            out_dir_2 = Path(tmp) / "outputs_csv"
            result_csv = agent.run(output_dir=out_dir_2, input_csv=demo_csv)
            self.assertFalse(result_csv["is_demo"])
            self.assertEqual(
                result["statistics"]["prevalence"]["patient_prevalence_pct"],
                result_csv["statistics"]["prevalence"]["patient_prevalence_pct"],
            )


if __name__ == "__main__":
    unittest.main()
