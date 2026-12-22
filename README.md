# Autonomous AI Research Agent — Foramen Tympanicum (Foramen Huschke) CBCT Study

An end-to-end **Autonomous AI Research Agent** designed to execute, verify, and report the entire CBCT radiographic study:

> **Prevalence and Characteristics of Foramen Tympanicum (Foramen Huschke) in the South Indian Population Using Cone Beam Computed Tomography**  
> *Department of Oral Medicine & Radiology, Rajarajeswari Dental College and Hospital, #14 Ramohalli Cross, Mysore Road, Bengaluru, Karnataka, India*

---

## Architecture: 7-Stage Autonomous ReAct Pipeline

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   ForamenTympanicumAutonomousAgent                         │
├────────────────────────────────────────────────────────────────────────────┤
│ 1. Data Ingestion          -> Load Scanora 3D CRF CSV or simulated demo    │
│ 2. Eligibility Screening   -> Section 7.1 Inclusion/Exclusion CONSORT log  │
│ 3. Examiner Reliability    -> Cohen's Kappa (Intra T1/T2 & Inter) + ICC    │
│ 4. Biostatistical Engine   -> SPSS v25 exact equivalent (p < 0.05)         │
│                               • Descriptive (n, %, Mean ± SD, Median/IQR)  │
│                               • Chi-Square & Fisher's Exact Test           │
│                               • Independent Student's t-test + Welch + MWU │
│                               • Pearson r, Spearman rho, Point-Biserial    │
│                               • 6-Study International Literature Benchmark │
│ 5. Scientific Visualizer   -> 4 Publication-grade vector SVG figures       │
│ 6. QA & Self-Critique Gate -> 8 Automated methodological compliance checks │
│ 7. Deliverable Synthesizer -> Thesis Markdown Report, Interactive HTML     │
│                               Dashboard, SPSS CSV, & JSON Execution Trace  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Zero external runtime dependencies** for core execution (pure Python 3.10+ standard library; `Pillow` optional for 2D CBCT slice image morphometry).
- **Optional Live LLM Hook:** Automatically enriches the report with a structured abstract via Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) when configured, while running 100% offline with a deterministic clinical-statistical reasoning engine by default.

---

## Quickstart

### 1. Run the Autonomous Agent End-to-End (Simulated Demo Cohort)
```bash
python3 run_agent.py --demo --save-demo-csv data/sample_simulated_cohort.csv --output outputs
```
This runs all 7 stages on a clearly labeled protocol-calibrated 100-patient (200 temporal bones) demo dataset (plus 4 ineligible scans to exercise CONSORT screening) and writes:
- [`outputs/STUDY_REPORT.md`](./outputs/STUDY_REPORT.md) — Populated thesis/manuscript report with Tables 1–4, figures, discussion, QA audit, and execution trace
- [`outputs/study_dashboard.html`](./outputs/study_dashboard.html) — Self-contained interactive HTML scientific dashboard
- [`outputs/spss_ready_dataset.csv`](./outputs/spss_ready_dataset.csv) — Numeric-coded dataset ready for direct SPSS v25 import
- [`outputs/agent_execution_trace.json`](./outputs/agent_execution_trace.json) — Machine-readable audit trail
- `outputs/figures/*.svg` — 4 vector SVG scientific charts

### 2. Collect & Analyze Your Real Scanora 3D CBCT Data
Generate a blank 100-patient (200 temporal bones) Case Record Form template:
```bash
python3 run_agent.py --generate-template data/my_clinical_crf.csv
```
Populate your ONDEMAND 3D / Scanora measurements (Examiner 1 & 2 $T_1$/$T_2$ readings, axial mediolateral mm, sagittal superoinferior mm), then run the autonomous agent:
```bash
python3 run_agent.py --input data/my_clinical_crf.csv --output outputs_clinical
```

### 3. Automated 2D CBCT Slice Dehiscence Morphometry
Measure bony discontinuities (`> 0.01 mm`) and ovoid morphology directly on an exported axial or sagittal CBCT slice image (`PNG`/`TIFF`/`JPG`):
```bash
python3 run_agent.py --analyze-slice path/to/cbct_axial_slice.png --voxel-mm 0.2 --plane axial --annotate-out annotated.png
```

### 4. Run the Automated Test Suite
```bash
python3 -m unittest discover -s tests -v
```

---

## Repository Structure

| Path | Description |
| :--- | :--- |
| [`FORAMEN_TYMPANICUM_STUDY.md`](./FORAMEN_TYMPANICUM_STUDY.md) | Complete study synopsis (Sections 6.1–7.4), literature matrix, SOP, CRF template, and statistical plan |
| [`run_agent.py`](./run_agent.py) | Zero-install CLI entry point for the autonomous research agent |
| [`src/ft_agent/agent.py`](./src/ft_agent/agent.py) | 7-stage ReAct-style autonomous research orchestrator |
| [`src/ft_agent/eligibility.py`](./src/ft_agent/eligibility.py) | Section 7.1 Inclusion/Exclusion screening and CONSORT audit |
| [`src/ft_agent/cbct_analyzer.py`](./src/ft_agent/cbct_analyzer.py) | CRF CSV loader, template generator, and 2D CBCT slice dehiscence detector |
| [`src/ft_agent/reliability.py`](./src/ft_agent/reliability.py) | Cohen's Kappa ($\kappa$) with 95% CI, Landis-Koch rating, and ICC(2,1) |
| [`src/ft_agent/statistics_engine.py`](./src/ft_agent/statistics_engine.py) | Pure-Python exact SPSS v25 statistical test suite |
| [`src/ft_agent/visualizer.py`](./src/ft_agent/visualizer.py) | Publication-grade vector SVG figure generator |
| [`src/ft_agent/qa_verifier.py`](./src/ft_agent/qa_verifier.py) | 8-point autonomous QA and methodological self-critique gate |
| [`src/ft_agent/llm_synthesizer.py`](./src/ft_agent/llm_synthesizer.py) | Offline clinical reasoning + optional Gemini/OpenAI abstract synthesizer |
| [`src/ft_agent/report_generator.py`](./src/ft_agent/report_generator.py) | Thesis Markdown report, SPSS CSV, JSON trace, and Interactive HTML dashboard |
| [`data/blank_crf_template.csv`](./data/blank_crf_template.csv) | Ready-to-use blank 200-temporal-bone recording sheet |
| [`data/sample_simulated_cohort.csv`](./data/sample_simulated_cohort.csv) | Clearly labeled simulated benchmark dataset for end-to-end verification |
| [`outputs/STUDY_REPORT.md`](./outputs/STUDY_REPORT.md) | Example generated autonomous study report (simulated demo run) |
| [`tests/`](./tests/) | 10 unit and integration tests covering statistics, reliability, CBCT imaging, and end-to-end execution |
