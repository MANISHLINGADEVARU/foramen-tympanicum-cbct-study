"""Unit tests for dual-examiner Cohen's Kappa and ICC(2,1) reliability calculations."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ft_agent.reliability import cohens_kappa, icc_two_way_absolute, interpret_kappa


class TestReliability(unittest.TestCase):
    def test_cohens_kappa_perfect_agreement(self) -> None:
        a = [1, 0, 1, 0, 0, 1, 0, 0]
        res = cohens_kappa(a, a)
        self.assertAlmostEqual(res["kappa"], 1.0, places=4)
        self.assertEqual(res["interpretation"], "Almost Perfect")
        self.assertEqual(res["observed_agreement_pct"], 100.0)

    def test_cohens_kappa_known_table(self) -> None:
        # 20 both pos, 5 A-only, 10 B-only, 15 both neg => N=50, Po=0.70, Pe=0.50, K=0.40
        a = [1] * 25 + [0] * 25
        b = [1] * 20 + [0] * 5 + [1] * 10 + [0] * 15
        res = cohens_kappa(a, b)
        self.assertAlmostEqual(res["kappa"], 0.40, places=4)
        self.assertEqual(interpret_kappa(res["kappa"]), "Fair")

    def test_icc_high_agreement(self) -> None:
        obs1 = [2.10, 1.85, 2.60, 3.15, 1.40, 2.35]
        obs2 = [2.14, 1.80, 2.58, 3.10, 1.45, 2.38]
        icc = icc_two_way_absolute(obs1, obs2)
        self.assertIsNotNone(icc)
        self.assertGreater(icc, 0.98)


if __name__ == "__main__":
    unittest.main()
