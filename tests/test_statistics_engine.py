"""Unit tests verifying exact biostatistics formulas against known textbook / SPSS reference outputs."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ft_agent.statistics_engine import (
    chi_square_contingency,
    fisher_exact_2x2,
    independent_t_test,
    pearson_correlation,
)


class TestStatisticsEngine(unittest.TestCase):
    def test_independent_t_test_matches_reference(self) -> None:
        g1 = [2.1, 2.3, 2.5, 2.7, 2.9]
        g2 = [1.2, 1.4, 1.5, 1.7, 1.8]
        res = independent_t_test(g1, g2)
        self.assertEqual(res["df"], 8)
        self.assertAlmostEqual(res["mean1"], 2.5, places=3)
        self.assertAlmostEqual(res["mean2"], 1.52, places=3)
        self.assertGreater(res["t_stat"], 5.0)
        self.assertLess(res["p_value"], 0.001)
        self.assertTrue(res["significant"])

    def test_chi_square_and_fisher_exact(self) -> None:
        # Classic Lady Tasting Tea / 2x2 exact table
        p_tea = fisher_exact_2x2([[4, 0], [0, 4]])
        self.assertAlmostEqual(p_tea, 2.0 / 70.0, places=6)

        # Balanced larger contingency table where Chi-square is valid
        res = chi_square_contingency([[20, 30], [5, 45]])
        self.assertEqual(res["df"], 1)
        self.assertAlmostEqual(res["chi2"], 12.0, places=3)
        self.assertLess(res["p_value"], 0.001)
        self.assertEqual(res["pct_expected_lt_5"], 0.0)
        self.assertTrue(res["significant"])

    def test_pearson_and_spearman_correlation(self) -> None:
        x = [10, 20, 30, 40, 50, 60]
        y = [3.0, 2.6, 2.3, 2.0, 1.7, 1.4]
        res = pearson_correlation(x, y)
        self.assertLess(res["r"], -0.99)
        self.assertLess(res["p_value"], 0.001)
        self.assertAlmostEqual(res["spearman_rho"], -1.0, places=4)
        self.assertTrue(res["significant"])


if __name__ == "__main__":
    unittest.main()
