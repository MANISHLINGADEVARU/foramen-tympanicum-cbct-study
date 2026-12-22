"""Stage 4: Exact SPSS-v25-equivalent biostatistics engine (zero third-party dependencies)."""

import math
from collections import defaultdict
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .config import LITERATURE_BENCHMARKS, PROTOCOL_CRITERIA, age_group_order, classify_age_group
from .models import PatientSummary, TemporalBoneRecord


# ---------------------------------------------------------------------------
# Special mathematical functions for exact p-values (Beta & Gamma distributions)
# ---------------------------------------------------------------------------

def _betacf(a: float, b: float, x: float) -> float:
    """Continued fraction for incomplete beta function (Lentz's method)."""
    max_iter = 200
    eps = 3.0e-12
    fpmin = 1.0e-30
    qab = a + b
    qap = a + 1.0
    qam = a - 1.0
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d
    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def regularized_incomplete_beta(a: float, b: float, x: float) -> float:
    """Regularized incomplete beta function I_x(a, b)."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b)
        - math.lgamma(a)
        - math.lgamma(b)
        + a * math.log(x)
        + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1.0 - x) / b


def student_t_two_tailed_p(t_stat: float, df: float) -> float:
    """Exact two-tailed p-value for Student's t distribution."""
    if df <= 0:
        return 1.0
    if math.isinf(t_stat):
        return 0.0
    x = df / (df + t_stat * t_stat)
    return max(0.0, min(1.0, regularized_incomplete_beta(df / 2.0, 0.5, x)))


def _gamma_p_series(a: float, x: float) -> float:
    if x <= 0.0:
        return 0.0
    ap = a
    total = 1.0 / a
    delta = total
    for _ in range(200):
        ap += 1.0
        delta *= x / ap
        total += delta
        if abs(delta) < abs(total) * 3.0e-12:
            break
    return total * math.exp(-x + a * math.log(x) - math.lgamma(a))


def _gamma_q_cf(a: float, x: float) -> float:
    fpmin = 1.0e-30
    b = x + 1.0 - a
    c = 1.0 / fpmin
    d = 1.0 / b
    h = d
    for i in range(1, 201):
        an = -i * (i - a)
        b += 2.0
        d = an * d + b
        if abs(d) < fpmin:
            d = fpmin
        c = b + an / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < 3.0e-12:
            break
    return math.exp(-x + a * math.log(x) - math.lgamma(a)) * h


def chi_square_survival(chi2_stat: float, df: int) -> float:
    """Upper-tail p-value P(X^2 >= chi2_stat) for chi-square distribution."""
    if df <= 0 or chi2_stat <= 0.0:
        return 1.0
    a = df / 2.0
    x = chi2_stat / 2.0
    if x < a + 1.0:
        return max(0.0, min(1.0, 1.0 - _gamma_p_series(a, x)))
    return max(0.0, min(1.0, _gamma_q_cf(a, x)))


# ---------------------------------------------------------------------------
# Core Descriptive & Inferential Tests
# ---------------------------------------------------------------------------

def descriptive_stats(values: Sequence[float]) -> Dict[str, Optional[float]]:
    n = len(values)
    if n == 0:
        return {
            "n": 0,
            "mean": None,
            "sd": None,
            "median": None,
            "iqr": None,
            "min": None,
            "max": None,
        }
    sv = sorted(values)
    mean = sum(sv) / n
    sd = math.sqrt(sum((v - mean) ** 2 for v in sv) / (n - 1)) if n > 1 else 0.0

    def _percentile(p: float) -> float:
        idx = (n - 1) * p
        lo = int(math.floor(idx))
        hi = int(math.ceil(idx))
        if lo == hi:
            return sv[lo]
        return sv[lo] + (sv[hi] - sv[lo]) * (idx - lo)

    q25 = _percentile(0.25)
    med = _percentile(0.50)
    q75 = _percentile(0.75)
    return {
        "n": n,
        "mean": round(mean, 3),
        "sd": round(sd, 3),
        "median": round(med, 3),
        "iqr": round(q75 - q25, 3),
        "min": round(sv[0], 3),
        "max": round(sv[-1], 3),
    }


