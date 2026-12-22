"""Unit tests for CBCT 2D slice bony-dehiscence detection and CRF template generation."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ft_agent.cbct_analyzer import analyze_cbct_slice_image, generate_blank_crf_template
from ft_agent.synthetic_data import generate_synthetic_cbct_slice


class TestCBCTAnalyzer(unittest.TestCase):
    def test_detects_ovoid_defect_and_measures_mm(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            slice_path = Path(tmp) / "axial_ft_pos.png"
            annot_path = Path(tmp) / "axial_ft_annot.png"
            generate_synthetic_cbct_slice(slice_path, defect_width_px=14, defect_height_px=8, has_defect=True)

            res = analyze_cbct_slice_image(
                slice_path,
                voxel_spacing_mm=0.2,
                plane="axial",
                annotated_output_path=annot_path,
            )
            self.assertTrue(res["defect_detected"])
            self.assertEqual(res["morphology"], "Ovoid")
            self.assertAlmostEqual(res["width_mm"], 2.8, delta=0.4)
            self.assertAlmostEqual(res["height_mm"], 1.6, delta=0.4)
            self.assertTrue(annot_path.exists())

    def test_intact_tympanic_plate_returns_negative(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            slice_path = Path(tmp) / "axial_ft_neg.png"
            generate_synthetic_cbct_slice(slice_path, has_defect=False)
            res = analyze_cbct_slice_image(slice_path, voxel_spacing_mm=0.2)
            self.assertFalse(res["defect_detected"])
            self.assertEqual(res["max_diameter_mm"], 0.0)

    def test_blank_crf_template_has_200_rows(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_csv = Path(tmp) / "blank_crf.csv"
            generate_blank_crf_template(out_csv, num_patients=100)
            lines = out_csv.read_text(encoding="utf-8").strip().splitlines()
            self.assertEqual(len(lines), 201)  # header + 200 temporal bones


if __name__ == "__main__":
    unittest.main()
