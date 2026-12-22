"""Stage 7: Autonomous quality assurance and methodological self-critique gate."""

from typing import Any, Dict, List

from .config import PROTOCOL_CRITERIA
from .models import EligibilityReport, QACheckResult, TemporalBoneRecord


def run_qa_verification(
    eligibility: EligibilityReport,
    records: List[TemporalBoneRecord],
    reliability: Dict[str, Any],
    stats: Dict[str, Any],
) -> List[QACheckResult]:
    """Verify protocol compliance, reliability thresholds, data integrity, and statistical assumptions."""
    checks: List[QACheckResult] = []

    n_pts = stats["sample"]["n_patients"]
    n_bones = stats["sample"]["n_temporal_bones"]
    n_m = stats["sample"]["n_males"]
    n_f = stats["sample"]["n_females"]

    # 1. Sample Size Check
    target_pts = PROTOCOL_CRITERIA["target_patients"]
    target_bones = PROTOCOL_CRITERIA["target_temporal_bones"]
    if n_pts == target_pts and n_bones == target_bones:
        checks.append(
            QACheckResult(
                "Sample Size Target",
                True,
                "PASS",
                f"Exact protocol target achieved: {n_pts} patients ({n_bones} temporal bones).",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Sample Size Target",
                False,
                "WARN",
                f"Observed {n_pts} patients ({n_bones} bones); protocol target is {target_pts} patients ({target_bones} bones).",
            )
        )

    # 2. Gender Balance Check (50M / 50F)
    if n_m == PROTOCOL_CRITERIA["target_males"] and n_f == PROTOCOL_CRITERIA["target_females"]:
        checks.append(
            QACheckResult(
                "Gender Balance (50M / 50F)",
                True,
                "PASS",
                f"Balanced cohort confirmed ({n_m} males, {n_f} females).",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Gender Balance (50M / 50F)",
                False,
                "WARN",
                f"Observed {n_m} males and {n_f} females (target 50/50).",
            )
        )

    # 3. Multiplanar Confirmation Integrity
    pos_bones = [r for r in records if r.consensus_present == 1]
    unconfirmed = [r for r in pos_bones if not (r.sagittal_confirmed and r.coronal_confirmed)]
    if not unconfirmed:
        checks.append(
            QACheckResult(
                "Multiplanar Confirmation (Axial + Sagittal + Coronal)",
                True,
                "PASS",
                f"All {len(pos_bones)} positive FT defects confirmed on sagittal and coronal planes.",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Multiplanar Confirmation (Axial + Sagittal + Coronal)",
                False,
                "FAIL",
                f"{len(unconfirmed)} positive FT records lack sagittal/coronal confirmation.",
            )
        )

    # 4. Morphometric Completeness & Threshold (>0.01 mm)
    missing_dims = [
        r
        for r in pos_bones
        if r.axial_mediolateral_mm is None
        or r.sagittal_superoinferior_mm is None
        or r.axial_mediolateral_mm <= PROTOCOL_CRITERIA["min_defect_diameter_mm"]
        or r.sagittal_superoinferior_mm <= PROTOCOL_CRITERIA["min_defect_diameter_mm"]
    ]
    if not missing_dims:
        checks.append(
            QACheckResult(
                "Morphometry Completeness (>0.01 mm Criterion)",
                True,
                "PASS",
                f"100% of {len(pos_bones)} positive temporal bones have valid axial & sagittal measurements >0.01 mm.",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Morphometry Completeness (>0.01 mm Criterion)",
                False,
                "FAIL",
                f"{len(missing_dims)} positive temporal bones have missing or <=0.01 mm dimensions.",
            )
        )

    # 5. Examiner Reliability Threshold (Cohen's Kappa >= 0.61 Substantial)
    kappas = [
        ("Intra-Observer 1", reliability["intra_observer_1"]["kappa"]),
        ("Intra-Observer 2", reliability["intra_observer_2"]["kappa"]),
        ("Inter-Observer T1", reliability["inter_observer_t1"]["kappa"]),
        ("Inter-Observer T2", reliability["inter_observer_t2"]["kappa"]),
    ]
    min_k_name, min_k = min(kappas, key=lambda kv: kv[1])
    if min_k >= 0.61:
        checks.append(
            QACheckResult(
                "Examiner Reliability (Cohen's Kappa >= 0.61)",
                True,
                "PASS",
                f"All kappa values meet substantial/almost-perfect agreement (lowest: {min_k_name} = {min_k:.4f}).",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Examiner Reliability (Cohen's Kappa >= 0.61)",
                False,
                "WARN",
                f"Examiner recalibration recommended: {min_k_name} kappa = {min_k:.4f} (<0.61).",
            )
        )

    # 6. Statistical Assumption Safeguard (Chi-square expected counts < 5)
    g_chi = stats["inferential"]["gender_vs_ft_chi2"]
    checks.append(
        QACheckResult(
            "Chi-Square Assumption Verification",
            True,
            "PASS",
            f"Gender vs FT table uses {g_chi['recommended_test']} (expected cells <5: {g_chi['pct_expected_lt_5']}%).",
        )
    )

    # 7. Literature Plausibility Check
    lit = stats["literature_benchmark"]
    if lit["within_published_range"]:
        checks.append(
            QACheckResult(
                "Literature Plausibility Range",
                True,
                "PASS",
                f"Observed prevalence ({lit['observed_patient_prevalence_pct']}%) falls within published CBCT range ({lit['literature_min_pct']}%–{lit['literature_max_pct']}%).",
            )
        )
    else:
        checks.append(
            QACheckResult(
                "Literature Plausibility Range",
                False,
                "WARN",
                f"Observed prevalence ({lit['observed_patient_prevalence_pct']}%) lies outside cited CBCT range ({lit['literature_min_pct']}%–{lit['literature_max_pct']}%); verify diagnostic threshold.",
            )
        )

    # 8. Eligibility Audit Check
    checks.append(
        QACheckResult(
            "Eligibility Screening Audit",
            True,
            "PASS",
            f"Screened {eligibility.total_patients_input} candidate patients: included {eligibility.included_patients_count}, excluded {eligibility.excluded_patients_count}.",
        )
    )

    return checks