def _hypergeom_prob(a: int, b: int, c: int, d: int) -> float:
    n = a + b + c + d
    log_p = (
        math.lgamma(a + b + 1)
        + math.lgamma(c + d + 1)
        + math.lgamma(a + c + 1)
        + math.lgamma(b + d + 1)
        - math.lgamma(n + 1)
        - math.lgamma(a + 1)
        - math.lgamma(b + 1)
        - math.lgamma(c + 1)
        - math.lgamma(d + 1)
    )
    return math.exp(log_p)


def fisher_exact_2x2(table: List[List[int]]) -> float:
    """Two-sided Fisher's exact test p-value for a 2x2 contingency table."""
    a, b = table[0]
    c, d = table[1]
    r1 = a + b
    r2 = c + d
    c1 = a + c
    p_obs = _hypergeom_prob(a, b, c, d)

    min_a = max(0, c1 - r2)
    max_a = min(r1, c1)
    p_two_sided = 0.0
    for cand_a in range(min_a, max_a + 1):
        cand_b = r1 - cand_a
        cand_c = c1 - cand_a
        cand_d = r2 - cand_c
        p_cand = _hypergeom_prob(cand_a, cand_b, cand_c, cand_d)
        if p_cand <= p_obs + 1e-12:
            p_two_sided += p_cand
    return max(0.0, min(1.0, p_two_sided))


def chi_square_contingency(table: List[List[int]]) -> Dict[str, Any]:
    """
    Pearson Chi-square test of independence with expected-cell-count check
    and automatic Fisher's exact p-value for 2x2 tables.
    """
    rows = len(table)
    cols = len(table[0]) if rows else 0
    row_totals = [sum(r) for r in table]
    col_totals = [sum(table[r][c] for r in range(rows)) for c in range(cols)]
    grand_total = sum(row_totals)

    if grand_total == 0 or rows < 2 or cols < 2:
        return {
            "chi2": 0.0,
            "df": 0,
            "p_value": 1.0,
            "fisher_exact_p": 1.0 if (rows == 2 and cols == 2) else None,
            "pct_expected_lt_5": 100.0,
            "recommended_p_value": 1.0,
            "recommended_test": "Insufficient data",
            "significant": False,
        }

    chi2 = 0.0
    lt5 = 0
    total_cells = rows * cols
    for r in range(rows):
        for c in range(cols):
            exp = (row_totals[r] * col_totals[c]) / grand_total
            if exp < 5.0:
                lt5 += 1
            if exp > 0:
                chi2 += ((table[r][c] - exp) ** 2) / exp

    df = (rows - 1) * (cols - 1)
    p_chi2 = chi_square_survival(chi2, df)
    pct_lt5 = (lt5 / total_cells) * 100.0

    fisher_p = fisher_exact_2x2(table) if (rows == 2 and cols == 2) else None
    if fisher_p is not None and pct_lt5 > 20.0:
        rec_p = fisher_p
        rec_test = "Fisher's Exact Test (>20% expected cells < 5)"
    else:
        rec_p = p_chi2
        rec_test = "Pearson Chi-Square"

    return {
        "chi2": round(chi2, 4),
        "df": df,
        "p_value": round(p_chi2, 6),
        "fisher_exact_p": round(fisher_p, 6) if fisher_p is not None else None,
        "pct_expected_lt_5": round(pct_lt5, 1),
        "recommended_p_value": round(rec_p, 6),
        "recommended_test": rec_test,
        "significant": rec_p < PROTOCOL_CRITERIA.get("alpha", 0.05),
    }


