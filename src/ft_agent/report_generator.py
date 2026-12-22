"""Stage 6: Autonomous Thesis/Manuscript Markdown report, SPSS CSV, JSON trace, and Interactive HTML Dashboard."""

import csv
import json
from datetime import datetime, timezone
from html import escape
from pathlib import Path
from typing import Any, Dict, List

from .config import CBCT_ARMAMENTARIUM, STUDY_METADATA, classify_age_group
from .models import AgentStepLog, EligibilityReport, QACheckResult, TemporalBoneRecord


def _fmt_mean_sd(stat: Dict[str, Any]) -> str:
    if stat.get("mean") is None:
        return "—"
    return f"{stat['mean']:.2f} ± {stat['sd']:.2f}"


def _fmt_p(p: Any) -> str:
    if p is None:
        return "—"
    if p < 0.001:
        return "<0.001*"
    return f"{p:.4f}{'*' if p < 0.05 else ''}"


def export_spss_ready_csv(records: List[TemporalBoneRecord], out_path: Path) -> Path:
    """Export numeric-coded dataset ready for direct SPSS v25 import."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    age_code_map = {"Young": 1, "Middle-Aged": 2, "Older Adults": 3}
    morph_code_map = {"None": 0, "Ovoid": 1, "Round": 2, "Irregular": 3}

    fieldnames = [
        "Patient_ID",
        "Age_Years",
        "Age_Group_Code",
        "Sex_Code_0M_1F",
        "Side_Code_1R_2L",
        "FOV_Code",
        "Obs1_T1",
        "Obs1_T2",
        "Obs2_T1",
        "Obs2_T2",
        "FT_Present_0No_1Yes",
        "Morphology_Code",
        "Axial_Mediolateral_mm",
        "Sagittal_Superoinferior_mm",
    ]
    with open(out_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in records:
            grp = classify_age_group(r.age)
            writer.writerow(
                {
                    "Patient_ID": r.patient_id,
                    "Age_Years": r.age,
                    "Age_Group_Code": age_code_map.get(grp, 0),
                    "Sex_Code_0M_1F": 1 if r.sex == "Female" else 0,
                    "Side_Code_1R_2L": 1 if r.side == "Right" else 2,
                    "FOV_Code": 1 if r.fov_cm == "7.5x14.5" else 2,
                    "Obs1_T1": r.obs1_t1_present,
                    "Obs1_T2": r.obs1_t2_present,
                    "Obs2_T1": r.obs2_t1_present,
                    "Obs2_T2": r.obs2_t2_present,
                    "FT_Present_0No_1Yes": r.consensus_present,
                    "Morphology_Code": morph_code_map.get(r.morphology, 0),
                    "Axial_Mediolateral_mm": "" if r.axial_mediolateral_mm is None else r.axial_mediolateral_mm,
                    "Sagittal_Superoinferior_mm": "" if r.sagittal_superoinferior_mm is None else r.sagittal_superoinferior_mm,
                }
            )
    return out_path


def write_markdown_report(
    out_path: Path,
    eligibility: EligibilityReport,
    reliability: Dict[str, Any],
    stats: Dict[str, Any],
    qa_checks: List[QACheckResult],
    synthesis: Dict[str, Any],
    figure_paths: Dict[str, str],
    steps: List[AgentStepLog],
    is_demo: bool,
) -> Path:
    """Write complete populated Thesis/Manuscript Results & Discussion Markdown report."""
    sample = stats["sample"]
    prev = stats["prevalence"]
    dims = stats["dimensions"]
    inf = stats["inferential"]
    risk = stats["clinical_risk"]
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    banner = (
        "> **SIMULATED DEMO RUN:** This report was automatically generated using a protocol-calibrated "
        "simulated 100-patient cohort to demonstrate the autonomous research agent end-to-end. "
        "Run `python3 run_agent.py --input <your_clinical_data.csv>` to generate final thesis results "
        "from your Rajarajeswari Dental College Scanora 3D CBCT dataset.\n"
        if is_demo
        else "> **CLINICAL DATASET RUN:** Generated directly from the supplied CBCT study dataset.\n"
    )

    lines: List[str] = [
        f"# Autonomous Study Report: {STUDY_METADATA['title']}",
        "",
        banner,
        f"- **Institution:** {STUDY_METADATA['department']}, {STUDY_METADATA['institution']}, {STUDY_METADATA['address']}",
        f"- **CBCT System:** {CBCT_ARMAMENTARIUM['machine']} | **Software:** {CBCT_ARMAMENTARIUM['software']}",
        f"- **Statistical Engine:** {STUDY_METADATA['statistical_software_target']} ($\\alpha = {STUDY_METADATA['alpha']}$)",
        f"- **Reasoning Engine:** {synthesis['engine']}",
        f"- **Generated At:** {now_str}",
        "",
        "---",
        "",
        "## 1. Executive Summary",
        "",
    ]
    for bullet in synthesis["executive_findings"]:
        lines.append(f"- {bullet}")

    if synthesis.get("llm_abstract"):
        lines.extend(["", "### AI-Synthesized Structured Abstract", "", synthesis["llm_abstract"]])

    lines.extend(
        [
            "",
            "---",
            "",
            "## 2. Eligibility Screening Summary (CONSORT Audit)",
            "",
            f"- **Candidate Patients Screened:** {eligibility.total_patients_input} ({eligibility.total_records_input} temporal bones)",
            f"- **Eligible Patients Included:** {eligibility.included_patients_count} ({len(eligibility.included_records)} temporal bones)",
            f"- **Patients Excluded:** {eligibility.excluded_patients_count}",
        ]
    )
    if eligibility.exclusion_reason_counts:
        lines.append("")
        lines.append("| Exclusion Reason | Excluded Patients (n) |")
        lines.append("| :--- | :---: |")
        for reason, cnt in sorted(eligibility.exclusion_reason_counts.items()):
            lines.append(f"| {reason} | {cnt} |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Results Tables",
            "",
            f"### Table 1: Overall Prevalence and Laterality of Foramen Tympanicum (N = {sample['n_patients']} Patients / {sample['n_temporal_bones']} Temporal Bones)",
            "",
            "| Category | Frequency (n) | Percentage (%) |",
            "| :--- | :---: | :---: |",
            f"| **Patients with FT (At least one side)** | {prev['patients_with_ft']} | {prev['patient_prevalence_pct']:.2f}% |",
            f"| — Unilateral Right | {prev['unilateral_right']} | {prev['unilateral_right_pct']:.2f}% |",
            f"| — Unilateral Left | {prev['unilateral_left']} | {prev['unilateral_left_pct']:.2f}% |",
            f"| — Bilateral | {prev['bilateral']} | {prev['bilateral_pct']:.2f}% |",
            f"| **Patients without FT** | {prev['patients_without_ft']} | {100.0 - prev['patient_prevalence_pct']:.2f}% |",
            f"| **Temporal Bones with FT (out of {sample['n_temporal_bones']})** | {prev['bones_with_ft']} | {prev['bone_prevalence_pct']:.2f}% |",
            f"| — Right Temporal Bones | {prev['right_bones_ft']} | {prev['right_bones_pct']:.2f}% |",
            f"| — Left Temporal Bones | {prev['left_bones_ft']} | {prev['left_bones_pct']:.2f}% |",
            "",
            "### Table 2: Association of Foramen Tympanicum with Gender and Age Group",
            "",
            "| Demographic Variable | FT Present n (%) | FT Absent n (%) | Total n | Statistical Test | p-value |",
            "| :--- | :---: | :---: | :---: | :---: | :---: |",
            f"| **Male** | {prev['male_ft']} ({prev['male_prevalence_pct']:.1f}%) | {sample['n_males'] - prev['male_ft']} ({100.0 - prev['male_prevalence_pct']:.1f}%) | {sample['n_males']} | {inf['gender_vs_ft_chi2']['recommended_test']} ($\\chi^2={inf['gender_vs_ft_chi2']['chi2']:.3f}$) | {_fmt_p(inf['gender_vs_ft_chi2']['recommended_p_value'])} |",
            f"| **Female** | {prev['female_ft']} ({prev['female_prevalence_pct']:.1f}%) | {sample['n_females'] - prev['female_ft']} ({100.0 - prev['female_prevalence_pct']:.1f}%) | {sample['n_females']} | (t-test prevalence check: $t={inf['gender_vs_ft_ttest']['t_stat']}$) | {_fmt_p(inf['gender_vs_ft_ttest']['p_value'])} |",
        ]
    )
    age_chi = inf["age_group_vs_ft_chi2"]
    for idx, grp in enumerate(prev["by_age_group"]):
        test_col = f"$\\chi^2={age_chi.get('chi2', 0):.3f}$ (df={age_chi.get('df', 0)})" if idx == 0 else "—"
        p_col = _fmt_p(age_chi.get("recommended_p_value", age_chi.get("p_value"))) if idx == 0 else "—"
        lines.append(
            f"| **{grp['age_group']}** | {grp['ft_present']} ({grp['prevalence_pct']:.1f}%) | {grp['ft_absent']} ({100.0 - grp['prevalence_pct']:.1f}%) | {grp['total']} | {test_col} | {p_col} |"
        )

    ax_g = inf["axial_by_gender_ttest"]
    sag_g = inf["sagittal_by_gender_ttest"]
    ax_s = inf["axial_by_side_ttest"]
    sag_s = inf["sagittal_by_side_ttest"]

    lines.extend(
        [
            "",
            "### Table 3: Comparison of Foramen Tympanicum Dimensions (mm) by Gender and Side",
            "",
            "| Dimension (Plane) | Overall Mean ± SD | Male Mean ± SD | Female Mean ± SD | Gender t (p-value) | Right Mean ± SD | Left Mean ± SD | Side t (p-value) |",
            "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
            f"| **Mediolateral (Axial, mm)** | {_fmt_mean_sd(dims['axial_overall'])} | {_fmt_mean_sd(dims['axial_male'])} | {_fmt_mean_sd(dims['axial_female'])} | {ax_g['t_stat']} ({_fmt_p(ax_g['p_value'])}) | {_fmt_mean_sd(dims['axial_right'])} | {_fmt_mean_sd(dims['axial_left'])} | {ax_s['t_stat']} ({_fmt_p(ax_s['p_value'])}) |",
            f"| **Superoinferior (Sagittal, mm)** | {_fmt_mean_sd(dims['sagittal_overall'])} | {_fmt_mean_sd(dims['sagittal_male'])} | {_fmt_mean_sd(dims['sagittal_female'])} | {sag_g['t_stat']} ({_fmt_p(sag_g['p_value'])}) | {_fmt_mean_sd(dims['sagittal_right'])} | {_fmt_mean_sd(dims['sagittal_left'])} | {sag_s['t_stat']} ({_fmt_p(sag_s['p_value'])}) |",
            "",
            "### Table 4: Observer Agreement (Cohen's Kappa & ICC) and Correlation Analysis",
            "",
            "| Metric | Statistic | p-value | Interpretation |",
            "| :--- | :---: | :---: | :--- |",
            f"| Intra-observer Agreement (Examiner 1: T1 vs T2) | $\\kappa = {reliability['intra_observer_1']['kappa']:.4f}$ | {_fmt_p(reliability['intra_observer_1']['p_value'])} | {reliability['intra_observer_1']['interpretation']} ({reliability['intra_observer_1']['observed_agreement_pct']}% agreement) |",
            f"| Intra-observer Agreement (Examiner 2: T1 vs T2) | $\\kappa = {reliability['intra_observer_2']['kappa']:.4f}$ | {_fmt_p(reliability['intra_observer_2']['p_value'])} | {reliability['intra_observer_2']['interpretation']} ({reliability['intra_observer_2']['observed_agreement_pct']}% agreement) |",
            f"| Inter-observer Agreement (Examiner 1 vs 2 at T1) | $\\kappa = {reliability['inter_observer_t1']['kappa']:.4f}$ | {_fmt_p(reliability['inter_observer_t1']['p_value'])} | {reliability['inter_observer_t1']['interpretation']} ({reliability['inter_observer_t1']['observed_agreement_pct']}% agreement) |",
            f"| Inter-observer Agreement (Examiner 1 vs 2 at T2) | $\\kappa = {reliability['inter_observer_t2']['kappa']:.4f}$ | {_fmt_p(reliability['inter_observer_t2']['p_value'])} | {reliability['inter_observer_t2']['interpretation']} ({reliability['inter_observer_t2']['observed_agreement_pct']}% agreement) |",
            f"| Continuous Morphometry Reliability (Axial / Sagittal ICC 2,1) | {reliability['continuous_morphometry']['axial_icc_2_1']} / {reliability['continuous_morphometry']['sagittal_icc_2_1']} | — | Mean Abs. Diff: {reliability['continuous_morphometry']['axial_mae_mm']} / {reliability['continuous_morphometry']['sagittal_mae_mm']} mm |",
            f"| Pearson Correlation: Age vs Axial Mediolateral (mm) | $r = {inf['corr_age_vs_axial']['r']}$ ($\\rho = {inf['corr_age_vs_axial']['spearman_rho']}$) | {_fmt_p(inf['corr_age_vs_axial']['p_value'])} | {'Significant' if inf['corr_age_vs_axial']['significant'] else 'Not significant'} |",
            f"| Pearson Correlation: Age vs Sagittal Superoinferior (mm) | $r = {inf['corr_age_vs_sagittal']['r']}$ ($\\rho = {inf['corr_age_vs_sagittal']['spearman_rho']}$) | {_fmt_p(inf['corr_age_vs_sagittal']['p_value'])} | {'Significant' if inf['corr_age_vs_sagittal']['significant'] else 'Not significant'} |",
            f"| Point-Biserial Correlation: Sex vs Axial Dimension | $r = {inf['corr_sex_vs_axial']['r']}$ | {_fmt_p(inf['corr_sex_vs_axial']['p_value'])} | {'Significant' if inf['corr_sex_vs_axial']['significant'] else 'Not significant'} |",
            f"| Pearson Correlation: Axial vs Sagittal Dimensions | $r = {inf['corr_axial_vs_sagittal']['r']}$ | {_fmt_p(inf['corr_axial_vs_sagittal']['p_value'])} | {'Significant' if inf['corr_axial_vs_sagittal']['significant'] else 'Not significant'} |",
            "",
            "> `*` Denotes statistical significance at $p < 0.05$.",
            "",
            "---",
            "",
            "## 4. Visual Analytics",
            "",
            "![Figure 1: Prevalence](./figures/fig1_prevalence_demographics.svg)",
            "",
            "![Figure 2: Dimensions](./figures/fig2_dimensions_comparison.svg)",
            "",
            "![Figure 3: Age Correlation](./figures/fig3_age_dimension_correlation.svg)",
            "",
            "![Figure 4: Literature Comparison](./figures/fig4_literature_comparison.svg)",
            "",
            "---",
            "",
            "## 5. Discussion & Clinical Implications",
            "",
        ]
    )
    for para in synthesis["discussion_paragraphs"]:
        lines.extend([para, ""])

    lines.extend(
        [
            "### Clinical Recommendations",
            "",
        ]
    )
    for rec in synthesis["clinical_recommendations"]:
        lines.append(f"- {rec}")

    lines.extend(
        [
            "",
            f"**TMJ Arthroscopy Risk Stratification (Threshold $\\ge {risk['arthroscopy_threshold_mm']:.1f}$ mm):** "
            f"{risk['high_risk_bones_count']} temporal bones ({risk['high_risk_pct_of_ft_bones']}% of positive defects) across "
            f"{risk['high_risk_patients_count']} patients met or exceeded the 3.0 mm clinical threshold.",
            "",
            "---",
            "",
            "## 6. Autonomous Quality Assurance (QA) Audit",
            "",
            "| Check | Status | Detail |",
            "| :--- | :---: | :--- |",
        ]
    )
    for chk in qa_checks:
        lines.append(f"| {chk.check_name} | **{chk.severity}** | {chk.detail} |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 7. Autonomous Agent Execution Trace",
            "",
            "| Step | Stage | Action | Observation | Duration (ms) |",
            "| :---: | :--- | :--- | :--- | :---: |",
        ]
    )
    for st in steps:
        lines.append(
            f"| {st.step_number} | {st.stage} | {st.action} | {st.observation} | {st.duration_ms:.1f} |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 8. References",
            "",
            "1. Hasani M, et al. (2022). Association between Foramen Huschke and TMJ disorders on CBCT (118 cases, 256 controls).",
            "2. Akbulut N, et al. (2014). Occurrence and location of Foramen Tympanicum by orthodontic malocclusion and sex in a Turkish CBCT sample.",
            "3. Deniz Y, et al. (2017). Prevalence, location, and size of Foramen Tympanicum in 200 CBCT scans (400 ears).",
            "4. Tozoglu U, et al. (2012). Prevalence and location of Foramen Huschke in 207 FPD-based CBCT scans (414 ears).",
            "5. Akbulut A, et al. (2020). Prevalence and morphometric characteristics of Foramen Huschke in 600 temporal bones.",
            "6. Sohilipour S, et al. (2016). Cross-sectional CBCT assessment of Foramen Huschke in Isfahan Province (159 patients, 318 ears).",
            "",
        ]
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8")
    return out_path


def write_interactive_dashboard_html(
    out_path: Path,
    eligibility: EligibilityReport,
    records: List[TemporalBoneRecord],
    reliability: Dict[str, Any],
    stats: Dict[str, Any],
    qa_checks: List[QACheckResult],
    synthesis: Dict[str, Any],
    figure_paths: Dict[str, str],
    steps: List[AgentStepLog],
    is_demo: bool,
) -> Path:
    """Write a self-contained interactive HTML scientific dashboard embedding all SVGs and live filters."""
    svg1 = Path(figure_paths["fig1_prevalence"]).read_text(encoding="utf-8")
    svg2 = Path(figure_paths["fig2_dimensions"]).read_text(encoding="utf-8")
    svg3 = Path(figure_paths["fig3_correlation"]).read_text(encoding="utf-8")
    svg4 = Path(figure_paths["fig4_literature"]).read_text(encoding="utf-8")

    sample = stats["sample"]
    prev = stats["prevalence"]
    dims = stats["dimensions"]
    risk = stats["clinical_risk"]

    table_rows_json = json.dumps(
        [
            {
                "id": r.patient_id,
                "age": r.age,
                "age_group": classify_age_group(r.age),
                "sex": r.sex,
                "side": r.side,
                "ft": "Present" if r.consensus_present == 1 else "Absent",
                "morph": r.morphology,
                "axial": r.axial_mediolateral_mm,
                "sagittal": r.sagittal_superoinferior_mm,
            }
            for r in records
        ]
    )

    qa_html = "".join(
        f'<div class="qa-item qa-{c.severity.lower()}">'
        f'<span class="badge badge-{c.severity.lower()}">{escape(c.severity)}</span>'
        f'<div><strong>{escape(c.check_name)}</strong><p>{escape(c.detail)}</p></div></div>'
        for c in qa_checks
    )

    trace_html = "".join(
        f'<tr><td>{s.step_number}</td><td><strong>{escape(s.stage)}</strong></td>'
        f'<td>{escape(s.thought)}</td><td>{escape(s.observation)}</td><td>{s.duration_ms:.1f} ms</td></tr>'
        for s in steps
    )

    findings_html = "".join(f"<li>{escape(b)}</li>" for b in synthesis["executive_findings"])
    discussion_html = "".join(f"<p>{escape(p)}</p>" for p in synthesis["discussion_paragraphs"])
    badge_text = "SIMULATED DEMO COHORT" if is_demo else "CLINICAL CBCT DATASET"
    badge_cls = "demo-pill" if is_demo else "live-pill"

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Foramen Tympanicum CBCT Autonomous Study Dashboard</title>
<style>
  :root {{
    --bg: #f8fafc; --card: #ffffff; --ink: #0f172a; --muted: #475569;
    --border: #e2e8f0; --primary: #2563eb; --accent: #0d9488;
    --pass: #16a34a; --warn: #d97706; --fail: #dc2626;
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.55; }}
  header {{ background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color: #fff; padding: 28px 32px; }}
  header h1 {{ margin: 6px 0 8px; font-size: 22px; font-weight: 700; }}
  header p {{ margin: 0; color: #cbd5e1; font-size: 13.5px; }}
  .pill {{ display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.4px; }}
  .demo-pill {{ background: #fef3c7; color: #92400e; }}
  .live-pill {{ background: #dcfce7; color: #166534; }}
  main {{ max-width: 1280px; margin: 24px auto; padding: 0 20px 48px; }}
  .kpi-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 14px; margin-bottom: 22px; }}
  .kpi {{ background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; box-shadow: 0 1px 2px rgba(15,23,42,0.04); }}
  .kpi .label {{ font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 600; }}
  .kpi .value {{ font-size: 26px; font-weight: 800; color: var(--ink); margin: 4px 0; }}
  .kpi .sub {{ font-size: 12px; color: var(--muted); }}
  .grid-2 {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(540px, 1fr)); gap: 18px; margin-bottom: 22px; }}
  .card {{ background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 20px; box-shadow: 0 1px 2px rgba(15,23,42,0.04); }}
  .card h2 {{ margin: 0 0 12px; font-size: 16px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }}
  .svg-box svg {{ width: 100%; height: auto; display: block; }}
  .qa-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 10px; }}
  .qa-item {{ display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: #fcfcfd; }}
  .qa-item p {{ margin: 2px 0 0; font-size: 12.5px; color: var(--muted); }}
  .badge {{ font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 6px; color: #fff; flex-shrink: 0; margin-top: 2px; }}
  .badge-pass {{ background: var(--pass); }}
  .badge-warn {{ background: var(--warn); }}
  .badge-fail {{ background: var(--fail); }}
  .controls {{ display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }}
  .controls input, .controls select {{ padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
  th, td {{ text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }}
  th {{ background: #f1f5f9; font-weight: 600; color: #334155; position: sticky; top: 0; }}
  .scroll-table {{ max-height: 360px; overflow-y: auto; border: 1px solid var(--border); border-radius: 8px; }}
  .tag-pos {{ background: #dbeafe; color: #1d4ed8; font-weight: 700; padding: 2px 7px; border-radius: 999px; font-size: 11.5px; }}
  .tag-neg {{ background: #f1f5f9; color: #64748b; padding: 2px 7px; border-radius: 999px; font-size: 11.5px; }}
</style>
</head>
<body>
<header>
  <span class="pill {badge_cls}">{badge_text}</span>
  <h1>{escape(STUDY_METADATA['title'])}</h1>
  <p>{escape(STUDY_METADATA['department'])}, {escape(STUDY_METADATA['institution'])} • Autonomous AI Research Agent Dashboard</p>
</header>
<main>
  <section class="kpi-grid">
    <div class="kpi"><div class="label">Patient Prevalence</div><div class="value">{prev['patient_prevalence_pct']:.1f}%</div><div class="sub">{prev['patients_with_ft']} of {sample['n_patients']} patients (Bones: {prev['bone_prevalence_pct']:.1f}%)</div></div>
    <div class="kpi"><div class="label">Axial Mediolateral</div><div class="value">{_fmt_mean_sd(dims['axial_overall'])}</div><div class="sub">mm (Mean ± SD)</div></div>
    <div class="kpi"><div class="label">Sagittal Superoinferior</div><div class="value">{_fmt_mean_sd(dims['sagittal_overall'])}</div><div class="sub">mm (Mean ± SD)</div></div>
    <div class="kpi"><div class="label">Inter-Observer Kappa</div><div class="value">{reliability['inter_observer_t1']['kappa']:.3f}</div><div class="sub">{escape(reliability['inter_observer_t1']['interpretation'])} (T1 Agreement)</div></div>
    <div class="kpi"><div class="label">Arthroscopy Risk (&ge;3 mm)</div><div class="value">{risk['high_risk_bones_count']}</div><div class="sub">bones ({risk['high_risk_patients_count']} patients)</div></div>
    <div class="kpi"><div class="label">Eligibility Screened</div><div class="value">{eligibility.included_patients_count}/{eligibility.total_patients_input}</div><div class="sub">{eligibility.excluded_patients_count} excluded per protocol</div></div>
  </section>

  <section class="grid-2">
    <div class="card svg-box">{svg1}</div>
    <div class="card svg-box">{svg2}</div>
    <div class="card svg-box">{svg3}</div>
    <div class="card svg-box">{svg4}</div>
  </section>

  <section class="card">
    <h2>Autonomous Clinical Synthesis &amp; Discussion</h2>
    <ul>{findings_html}</ul>
    {discussion_html}
  </section>

  <section class="card">
    <h2>Quality Assurance (QA) &amp; Methodological Verification Gate</h2>
    <div class="qa-grid">{qa_html}</div>
  </section>

  <section class="card">
    <h2>Interactive Temporal Bone Explorer ({len(records)} Included Temporal Bones)</h2>
    <div class="controls">
      <input id="searchBox" type="text" placeholder="Search Patient ID (e.g. FT-012)..." />
      <select id="ftFilter"><option value="all">All Status</option><option value="Present">FT Present Only</option><option value="Absent">FT Absent Only</option></select>
      <select id="sexFilter"><option value="all">All Sex</option><option value="Male">Male</option><option value="Female">Female</option></select>
      <select id="sideFilter"><option value="all">Both Sides</option><option value="Right">Right</option><option value="Left">Left</option></select>
    </div>
    <div class="scroll-table">
      <table>
        <thead><tr><th>Patient ID</th><th>Age</th><th>Age Group</th><th>Sex</th><th>Side</th><th>FT Status</th><th>Morphology</th><th>Axial (mm)</th><th>Sagittal (mm)</th></tr></thead>
        <tbody id="dataBody"></tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <h2>Autonomous Agent Execution Trace (ReAct Pipeline)</h2>
    <table>
      <thead><tr><th>#</th><th>Stage</th><th>Agent Thought</th><th>Observation</th><th>Duration</th></tr></thead>
      <tbody>{trace_html}</tbody>
    </table>
  </section>
</main>
<script>
  const ROWS = {table_rows_json};
  const body = document.getElementById("dataBody");
  const searchBox = document.getElementById("searchBox");
  const ftFilter = document.getElementById("ftFilter");
  const sexFilter = document.getElementById("sexFilter");
  const sideFilter = document.getElementById("sideFilter");

  function render() {{
    const q = searchBox.value.trim().toLowerCase();
    const ft = ftFilter.value;
    const sex = sexFilter.value;
    const side = sideFilter.value;
    const filtered = ROWS.filter(r =>
      (!q || r.id.toLowerCase().includes(q)) &&
      (ft === "all" || r.ft === ft) &&
      (sex === "all" || r.sex === sex) &&
      (side === "all" || r.side === side)
    );
    body.innerHTML = filtered.map(r => `
      <tr>
        <td><strong>${{r.id}}</strong></td>
        <td>${{r.age}}</td>
        <td>${{r.age_group}}</td>
        <td>${{r.sex}}</td>
        <td>${{r.side}}</td>
        <td><span class="${{r.ft === 'Present' ? 'tag-pos' : 'tag-neg'}}">${{r.ft}}</span></td>
        <td>${{r.morph}}</td>
        <td>${{r.axial === null ? '—' : r.axial.toFixed(2)}}</td>
        <td>${{r.sagittal === null ? '—' : r.sagittal.toFixed(2)}}</td>
      </tr>`).join("");
  }}
  [searchBox, ftFilter, sexFilter, sideFilter].forEach(el => el.addEventListener("input", render));
  render();
</script>
</body>
</html>
"""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    return out_path


def write_execution_trace_json(
    out_path: Path,
    eligibility: EligibilityReport,
    reliability: Dict[str, Any],
    stats: Dict[str, Any],
    qa_checks: List[QACheckResult],
    synthesis: Dict[str, Any],
    steps: List[AgentStepLog],
    is_demo: bool,
) -> Path:
    """Write complete machine-readable execution audit trail JSON."""
    payload = {
        "study_metadata": STUDY_METADATA,
        "cbct_armamentarium": CBCT_ARMAMENTARIUM,
        "is_simulated_demo": is_demo,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "eligibility": {
            "total_patients_input": eligibility.total_patients_input,
            "included_patients": eligibility.included_patients_count,
            "excluded_patients": eligibility.excluded_patients_count,
            "exclusion_reasons": eligibility.exclusion_reason_counts,
        },
        "reliability": reliability,
        "statistics": stats,
        "qa_checks": [c.to_dict() for c in qa_checks],
        "synthesis": synthesis,
        "agent_steps": [s.to_dict() for s in steps],
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return out_path
