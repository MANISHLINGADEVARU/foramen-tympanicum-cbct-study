"""Autonomous AI Research Agent Orchestrator for the Foramen Tympanicum CBCT Study."""

import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from .cbct_analyzer import load_crf_csv, save_crf_csv
from .eligibility import screen_eligibility
from .llm_synthesizer import synthesize_clinical_narrative
from .models import AgentStepLog, TemporalBoneRecord
from .qa_verifier import run_qa_verification
from .reliability import evaluate_reliability
from .report_generator import (
    export_spss_ready_csv,
    write_execution_trace_json,
    write_interactive_dashboard_html,
    write_markdown_report,
)
from .statistics_engine import run_full_statistics
from .synthetic_data import generate_simulated_cohort
from .visualizer import generate_all_figures


class ForamenTympanicumAutonomousAgent:
    """
    End-to-end autonomous research agent that executes the complete Foramen Tympanicum
    (Foramen Huschke) CBCT study protocol:
      1. Data Ingestion (Clinical CRF CSV or Protocol-Calibrated Demo Cohort)
      2. Eligibility Screening (Section 7.1 Inclusion & Exclusion Criteria)
      3. Dual-Examiner Reliability Analysis (Cohen's Kappa & ICC 2,1)
      4. SPSS-v25-Equivalent Biostatistical Analysis (Descriptive + Inferential + Literature Benchmark)
      5. Publication-Quality Vector SVG Visualization (4 Scientific Figures)
      6. Autonomous Quality Assurance & Methodological Self-Critique Gate
      7. Clinical Narrative Synthesis, Thesis Markdown Report, SPSS CSV, & Interactive HTML Dashboard
    """

    def __init__(self, enable_llm: bool = True, verbose: bool = True) -> None:
        self.enable_llm = enable_llm
        self.verbose = verbose
        self.steps: List[AgentStepLog] = []

    def _log_step(
        self,
        stage: str,
        thought: str,
        action: str,
        observation: str,
        duration_ms: float,
        status: str = "completed",
        metrics: Optional[Dict[str, Any]] = None,
    ) -> AgentStepLog:
        step = AgentStepLog(
            step_number=len(self.steps) + 1,
            stage=stage,
            thought=thought,
            action=action,
            observation=observation,
            status=status,
            duration_ms=round(duration_ms, 2),
            metrics=metrics or {},
        )
        self.steps.append(step)
        if self.verbose:
            print(f"[Step {step.step_number}] {stage} ({status}, {step.duration_ms:.1f} ms)")
            print(f"  Thought:     {thought}")
            print(f"  Action:      {action}")
            print(f"  Observation: {observation}")
        return step

    def run(
        self,
        output_dir: str | Path = "outputs",
        input_csv: Optional[str | Path] = None,
        demo_seed: int = 42,
        save_demo_csv_path: Optional[str | Path] = None,
    ) -> Dict[str, Any]:
        """Autonomously plan, execute, verify, and report the entire CBCT research study."""
        self.steps = []
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        is_demo = input_csv is None

        # Stage 1: Data Acquisition / Ingestion
        t0 = time.perf_counter()
        if is_demo:
            raw_records: List[TemporalBoneRecord] = generate_simulated_cohort(
                seed=demo_seed, include_ineligible_cases=True
            )
            if save_demo_csv_path is not None:
                save_crf_csv(raw_records, save_demo_csv_path)
            action_str = f"generate_simulated_cohort(seed={demo_seed}, include_ineligible_cases=True)"
            obs_str = f"Generated {len(raw_records)} simulated temporal bone records (104 candidate patients)."
        else:
            raw_records = load_crf_csv(input_csv)
            action_str = f"load_crf_csv('{input_csv}')"
            obs_str = f"Loaded {len(raw_records)} clinical temporal bone records from '{input_csv}'."

        self._log_step(
            stage="Data Ingestion",
            thought="Acquire temporal bone CBCT observations matching Scanora 3D / ONDEMAND 3D Case Record Form schema.",
            action=action_str,
            observation=obs_str,
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={"raw_records": len(raw_records), "is_demo": is_demo},
        )

        # Stage 2: Eligibility Screening
        t0 = time.perf_counter()
        eligibility = screen_eligibility(raw_records)
        included_records = eligibility.included_records
        self._log_step(
            stage="Eligibility Screening (Section 7.1)",
            thought="Apply inclusion (age 7-75, good quality, clear EAC, Maxilla/Full Skull) and exclusion (artifacts, distortion) rules.",
            action="screen_eligibility(raw_records)",
            observation=(
                f"Included {eligibility.included_patients_count} patients ({len(included_records)} temporal bones); "
                f"excluded {eligibility.excluded_patients_count} patients."
            ),
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={
                "included_patients": eligibility.included_patients_count,
                "excluded_patients": eligibility.excluded_patients_count,
            },
        )

        # Stage 3: Dual-Examiner Reliability
        t0 = time.perf_counter()
        reliability = evaluate_reliability(included_records)
        self._log_step(
            stage="Dual-Examiner Reliability (Cohen's Kappa & ICC)",
            thought="Quantify intra-observer (T1 vs T2) and inter-observer (Examiner 1 vs 2) consistency to rule out bias.",
            action="evaluate_reliability(included_records)",
            observation=(
                f"Intra-Obs1 kappa={reliability['intra_observer_1']['kappa']:.4f}, "
                f"Intra-Obs2 kappa={reliability['intra_observer_2']['kappa']:.4f}, "
                f"Inter-T1 kappa={reliability['inter_observer_t1']['kappa']:.4f} "
                f"({reliability['inter_observer_t1']['interpretation']})."
            ),
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={
                "inter_t1_kappa": reliability["inter_observer_t1"]["kappa"],
                "axial_icc": reliability["continuous_morphometry"]["axial_icc_2_1"],
            },
        )

        # Stage 4: SPSS-Equivalent Biostatistical Analysis
        t0 = time.perf_counter()
        stats = run_full_statistics(included_records)
        prev = stats["prevalence"]
        self._log_step(
            stage="Biostatistical Analysis (SPSS v25 Equivalent)",
            thought="Compute descriptive summaries, Chi-square/Fisher exact tests, Independent t-tests, Pearson/Spearman correlations, and literature benchmarks.",
            action="run_full_statistics(included_records)",
            observation=(
                f"Patient prevalence={prev['patient_prevalence_pct']}% ({prev['patients_with_ft']}/{stats['sample']['n_patients']}); "
                f"Bone prevalence={prev['bone_prevalence_pct']}%; "
                f"Axial={stats['dimensions']['axial_overall']['mean']} mm, "
                f"Sagittal={stats['dimensions']['sagittal_overall']['mean']} mm."
            ),
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={
                "patient_prevalence_pct": prev["patient_prevalence_pct"],
                "gender_p": stats["inferential"]["gender_vs_ft_chi2"]["recommended_p_value"],
            },
        )

        # Stage 5: Publication-Grade Scientific Visualizations
        t0 = time.perf_counter()
        figures_dir = out_dir / "figures"
        figure_paths = generate_all_figures(stats, figures_dir)
        self._log_step(
            stage="Scientific Figure Generation",
            thought="Render crisp vector SVG charts for prevalence, axial/sagittal morphometry, age correlation, and literature benchmarking.",
            action=f"generate_all_figures(stats, '{figures_dir}')",
            observation=f"Generated {len(figure_paths)} publication-grade SVG figures in '{figures_dir}'.",
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={"figures_count": len(figure_paths)},
        )

        # Stage 6: Autonomous QA & Methodological Self-Critique
        t0 = time.perf_counter()
        qa_checks = run_qa_verification(eligibility, included_records, reliability, stats)
        passed_cnt = sum(1 for c in qa_checks if c.passed)
        qa_status = "completed" if passed_cnt == len(qa_checks) else "warning"
        self._log_step(
            stage="Quality Assurance & Self-Critique Gate",
            thought="Autonomously audit sample balance, multiplanar confirmation, kappa thresholds, statistical assumptions, and literature plausibility.",
            action="run_qa_verification(eligibility, included_records, reliability, stats)",
            observation=f"QA gate finished: {passed_cnt}/{len(qa_checks)} checks passed.",
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            status=qa_status,
            metrics={"qa_passed": passed_cnt, "qa_total": len(qa_checks)},
        )

        # Stage 7: Narrative Synthesis & Deliverable Generation
        t0 = time.perf_counter()
        synthesis = synthesize_clinical_narrative(
            stats=stats,
            reliability=reliability,
            qa_checks=qa_checks,
            is_demo=is_demo,
            enable_llm=self.enable_llm,
        )
        spss_csv = export_spss_ready_csv(included_records, out_dir / "spss_ready_dataset.csv")
        report_md = write_markdown_report(
            out_path=out_dir / "STUDY_REPORT.md",
            eligibility=eligibility,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            figure_paths=figure_paths,
            steps=self.steps,
            is_demo=is_demo,
        )
        dashboard_html = write_interactive_dashboard_html(
            out_path=out_dir / "study_dashboard.html",
            eligibility=eligibility,
            records=included_records,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            figure_paths=figure_paths,
            steps=self.steps,
            is_demo=is_demo,
        )
        trace_json = write_execution_trace_json(
            out_path=out_dir / "agent_execution_trace.json",
            eligibility=eligibility,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            steps=self.steps,
            is_demo=is_demo,
        )
        self._log_step(
            stage="Report & Dashboard Synthesis",
            thought="Compile final thesis Markdown report, interactive HTML dashboard, SPSS-ready numeric CSV, and JSON audit trace.",
            action="write_markdown_report + write_interactive_dashboard_html + export_spss_ready_csv + write_execution_trace_json",
            observation=f"All deliverables written to '{out_dir}'.",
            duration_ms=(time.perf_counter() - t0) * 1000.0,
            metrics={"output_dir": str(out_dir)},
        )
        # Re-write trace & markdown with the final step included
        write_execution_trace_json(
            out_path=trace_json,
            eligibility=eligibility,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            steps=self.steps,
            is_demo=is_demo,
        )
        write_markdown_report(
            out_path=report_md,
            eligibility=eligibility,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            figure_paths=figure_paths,
            steps=self.steps,
            is_demo=is_demo,
        )
        write_interactive_dashboard_html(
            out_path=dashboard_html,
            eligibility=eligibility,
            records=included_records,
            reliability=reliability,
            stats=stats,
            qa_checks=qa_checks,
            synthesis=synthesis,
            figure_paths=figure_paths,
            steps=self.steps,
            is_demo=is_demo,
        )

        return {
            "is_demo": is_demo,
            "output_dir": str(out_dir),
            "deliverables": {
                "markdown_report": str(report_md),
                "interactive_dashboard": str(dashboard_html),
                "spss_ready_csv": str(spss_csv),
                "execution_trace_json": str(trace_json),
                "figures": figure_paths,
            },
            "eligibility": eligibility,
            "reliability": reliability,
            "statistics": stats,
            "qa_checks": qa_checks,
            "synthesis": synthesis,
            "steps": self.steps,
        }