def independent_t_test(group_a: Sequence[float], group_b: Sequence[float]) -> Dict[str, Any]:
    """
    Independent Student's t-test (equal variances assumed, matching SPSS default)
    plus Welch's t-test and Mann-Whitney U sensitivity check.
    """
    n1, n2 = len(group_a), len(group_b)
    if n1 < 2 or n2 < 2:
        return {
            "n1": n1,
            "n2": n2,
            "mean1": round(sum(group_a) / n1, 3) if n1 else None,
            "mean2": round(sum(group_b) / n2, 3) if n2 else None,
            "t_stat": None,
            "df": None,
            "p_value": None,
            "welch_p_value": None,
            "mann_whitney_p": None,
            "significant": False,
            "note": "Insufficient sample size (n < 2 in at least one group).",
        }

    m1 = sum(group_a) / n1
    m2 = sum(group_b) / n2
    v1 = sum((x - m1) ** 2 for x in group_a) / (n1 - 1)
    v2 = sum((x - m2) ** 2 for x in group_b) / (n2 - 1)

    df_student = n1 + n2 - 2
    sp2 = (((n1 - 1) * v1) + ((n2 - 1) * v2)) / df_student
    se_student = math.sqrt(sp2 * (1.0 / n1 + 1.0 / n2))
    if se_student < 1e-12:
        t_student = 0.0
        p_student = 1.0
    else:
        t_student = (m1 - m2) / se_student
        p_student = student_t_two_tailed_p(t_student, df_student)

    # Welch's t-test
    se_welch = math.sqrt(v1 / n1 + v2 / n2)
    if se_welch < 1e-12:
        p_welch = 1.0
    else:
        t_welch = (m1 - m2) / se_welch
        num = (v1 / n1 + v2 / n2) ** 2
        den = ((v1 / n1) ** 2) / (n1 - 1) + ((v2 / n2) ** 2) / (n2 - 1)
        df_welch = num / den if den > 0 else df_student
        p_welch = student_t_two_tailed_p(t_welch, df_welch)

    # Mann-Whitney U (asymptotic normal approximation with tie correction)
    mw_p = mann_whitney_u_p(group_a, group_b)

    return {
        "n1": n1,
        "n2": n2,
        "mean1": round(m1, 3),
        "sd1": round(math.sqrt(v1), 3),
        "mean2": round(m2, 3),
        "sd2": round(math.sqrt(v2), 3),
        "mean_diff": round(m1 - m2, 3),
        "t_stat": round(t_student, 4),
        "df": df_student,
        "p_value": round(p_student, 6),
        "welch_p_value": round(p_welch, 6),
        "mann_whitney_p": round(mw_p, 6),
        "significant": p_student < 0.05,
    }


def _average_ranks(values: Sequence[float]) -> Tuple[List[float], List[int]]:
    indexed = sorted(enumerate(values), key=lambda kv: kv[1])
    ranks = [0.0] * len(values)
    tie_sizes: List[int] = []
    i = 0
    while i < len(indexed):
        j = i
        while j + 1 < len(indexed) and indexed[j + 1][1] == indexed[i][1]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1.0
        tie_len = j - i + 1
        if tie_len > 1:
            tie_sizes.append(tie_len)
        for k in range(i, j + 1):
            ranks[indexed[k][0]] = avg_rank
        i = j + 1
    return ranks, tie_sizes


def mann_whitney_u_p(group_a: Sequence[float], group_b: Sequence[float]) -> float:
    """Two-tailed Mann-Whitney U test (tie-corrected normal approximation)."""
    n1, n2 = len(group_a), len(group_b)
    if n1 == 0 or n2 == 0:
        return 1.0
    combined = list(group_a) + list(group_b)
    ranks, tie_sizes = _average_ranks(combined)
    r1 = sum(ranks[:n1])
    u1 = r1 - n1 * (n1 + 1) / 2.0
    n = n1 + n2
    mu_u = n1 * n2 / 2.0
    tie_term = sum(t * (t * t - 1) for t in tie_sizes)
    var_u = (n1 * n2 / 12.0) * ((n + 1) - tie_term / (n * (n - 1))) if n > 1 else 0.0
    if var_u <= 1e-12:
        return 1.0
    z = (abs(u1 - mu_u) - 0.5) / math.sqrt(var_u) if abs(u1 - mu_u) > 0.5 else 0.0
    return max(0.0, min(1.0, math.erfc(abs(z) / math.sqrt(2.0))))


