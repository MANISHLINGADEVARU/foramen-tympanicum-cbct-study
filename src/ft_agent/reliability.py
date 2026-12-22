"""Stage 3: Dual-examiner reliability analysis (Cohen's Kappa and ICC 2,1)."""

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .models import TemporalBoneRecord


def interpret_kappa(kappa: float) -> str:
    """Landis and Koch (1977) qualitative interpretation of Cohen's Kappa."""
    if kappa < 0.0:
        return "Poor"
    if kappa <= 0.20:
        return "Slight"
    if kappa <= 0.40:
        return "Fair"
    if kappa <= 0.60:
        return "Moderate"
    if kappa <= 0.80:
        return "Substantial"
    return "Almost Perfect"


def cohens_kappa(rater_a: Sequence[int], rater_b: Sequence[int]) -> Dict[str, Any]:
    """
    Compute binary Cohen's Kappa with asymptotic 95% confidence interval and z-test p-value.
    Matches SPSS Crosstabs -> Kappa output.
    """
    if len(rater_a) != len(rater_b) or len(rater_a) == 0:
        raise ValueError("Rater sequences must be non-empty and equal length.")

    n = len(rater_a)
    a = sum(1 for x, y in zip(rater_a, rater_b) if x == 1 and y == 1)
    b = sum(1 for x, y in zip(rater_a, rater_b) if x == 1 and y == 0)
    c = sum(1 for x, y in zip(rater_a, rater_b) if x == 0 and y == 1)
    d = sum(1 for x, y in zip(rater_a, rater_b) if x == 0 and y == 0)

    p_o = (a + d) / n
    p_a1 = (a + b) / n
    p_b1 = (a + c) / n
    p_a0 = (c + d) / n
    p_b0 = (b + d) / n
    p_e = (p_a1 * p_b1) + (p_a0 * p_b0)

    if abs(1.0 - p_e) < 1e-12:
        kappa = 1.0 if abs(p_o - 1.0) < 1e-12 else 0.0
        se = 0.0
        se_null = 0.0
        p_val = 0.0 if kappa == 1.0 else 1.0
    else:
        kappa = (p_o - p_e) / (1.0 - p_e)
        # Fleiss-Cohen-Everitt asymptotic standard error
        se = math.sqrt(max(0.0, p_o * (1.0 - p_o) / (n * ((1.0 - p_e) ** 2))))
        # Null hypothesis SE (kappa = 0) for significance test (SPSS Approx. Sig.)
        se_null = math.sqrt(
            max(
                1e-12,
                (p_e + (p_e ** 2) - (p_a1 * p_b1 * (p_a1 + p_b1) + p_a0 * p_b0 * (p_a0 + p_b0)))
                / (n * ((1.0 - p_e) ** 2)),
            )
        )
        z = kappa / se_null
        p_val = math.erfc(abs(z) / math.sqrt(2.0))

    ci_low = max(-1.0, kappa - 1.96 * se)
    ci_high = min(1.0, kappa + 1.96 * se)

    return {
        "n": n,
        "observed_agreement_pct": round(p_o * 100.0, 2),
        "expected_agreement_pct": round(p_e * 100.0, 2),
        "kappa": round(kappa, 4),
        "se": round(se, 4),
        "ci_95": [round(ci_low, 4), round(ci_high, 4)],
        "p_value": round(p_val, 6),
        "interpretation": interpret_kappa(kappa),
        "confusion_matrix": {"both_pos": a, "a_only": b, "b_only": c, "both_neg": d},
    }


def icc_two_way_absolute(x: Sequence[float], y: Sequence[float]) -> Optional[float]:
    """
    Compute ICC(2,1) (two-way random effects, absolute agreement, single rater)
    for continuous morphometric measurements (mm) between two examiners.
    """
    n = len(x)
    if n < 3 or len(y) != n:
        return None
    k = 2
    grand_mean = (sum(x) + sum(y)) / (n * k)
    row_means = [(xi + yi) / 2.0 for xi, yi in zip(x, y)]
    col_means = [sum(x) / n, sum(y) / n]

    ss_rows = k * sum((rm - grand_mean) ** 2 for rm in row_means)
    ss_cols = n * sum((cm - grand_mean) ** 2 for cm in col_means)
    ss_total = sum((xi - grand_mean) ** 2 + (yi - grand_mean) ** 2 for xi, yi in zip(x, y))
    ss_err = max(0.0, ss_total - ss_rows - ss_cols)

    ms_r = ss_rows / (n - 1)
    ms_c = ss_cols / (k - 1)
    ms_e = ss_err / ((n - 1) * (k - 1))

    denom = ms_r + (k - 1) * ms_e + (k * (ms_c - ms_e) / n)
    if denom <= 1e-12:
        return 1.0
    return round((ms_r - ms_e) / denom, 4)


def evaluate_reliability(records: List[TemporalBoneRecord]) -> Dict[str, Any]:
    """
    Run full intra-observer and inter-observer reliability suite on included temporal bones.
    """
    obs1_t1 = [r.obs1_t1_present for r in records]
    obs1_t2 = [r.obs1_t2_present for r in records]
    obs2_t1 = [r.obs2_t1_present for r in records]
    obs2_t2 = [r.obs2_t2_present for r in records]

    intra_obs1 = cohens_kappa(obs1_t1, obs1_t2)
    intra_obs2 = cohens_kappa(obs2_t1, obs2_t2)
    inter_t1 = cohens_kappa(obs1_t1, obs2_t1)
    inter_t2 = cohens_kappa(obs1_t2, obs2_t2)

    # Continuous measurement reliability on positive FT cases where both observers measured
    ax_pairs: List[Tuple[float, float]] = [
        (r.obs1_axial_mm, r.obs2_axial_mm)
        for r in records
        if r.consensus_present == 1 and r.obs1_axial_mm is not None and r.obs2_axial_mm is not None
    ]
    sag_pairs: List[Tuple[float, float]] = [
        (r.obs1_sagittal_mm, r.obs2_sagittal_mm)
        for r in records
        if r.consensus_present == 1 and r.obs1_sagittal_mm is not None and r.obs2_sagittal_mm is not None
    ]

    icc_axial = icc_two_way_absolute([p[0] for p in ax_pairs], [p[1] for p in ax_pairs]) if ax_pairs else None
    icc_sagittal = icc_two_way_absolute([p[0] for p in sag_pairs], [p[1] for p in sag_pairs]) if sag_pairs else None

    mae_axial = (
        round(sum(abs(a - b) for a, b in ax_pairs) / len(ax_pairs), 3) if ax_pairs else None
    )
    mae_sagittal = (
        round(sum(abs(a - b) for a, b in sag_pairs) / len(sag_pairs), 3) if sag_pairs else None
    )

    return {
        "intra_observer_1": intra_obs1,
        "intra_observer_2": intra_obs2,
        "inter_observer_t1": inter_t1,
        "inter_observer_t2": inter_t2,
        "continuous_morphometry": {
            "axial_paired_n": len(ax_pairs),
            "axial_icc_2_1": icc_axial,
            "axial_mae_mm": mae_axial,
            "sagittal_paired_n": len(sag_pairs),
            "sagittal_icc_2_1": icc_sagittal,
            "sagittal_mae_mm": mae_sagittal,
        },
    }