def pearson_correlation(x: Sequence[float], y: Sequence[float]) -> Dict[str, Any]:
    """Pearson product-moment correlation r (and Spearman rho sensitivity check)."""
    n = len(x)
    if n < 3 or len(y) != n:
        return {
            "n": n,
            "r": None,
            "p_value": None,
            "spearman_rho": None,
            "spearman_p": None,
            "significant": False,
        }
    mx = sum(x) / n
    my = sum(y) / n
    dx = [xi - mx for xi in x]
    dy = [yi - my for yi in y]
    sxx = sum(v * v for v in dx)
    syy = sum(v * v for v in dy)
    sxy = sum(a * b for a, b in zip(dx, dy))

    if sxx <= 1e-12 or syy <= 1e-12:
        r = 0.0
        p_val = 1.0
    else:
        r = max(-1.0, min(1.0, sxy / math.sqrt(sxx * syy)))
        if abs(r) >= 1.0 - 1e-12:
            p_val = 0.0
        else:
            t_stat = r * math.sqrt((n - 2) / (1.0 - r * r))
            p_val = student_t_two_tailed_p(t_stat, n - 2)

    # Spearman rank correlation
    rx, _ = _average_ranks(x)
    ry, _ = _average_ranks(y)
    mrx = sum(rx) / n
    mry = sum(ry) / n
    srxx = sum((a - mrx) ** 2 for a in rx)
    sryy = sum((b - mry) ** 2 for b in ry)
    srxy = sum((a - mrx) * (b - mry) for a, b in zip(rx, ry))
    if srxx <= 1e-12 or sryy <= 1e-12:
        rho = 0.0
        p_rho = 1.0
    else:
        rho = max(-1.0, min(1.0, srxy / math.sqrt(srxx * sryy)))
        if abs(rho) >= 1.0 - 1e-12:
            p_rho = 0.0
        else:
            t_rho = rho * math.sqrt((n - 2) / (1.0 - rho * rho))
            p_rho = student_t_two_tailed_p(t_rho, n - 2)

    return {
        "n": n,
        "r": round(r, 4),
        "p_value": round(p_val, 6),
        "spearman_rho": round(rho, 4),
        "spearman_p": round(p_rho, 6),
        "significant": p_val < 0.05,
    }


# ---------------------------------------------------------------------------
# Full Study Aggregation & Analysis
# ---------------------------------------------------------------------------

def build_patient_summaries(records: List[TemporalBoneRecord]) -> List[PatientSummary]:
    """Aggregate right and left temporal bone records into patient-level summaries."""
    by_patient: Dict[str, List[TemporalBoneRecord]] = defaultdict(list)
    for rec in records:
        by_patient[rec.patient_id].append(rec)

    summaries: List[PatientSummary] = []
    risk_thresh = PROTOCOL_CRITERIA["arthroscope_risk_threshold_mm"]

    for pid, recs in sorted(by_patient.items()):
        r_rec = next((r for r in recs if r.side == "Right"), None)
        l_rec = next((r for r in recs if r.side == "Left"), None)
        r_pres = r_rec.consensus_present if r_rec else 0
        l_pres = l_rec.consensus_present if l_rec else 0
        has_ft = 1 if (r_pres or l_pres) else 0

        if r_pres and l_pres:
            laterality = "Bilateral"
        elif r_pres:
            laterality = "Unilateral Right"
        elif l_pres:
            laterality = "Unilateral Left"
        else:
            laterality = "None"

        ax_vals = [
            r.axial_mediolateral_mm
            for r in recs
            if r.consensus_present == 1 and r.axial_mediolateral_mm is not None
        ]
        sag_vals = [
            r.sagittal_superoinferior_mm
            for r in recs
            if r.consensus_present == 1 and r.sagittal_superoinferior_mm is not None
        ]
        all_dims = ax_vals + sag_vals

        base = recs[0]
        summaries.append(
            PatientSummary(
                patient_id=pid,
                age=base.age,
                age_group=classify_age_group(base.age),
                sex=base.sex,
                right_present=r_pres,
                left_present=l_pres,
                has_ft=has_ft,
                laterality=laterality,
                mean_axial_mm=round(sum(ax_vals) / len(ax_vals), 3) if ax_vals else None,
                mean_sagittal_mm=round(sum(sag_vals) / len(sag_vals), 3) if sag_vals else None,
                max_dimension_mm=round(max(all_dims), 3) if all_dims else None,
                arthroscopy_risk_flag=bool(all_dims and max(all_dims) >= risk_thresh),
            )
        )
    return summaries


def run_full_statistics(records: List[TemporalBoneRecord]) -> Dict[str, Any]:
    """Execute the complete SPSS-v25-equivalent statistical analysis plan."""
    patients = build_patient_summaries(records)
    n_patients = len(patients)
    n_bones = len(records)

    ft_patients = [p for p in patients if p.has_ft == 1]
    ft_bones = [r for r in records if r.consensus_present == 1]

    unilateral_right = sum(1 for p in patients if p.laterality == "Unilateral Right")
    unilateral_left = sum(1 for p in patients if p.laterality == "Unilateral Left")
    bilateral = sum(1 for p in patients if p.laterality == "Bilateral")

    right_bones = [r for r in records if r.side == "Right"]
    left_bones = [r for r in records if r.side == "Left"]
    right_ft_bones = [r for r in right_bones if r.consensus_present == 1]
    left_ft_bones = [r for r in left_bones if r.consensus_present == 1]

    # Demographics
    males = [p for p in patients if p.sex == "Male"]
    females = [p for p in patients if p.sex == "Female"]
    male_ft = sum(p.has_ft for p in males)
    female_ft = sum(p.has_ft for p in females)

    # 1. Chi-square / Fisher's Exact: Gender vs FT Presence (patient-level)
    gender_table = [
        [male_ft, len(males) - male_ft],
        [female_ft, len(females) - female_ft],
    ]
    gender_prevalence_chi2 = chi_square_contingency(gender_table)
    # Protocol also specifies Independent t-test for comparing prevalence among genders (0/1 coding)
    gender_prevalence_ttest = independent_t_test(
        [float(p.has_ft) for p in males],
        [float(p.has_ft) for p in females],
    )

    # 2. Chi-square: Age Group vs FT Presence
    ordered_groups = list(age_group_order())
    age_group_breakdown: List[Dict[str, Any]] = []
    age_table: List[List[int]] = []
    for grp in ordered_groups:
        grp_pts = [p for p in patients if p.age_group == grp]
        pos = sum(p.has_ft for p in grp_pts)
        neg = len(grp_pts) - pos
        age_group_breakdown.append(
            {
                "age_group": grp,
                "total": len(grp_pts),
                "ft_present": pos,
                "ft_absent": neg,
                "prevalence_pct": round((pos / len(grp_pts) * 100.0), 2) if grp_pts else 0.0,
            }
        )
        if grp_pts:
            age_table.append([pos, neg])
    age_group_chi2 = chi_square_contingency(age_table) if len(age_table) >= 2 else {"p_value": 1.0, "significant": False}

    # 3. Chi-square: Age Group vs Gender (explicitly noted in protocol)
    age_gender_table = [
        [
            sum(1 for p in patients if p.age_group == grp and p.sex == "Male"),
            sum(1 for p in patients if p.age_group == grp and p.sex == "Female"),
        ]
        for grp in ordered_groups
        if any(p.age_group == grp for p in patients)
    ]
    age_gender_chi2 = chi_square_contingency(age_gender_table)

    # 4. Chi-square: Side (Right vs Left) vs FT Presence (temporal-bone level)
    side_table = [
        [len(right_ft_bones), len(right_bones) - len(right_ft_bones)],
        [len(left_ft_bones), len(left_bones) - len(left_ft_bones)],
    ]
    side_chi2 = chi_square_contingency(side_table)

    # 5. Morphometric Dimensions (temporal bones with FT present)
    all_axial = [r.axial_mediolateral_mm for r in ft_bones if r.axial_mediolateral_mm is not None]
    all_sagittal = [r.sagittal_superoinferior_mm for r in ft_bones if r.sagittal_superoinferior_mm is not None]

    male_axial = [r.axial_mediolateral_mm for r in ft_bones if r.sex == "Male" and r.axial_mediolateral_mm is not None]
    female_axial = [r.axial_mediolateral_mm for r in ft_bones if r.sex == "Female" and r.axial_mediolateral_mm is not None]
    male_sag = [r.sagittal_superoinferior_mm for r in ft_bones if r.sex == "Male" and r.sagittal_superoinferior_mm is not None]
    female_sag = [r.sagittal_superoinferior_mm for r in ft_bones if r.sex == "Female" and r.sagittal_superoinferior_mm is not None]

    right_axial = [r.axial_mediolateral_mm for r in ft_bones if r.side == "Right" and r.axial_mediolateral_mm is not None]
    left_axial = [r.axial_mediolateral_mm for r in ft_bones if r.side == "Left" and r.axial_mediolateral_mm is not None]
    right_sag = [r.sagittal_superoinferior_mm for r in ft_bones if r.side == "Right" and r.sagittal_superoinferior_mm is not None]
    left_sag = [r.sagittal_superoinferior_mm for r in ft_bones if r.side == "Left" and r.sagittal_superoinferior_mm is not None]

    axial_by_gender_t = independent_t_test(male_axial, female_axial)
    sagittal_by_gender_t = independent_t_test(male_sag, female_sag)
    axial_by_side_t = independent_t_test(right_axial, left_axial)
    sagittal_by_side_t = independent_t_test(right_sag, left_sag)

    # Age comparison: FT present vs FT absent patients
    age_ft_pos = [float(p.age) for p in patients if p.has_ft == 1]
    age_ft_neg = [float(p.age) for p in patients if p.has_ft == 0]
    age_ft_comparison_t = independent_t_test(age_ft_pos, age_ft_neg)

    # 6. Correlations (Pearson r + Spearman rho)
    ax_age_pairs = [(float(r.age), r.axial_mediolateral_mm) for r in ft_bones if r.axial_mediolateral_mm is not None]
    sag_age_pairs = [(float(r.age), r.sagittal_superoinferior_mm) for r in ft_bones if r.sagittal_superoinferior_mm is not None]
    ax_sex_pairs = [(1.0 if r.sex == "Female" else 0.0, r.axial_mediolateral_mm) for r in ft_bones if r.axial_mediolateral_mm is not None]
    sag_sex_pairs = [(1.0 if r.sex == "Female" else 0.0, r.sagittal_superoinferior_mm) for r in ft_bones if r.sagittal_superoinferior_mm is not None]
    ax_sag_pairs = [
        (r.axial_mediolateral_mm, r.sagittal_superoinferior_mm)
        for r in ft_bones
        if r.axial_mediolateral_mm is not None and r.sagittal_superoinferior_mm is not None
    ]

    corr_age_axial = pearson_correlation([a for a, _ in ax_age_pairs], [b for _, b in ax_age_pairs])
    corr_age_sagittal = pearson_correlation([a for a, _ in sag_age_pairs], [b for _, b in sag_age_pairs])
    corr_sex_axial = pearson_correlation([a for a, _ in ax_sex_pairs], [b for _, b in ax_sex_pairs])
    corr_sex_sagittal = pearson_correlation([a for a, _ in sag_sex_pairs], [b for _, b in sag_sex_pairs])
    corr_axial_sagittal = pearson_correlation([a for a, _ in ax_sag_pairs], [b for _, b in ax_sag_pairs])

    # Morphology breakdown among positive temporal bones
    morph_counts: Dict[str, int] = defaultdict(int)
    for r in ft_bones:
        morph_counts[r.morphology or "Unspecified"] += 1

    # Clinical arthroscopy risk (>= 3.0 mm)
    high_risk_bones = [
        r
        for r in ft_bones
        if max(r.axial_mediolateral_mm or 0.0, r.sagittal_superoinferior_mm or 0.0)
        >= PROTOCOL_CRITERIA["arthroscope_risk_threshold_mm"]
    ]
    high_risk_patients = [p for p in patients if p.arthroscopy_risk_flag]

    # Literature benchmarking
    obs_prev_pct = round((len(ft_patients) / n_patients * 100.0), 2) if n_patients else 0.0
    obs_bone_prev_pct = round((len(ft_bones) / n_bones * 100.0), 2) if n_bones else 0.0
    lit_prevs = [b.prevalence_pct for b in LITERATURE_BENCHMARKS]
    lit_summary = {
        "observed_patient_prevalence_pct": obs_prev_pct,
        "literature_min_pct": min(lit_prevs),
        "literature_max_pct": max(lit_prevs),
        "literature_mean_pct": round(sum(lit_prevs) / len(lit_prevs), 2),
        "within_published_range": min(lit_prevs) <= obs_prev_pct <= max(lit_prevs),
        "benchmarks": [
            {
                "ref_id": b.ref_id,
                "label": f"{b.citation} ({b.year})",
                "population": b.population,
                "patients": b.patients,
                "prevalence_pct": b.prevalence_pct,
                "mean_axial_mm": b.mean_axial_mm,
                "mean_sagittal_mm": b.mean_sagittal_mm,
            }
            for b in LITERATURE_BENCHMARKS
        ],
    }

    return {
        "sample": {
            "n_patients": n_patients,
            "n_temporal_bones": n_bones,
            "n_males": len(males),
            "n_females": len(females),
            "age_overall": descriptive_stats([float(p.age) for p in patients]),
            "age_ft_present": descriptive_stats(age_ft_pos),
            "age_ft_absent": descriptive_stats(age_ft_neg),
        },
        "prevalence": {
            "patients_with_ft": len(ft_patients),
            "patients_without_ft": n_patients - len(ft_patients),
            "patient_prevalence_pct": obs_prev_pct,
            "bones_with_ft": len(ft_bones),
            "bone_prevalence_pct": obs_bone_prev_pct,
            "unilateral_right": unilateral_right,
            "unilateral_right_pct": round(unilateral_right / n_patients * 100.0, 2) if n_patients else 0.0,
            "unilateral_left": unilateral_left,
            "unilateral_left_pct": round(unilateral_left / n_patients * 100.0, 2) if n_patients else 0.0,
            "bilateral": bilateral,
            "bilateral_pct": round(bilateral / n_patients * 100.0, 2) if n_patients else 0.0,
            "right_bones_ft": len(right_ft_bones),
            "right_bones_pct": round(len(right_ft_bones) / len(right_bones) * 100.0, 2) if right_bones else 0.0,
            "left_bones_ft": len(left_ft_bones),
            "left_bones_pct": round(len(left_ft_bones) / len(left_bones) * 100.0, 2) if left_bones else 0.0,
            "male_ft": male_ft,
            "male_prevalence_pct": round(male_ft / len(males) * 100.0, 2) if males else 0.0,
            "female_ft": female_ft,
            "female_prevalence_pct": round(female_ft / len(females) * 100.0, 2) if females else 0.0,
            "by_age_group": age_group_breakdown,
        },
        "morphology": dict(morph_counts),
        "dimensions": {
            "axial_overall": descriptive_stats(all_axial),
            "sagittal_overall": descriptive_stats(all_sagittal),
            "axial_male": descriptive_stats(male_axial),
            "axial_female": descriptive_stats(female_axial),
            "sagittal_male": descriptive_stats(male_sag),
            "sagittal_female": descriptive_stats(female_sag),
            "axial_right": descriptive_stats(right_axial),
            "axial_left": descriptive_stats(left_axial),
            "sagittal_right": descriptive_stats(right_sag),
            "sagittal_left": descriptive_stats(left_sag),
        },
        "inferential": {
            "gender_vs_ft_chi2": gender_prevalence_chi2,
            "gender_vs_ft_ttest": gender_prevalence_ttest,
            "age_group_vs_ft_chi2": age_group_chi2,
            "age_group_vs_gender_chi2": age_gender_chi2,
            "side_vs_ft_chi2": side_chi2,
            "age_ft_present_vs_absent_ttest": age_ft_comparison_t,
            "axial_by_gender_ttest": axial_by_gender_t,
            "sagittal_by_gender_ttest": sagittal_by_gender_t,
            "axial_by_side_ttest": axial_by_side_t,
            "sagittal_by_side_ttest": sagittal_by_side_t,
            "corr_age_vs_axial": corr_age_axial,
            "corr_age_vs_sagittal": corr_age_sagittal,
            "corr_sex_vs_axial": corr_sex_axial,
            "corr_sex_vs_sagittal": corr_sex_sagittal,
            "corr_axial_vs_sagittal": corr_axial_sagittal,
        },
        "clinical_risk": {
            "arthroscopy_threshold_mm": PROTOCOL_CRITERIA["arthroscope_risk_threshold_mm"],
            "high_risk_bones_count": len(high_risk_bones),
            "high_risk_patients_count": len(high_risk_patients),
            "high_risk_pct_of_ft_bones": round(len(high_risk_bones) / len(ft_bones) * 100.0, 2) if ft_bones else 0.0,
        },
        "literature_benchmark": lit_summary,
        "scatter_points": [
            {
                "patient_id": r.patient_id,
                "age": r.age,
                "sex": r.sex,
                "side": r.side,
                "axial_mm": r.axial_mediolateral_mm,
                "sagittal_mm": r.sagittal_superoinferior_mm,
            }
            for r in ft_bones
            if r.axial_mediolateral_mm is not None and r.sagittal_superoinferior_mm is not None
        ],
    }
