# Autonomous AI Research Agent & Multiplanar CBCT Workbench — Foramen Tympanicum (Foramen Huschke)

[![Live Web Workbench](https://img.shields.io/badge/Live%20AI%20Workbench-Open%20App-1d4ed8?style=for-the-badge)](https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app)
[![Case Study Blog](https://img.shields.io/badge/Read%20Case%20Study-Live%20Blog-7c3aed?style=for-the-badge)](https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app/blog)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B%20Zero--Dep-0f766e?style=for-the-badge)](#12-quick-start--cli-usage)
[![Node.js 22 LTS](https://img.shields.io/badge/Node.js-22%20LTS%20Zero--Dep-334155?style=for-the-badge)](#11-api-reference)

An end-to-end **Autonomous AI Research Agent** and **Live Raw CBCT Multiplanar Scan Analyzer** engineered to execute, verify, and report the complete radiographic study:

> **Prevalence and Characteristics of Foramen Tympanicum (Foramen Huschke) in the South Indian Population Using Cone Beam Computed Tomography**  
> *Department of Oral Medicine and Radiology, Rajarajeswari Dental College and Hospital, #14 Ramohalli Cross, Mysore Road, Bengaluru, Karnataka, India*

- **Live Hosted AI Workbench:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app
- **Full Use-Case Blog (Live Web Article):** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app/blog *(Markdown copy: [`docs/BLOG_FORAMEN_TYMPANICUM_AI.md`](./docs/BLOG_FORAMEN_TYMPANICUM_AI.md))*
- **Complete Study Synopsis & SOP:** [`FORAMEN_TYMPANICUM_STUDY.md`](./FORAMEN_TYMPANICUM_STUDY.md)
- **Generated Sample Thesis Report:** [`outputs/STUDY_REPORT.md`](./outputs/STUDY_REPORT.md)

---

## Table of Contents

1. [High-Level System Architecture](#1-high-level-system-architecture)
2. [End-to-End Clinical & Research Workflow](#2-end-to-end-clinical--research-workflow)
3. [7-Stage Cohort CSV Autonomous Agent Flow](#3-7-stage-cohort-csv-autonomous-agent-flow)
4. [6-Stage Raw CBCT Multiplanar Scan Analysis & Risk Flow](#4-6-stage-raw-cbct-multiplanar-scan-analysis--risk-flow)
5. [Client–Server Interaction Sequence Diagram](#5-clientserver-interaction-sequence-diagram)
6. [Data Model & Entity-Relationship Diagram](#6-data-model--entity-relationship-diagram)
7. [Statistical Analysis Methodology (SPSS v25 Exact Equivalent)](#7-statistical-analysis-methodology-spss-v25-exact-equivalent)
8. [Statistical Test Selection & QA Decision Flow](#8-statistical-test-selection--qa-decision-flow)
9. [Diagnostic Accuracy, Confusion Matrices & Morphometric Validation](#9-diagnostic-accuracy-confusion-matrices--morphometric-validation)
10. [6-Study International Literature Benchmark](#10-6-study-international-literature-benchmark)
11. [API Reference](#11-api-reference)
12. [Quick Start & CLI Usage](#12-quick-start--cli-usage)
13. [Repository Structure](#13-repository-structure)

---

## 1. High-Level System Architecture

The platform delivers **dual-runtime mathematical parity** across a **zero-dependency Node.js Cloud Run Web Workbench** (for interactive browser workflows, raw DICOM decoding, and instant sharing) and a **zero-dependency Python 3 CLI Autonomous Research Agent** (for reproducible offline execution, unit testing, and batch processing).

```mermaid
flowchart TB
    subgraph Client["Presentation Layer (Browser UI)"]
        direction LR
        Tab1["Tab 1: Cohort CSV Study Agent\n(public/index.html + public/app.js)"]
        Tab2["Tab 2: Raw CBCT Scan AI Analyzer\n(Axial / Sagittal / Coronal Upload)"]
        Dicom["Native Client DICOM & Image Decoder\n(public/cbct_dicom.js)\nUncompressed .dcm + PNG/JPG/BMP/WebP\nAuto PixelSpacing + Canvas Calipers"]
        Tab2 --> Dicom
    end

    subgraph Server["Web Service Layer (Node.js 22 HTTP Server — server.js)"]
        Router["REST API & Static Router\n/api/analyze | /api/analyze-sample\n/api/analyze-cbct-scan | /api/sample-cbct/*\n/api/templates/* | /healthz"]
    end

    subgraph JSEngine["Node.js Autonomous Engines (lib/)"]
        CohortJS["lib/ft_engine.js\n7-Stage ReAct Cohort Agent\nExact Beta/Gamma/Fisher/Kappa/ICC\n4 Vector SVG Scientific Charts"]
        CbctJS["lib/cbct_image_engine.js\n6-Stage Multiplanar CBCT Analyzer\nAuto-Otsu + 4-Connected Components\n3.0 mm Arthroscopy Risk Stratifier"]
    end

    subgraph PyEngine["Python Autonomous CLI Agent (src/ft_agent/)"]
        PyOrch["agent.py (Orchestrator) + cli.py"]
        PyMod1["eligibility.py & cbct_analyzer.py\n(PIL 2D Slice Morphometry + CRF I/O)"]
        PyMod2["reliability.py & statistics_engine.py\n(Cohen's Kappa, ICC, SPSS v25 Stats)"]
        PyMod3["visualizer.py, qa_verifier.py,\nllm_synthesizer.py & report_generator.py"]
        PyOrch --> PyMod1
        PyOrch --> PyMod2
        PyOrch --> PyMod3
    end

    subgraph DataOutputs["Study Data & Export Deliverables"]
        direction LR
        CRF["data/blank_crf_template.csv\ndata/sample_simulated_cohort.csv"]
        Rep["STUDY_REPORT.md\nAI Radiology Report (.md / PDF)"]
        SPSS["spss_ready_dataset.csv\nSingle-Patient CRF Row (.csv)"]
        Viz["4 Vector SVG Charts\nInteractive HTML Dashboard\nJSON Execution Audit Trace"]
    end

    Tab1 -->|POST CSV / Sample| Router
    Dicom -->|POST Grayscale Planes + Meta| Router
    Router --> CohortJS
    Router --> CbctJS
    CohortJS --> Rep
    CohortJS --> SPSS
    CohortJS --> Viz
    CbctJS --> Rep
    CbctJS --> SPSS
    CRF --> Router
    CRF --> PyOrch
    PyMod3 --> Rep
    PyMod3 --> SPSS
    PyMod3 --> Viz
```

### Architectural Principles
- **Zero Heavy Runtime Dependencies:** Both the Python (`src/ft_agent/`) and JavaScript (`lib/`) statistical engines implement exact probability distributions (Lanczos Log-Gamma, Lentz Regularized Incomplete Beta & Gamma functions, Hypergeometric Fisher's Exact test) from first principles—eliminating container bloat and environment drift.
- **Native Medical Imaging Support:** `public/cbct_dicom.js` parses raw uncompressed DICOM Part 10 (`.dcm`) files directly in-browser (`Explicit VR` and `Implicit VR Little Endian`), automatically extracting `PixelSpacing (0028,0030)`, `WindowCenter/Width`, `RescaleSlope/Intercept`, `PatientAge`, and `PatientSex`.
- **Optional LLM Synthesis:** `src/ft_agent/llm_synthesizer.py` operates 100% offline with a deterministic clinical-statistical reasoning engine by default, and optionally enriches reports with a structured abstract via Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) when configured.

---

## 2. End-to-End Clinical & Research Workflow

This workflow maps directly onto **Sections 6.1–7.4** of the Rajarajeswari Dental College and Hospital CBCT protocol (Scanora 3D, Soredex, Finland; 4–10 mA; 60–90 kVp; FOV `7.5 × 14.5 cm` and `13 × 14.5 cm`; Institutional Ethics Clearance obtained).

```mermaid
flowchart TD
    Start(["CBCT Archive Retrieval\nDept. of Oral Medicine & Radiology\nScanora 3D / ONDEMAND 3D"]) --> Screen

    subgraph Screen["Section 7.1 Eligibility Screening (CONSORT Gate)"]
        C1{"Age 7–75 Years?"}
        C2{"Good Quality & Clear EAC/TMJ?\nNo Distortion or Artifacts?"}
        C3{"Maxilla / Full Skull\nFOV 7.5x14.5 or 13x14.5 cm?"}
        C1 -->|No| Excl["Exclude Scan\nLog CONSORT Reason"]
        C1 -->|Yes| C2
        C2 -->|No| Excl
        C2 -->|Yes| C3
        C3 -->|No| Excl
        C3 -->|Yes| Incl["Include in Study Cohort\n(Target: 100 Patients = 200 Temporal Bones\n50 Males / 50 Females)"]
    end

    Incl --> Mode{"Choose AI Execution Mode"}

    Mode -->|"Single-Patient Raw Scan\n(Tab 2 / --analyze-slice)"| RawFlow["Upload Axial + Sagittal + Coronal\n(.dcm / .png / .jpg)"]
    RawFlow --> RawAI["6-Stage Multiplanar AI Analyzer\nOtsu Cortical Segmentation\n& 3.0 mm Risk Stratification"]
    RawAI --> RawOut["Annotated Canvas Calipers\nAI Radiology Report (.md / PDF)\nAppendable 25-Col CRF Row (.csv)"]
    RawOut -.->|"Append to Master CRF"| CohortFlow

    Mode -->|"100-Patient Cohort Study\n(Tab 1 / run_agent.py)"| DualExam["Dual-Examiner Blinded Readings\nExaminer 1 & Examiner 2\nRepeated Twice Within 1 Week (T1 & T2)"]
    DualExam --> CohortFlow["Upload 25-Column CRF CSV\n(200 Temporal Bone Rows)"]
    CohortFlow --> Agent7["7-Stage Autonomous Research Agent\nReliability -> SPSS Stats -> SVGs -> 8-Point QA"]
    Agent7 --> FinalDeliv(["Publication Deliverables\nSTUDY_REPORT.md | 4 Vector SVGs\nspss_ready_dataset.csv | HTML Dashboard\nagent_execution_trace.json"])
```

---

## 3. 7-Stage Cohort CSV Autonomous Agent Flow

Each stage executes with structured **ReAct-style reasoning logs** (`Thought -> Action -> Observation -> Duration ms`), recorded in both the UI and `agent_execution_trace.json`.

```mermaid
flowchart LR
    S1["Stage 1\nData Ingestion\nParse 25-Col CRF CSV\n(or Calibrated Demo)"]
    S2["Stage 2\nEligibility Audit\nSec 7.1 Inclusion /\nExclusion CONSORT"]
    S3["Stage 3\nExaminer Reliability\nCohen's Kappa (T1/T2)\n& Morphometry ICC(2,1)"]
    S4["Stage 4\nSPSS v25 Stats\nDescriptive, Chi2/Fisher,\nt-test, Pearson, Benchmarks"]
    S5["Stage 5\nSVG Visualizer\n4 Vector Figures\n(Prevalence, Dims,\nAge r, Literature)"]
    S6["Stage 6\nQA Self-Critique\n8 Automated Protocol &\nAssumption Checks"]
    S7["Stage 7\nSynthesis & Export\nThesis Report (.md),\nSPSS CSV, Dashboard"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
```

---

## 4. 6-Stage Raw CBCT Multiplanar Scan Analysis & Risk Flow

Implemented in [`lib/cbct_image_engine.js`](./lib/cbct_image_engine.js) and [`public/cbct_dicom.js`](./public/cbct_dicom.js), strictly enforcing multiplanar confirmation (**Axial primary detection → Sagittal & Coronal confirmation**) and the **> 0.01 mm** diagnostic criterion (Sohilipour et al. [6]).

```mermaid
flowchart TD
    In(["Patient Metadata + Raw CBCT Slices\nAxial (Required), Sagittal (Recommended), Coronal (Optional)"]) --> Decode["Client Decode (cbct_dicom.js)\nDICOM Tag Parser (.dcm) or Canvas Luminance\nExtract PixelSpacing (mm/px) & Grayscale Matrix"]
    Decode --> Elig["Stage 1: Section 7.1 Patient Eligibility Check\nAge 7–75 | FOV | Artifacts / Distortion Flags"]

    Elig --> Seg["Stage 2: Axial Cortical Segmentation\nAuto-Otsu (or Manual) Bone Threshold\nLocate Radiopaque Tympanic Plate Band"]
    Seg --> CC["4-Connected Component Clustering\nIsolate Radiolucent Breaks Flanked by Bone\nFilter Speckle Noise & Cavity Overfills"]
    CC --> AxDec{"Axial Defect\nDiameter > 0.01 mm?"}

    AxDec -->|No| Intact["Consensus: ABSENT\nIntact Tympanic Plate\nRisk: LOW"]
    AxDec -->|Yes| Multi{"Sagittal / Coronal\nSlices Provided?"}

    Multi -->|No| AxOnly["Consensus: PRESENT (Axial Only)\nFlag Recommendation for\nSagittal & Coronal Confirmation"]
    Multi -->|Yes| Conf["Stage 3: Run Sagittal & Coronal\nCortical Segmentation & Height (mm)"]
    Conf --> ConfDec{"Confirmed on >= 2\nOrthogonal Planes?"}

    ConfDec -->|No| Indet["Consensus: INDETERMINATE\nPossible Tympanic Plate Thinning\n(Sohilipour et al. [6])"]
    ConfDec -->|Yes| Pos["Stage 4: PRESENT (Multiplanar Confirmed)\nMediolateral (Axial mm) x Superoinferior (Sagittal mm)\nClassify Morphology: Ovoid / Round / Irregular (Deniz [3])"]

    AxOnly --> Risk
    Pos --> Risk

    subgraph Risk["Stage 5: Clinical & TMJ Arthroscopy Risk Stratification"]
        R1{"Max Diameter\n>= 3.0 mm?"}
        R1 -->|Yes| High["HIGH ARTHROSCOPY RISK\nEndoscopes < 3 mm can penetrate EAC / middle ear\nRisk: TM perforation, incus dislocation, CN VII injury [1]"]
        R1 -->|No| R2{"Max Diameter\n2.0 – 2.99 mm?"}
        R2 -->|Yes| Mod["MODERATE RISK\nApproaches small-bore arthroscopes;\nTMJ soft-tissue herniation risk [1, 2]"]
        R2 -->|No| Pat["PATENT SMALL DEHISCENCE (< 2.0 mm)\nConduit for infratemporal–EAC infection spread\nor salivary otorrhea during mastication [2, 3]"]
    end

    Intact --> Out
    Indet --> Out
    High --> Out
    Mod --> Out
    Pat --> Out

    Out(["Stage 6: Outputs\nAnnotated Caliper Canvases | AI Radiology Report (.md / PDF)\nLiterature Delta Table | 25-Col Appendable CRF CSV Row"])
```

---

## 5. Client–Server Interaction Sequence Diagram

```mermaid
sequenceDiagram
    actor User as Clinician / Researcher
    participant UI as Browser Workbench (app.js, cbct_dicom.js)
    participant API as Node.js Server (server.js)
    participant Engine as AI Analytics Engine (ft_engine, cbct_image_engine)

    rect rgb(239, 246, 255)
        Note over User,Engine: Workflow A — 100-Patient Cohort CSV Study
        User->>UI: Upload Case Record Form (.csv) or Click Demo Cohort
        UI->>API: POST /api/analyze (or /api/analyze-sample)
        API->>Engine: runAutonomousAgentOnCsv(csvText)
        Engine->>Engine: Stages 1–7 (CONSORT -> Kappa -> SPSS Stats -> 4 SVGs -> 8 QA)
        Engine-->>API: JSON (KPIs, 4 Tables, 4 SVGs, QA, Trace, Report .md, SPSS .csv)
        API-->>UI: HTTP 200 JSON Payload
        UI-->>User: Render Interactive Dashboard, Explorer & One-Click Downloads
    end

    rect rgb(240, 253, 244)
        Note over User,Engine: Workflow B — Raw Patient CBCT Multiplanar Analysis
        User->>UI: Drop Axial / Sagittal / Coronal (.dcm / .png / .jpg)
        UI->>UI: Decode DICOM tags (PixelSpacing, Age, Sex) & grayscale pixels
        UI-->>User: Render Live Preview Canvases
        User->>UI: Click "Run AI CBCT Scan Analysis"
        UI->>API: POST /api/analyze-cbct-scan (patient meta + plane pixel matrices)
        API->>Engine: analyzePatientCbctScan(payload)
        Engine->>Engine: Stages 1–6 (Eligibility -> Otsu + CC -> Consensus -> 3.0 mm Risk)
        Engine-->>API: JSON (Bounding Boxes, mm Dimensions, Verdict, Report .md, CRF Row)
        API-->>UI: HTTP 200 JSON Payload
        UI->>UI: Draw Cyan Cortex + Red Defect + Yellow Caliper Overlays
        UI-->>User: Display AI Radiology Report, Print PDF & Export CRF CSV Row
    end
```

---

## 6. Data Model & Entity-Relationship Diagram

```mermaid
erDiagram
    PATIENT ||--|{ TEMPORAL_BONE_RECORD : "has 2 sides (Right & Left)"
    PATIENT ||--o{ MULTIPLANAR_CBCT_SCAN : "evaluated via"
    TEMPORAL_BONE_RECORD ||--|| EXAMINER_READINGS : "assessed twice (T1 & T2)"
    PATIENT ||--|| PATIENT_SUMMARY : "aggregates into"
    STUDY_RUN ||--|{ PATIENT_SUMMARY : "analyzes N=100"
    STUDY_RUN ||--|{ QA_CHECK : "verified by 8 checks"
    STUDY_RUN ||--|{ AGENT_STEP_LOG : "audited by 7 ReAct steps"

    PATIENT {
        string patient_id PK "FT-001 .. FT-100"
        int age "Inclusion: 7–75 years"
        string age_group "Young (7-25) | Middle (26-50) | Older (51-75)"
        string sex "Male | Female (50/50 target)"
    }

    TEMPORAL_BONE_RECORD {
        string side PK "Right | Left"
        string fov_cm "7.5x14.5 | 13x14.5"
        string scan_region "Maxilla | Full Skull"
        string image_quality "Good | Poor"
        bool eac_clearly_visible
        bool has_distortion
        bool has_artifacts
        int consensus_present "0=Absent, 1=Present (>0.01 mm)"
        string morphology "Ovoid | Round | Irregular | None"
        float axial_mediolateral_mm "Widest axial point"
        float sagittal_superoinferior_mm "Max sagittal length"
    }

    EXAMINER_READINGS {
        int obs1_t1_present "Examiner 1 Session 1"
        int obs1_t2_present "Examiner 1 Session 2 (<= 1 wk)"
        int obs2_t1_present "Examiner 2 Session 1"
        int obs2_t2_present "Examiner 2 Session 2 (<= 1 wk)"
        float obs1_axial_mm
        float obs2_axial_mm
        float obs1_sagittal_mm
        float obs2_sagittal_mm
        bool sagittal_confirmed
        bool coronal_confirmed
    }

    MULTIPLANAR_CBCT_SCAN {
        string plane "axial | sagittal | coronal"
        float voxel_spacing_mm "Auto DICOM or manual mm/px"
        int threshold_used "Auto-Otsu or manual"
        float width_mm
        float height_mm
        float area_mm2
        string risk_level "HIGH | MODERATE | LOW_PATENT | LOW"
    }

    PATIENT_SUMMARY {
        int has_ft "1 if Right or Left present"
        string laterality "None | Unilateral Right | Unilateral Left | Bilateral"
        bool arthroscopy_risk_flag "True if max dim >= 3.0 mm"
    }
```

---

## 7. Statistical Analysis Methodology (SPSS v25 Exact Equivalent)

All inferential analyses match **SPSS Windows Version 25** with a two-tailed significance threshold of $\alpha = 0.05$ ($p < 0.05$). Every probability distribution is computed analytically without external libraries.

### 7.1 Complete Hypothesis-to-Test Mapping

| Study Objective / Research Question | Variable Types | Primary Test | Sensitivity / Safeguard Test |
| :--- | :--- | :--- | :--- |
| **Descriptive Summaries** | Categorical & Continuous | Frequencies $n$, percentages $\%$; Mean $\pm$ SD | Median, IQR, Min, Max |
| **Intra-Observer Reliability** (Examiner 1 & 2: $T_1$ vs $T_2$) | Binary $\times$ Binary | **Cohen's Kappa ($\kappa$)** + 95% CI + Approx. Sig. ($z$-test) | Observed & expected agreement ($\%$) |
| **Inter-Observer Reliability** (Examiner 1 vs 2 at $T_1$ & $T_2$) | Binary $\times$ Binary | **Cohen's Kappa ($\kappa$)** + 95% CI | **ICC(2,1)** & Mean Absolute Error (mm) for continuous dimensions |
| **FT Presence vs. Sex (Male vs. Female)** | $2 \times 2$ Categorical | **Pearson Chi-Square ($\chi^2$)** | Auto-switches to **Two-Sided Fisher's Exact Test** when $>20\%$ of expected cells $< 5$; also reports Independent $t$-test check per protocol |
| **FT Presence vs. Age Group** (`Young`, `Middle-Aged`, `Older`) | $3 \times 2$ Categorical | **Pearson Chi-Square ($\chi^2$)** ($df = 2$) | Expected-cell-count assumption audit |
| **FT Presence vs. Side (Right vs. Left)** | $2 \times 2$ Categorical (Bones) | **Pearson Chi-Square ($\chi^2$)** | Two-sided Fisher's Exact Test |
| **FT Dimensions (mm) by Sex or Side** | Continuous $\times$ Binary | **Independent Student's $t$-test** (equal variance) | **Welch's $t$-test** (unequal variance) + **Mann–Whitney $U$ test** (tie-corrected) |
| **Age vs. Axial & Sagittal Dimensions (mm)** | Continuous $\times$ Continuous | **Pearson Correlation ($r$)** | **Spearman Rank Correlation ($\rho$)** |
| **Sex vs. Axial & Sagittal Dimensions (mm)** | Binary (0/1) $\times$ Continuous | **Point-Biserial Correlation ($r_{pb}$)** | Mathematically aligned with Independent Student's $t$-test |
| **Axial Width vs. Sagittal Height (mm)** | Continuous $\times$ Continuous | **Pearson Correlation ($r$)** | **Spearman Rank Correlation ($\rho$)** |

### 7.2 Exact Mathematical Formulations Implemented

1. **Cohen's Kappa ($\kappa$) & Asymptotic Significance:**
   $$\kappa = \frac{p_o - p_e}{1 - p_e}, \quad \text{SE}(\kappa) = \sqrt{\frac{p_o(1 - p_o)}{N(1 - p_e)^2}}, \quad 95\%\text{ CI} = \kappa \pm 1.96\,\text{SE}(\kappa)$$
   Interpreted via **Landis & Koch (1977)** benchmarks: `< 0.00` Poor, `0.00–0.20` Slight, `0.21–0.40` Fair, `0.41–0.60` Moderate, `0.61–0.80` Substantial, `0.81–1.00` Almost Perfect.

2. **Intraclass Correlation Coefficient — $\text{ICC}(2,1)$ (Two-Way Random, Absolute Agreement, Single Rater):**
   $$\text{ICC}(2,1) = \frac{MS_R - MS_E}{MS_R + (k-1)MS_E + \frac{k}{n}(MS_C - MS_E)}$$

3. **Pearson Chi-Square ($\chi^2$) & Two-Sided Fisher's Exact Test:**
   $$\chi^2 = \sum_{i=1}^{R}\sum_{j=1}^{C} \frac{(O_{ij} - E_{ij})^2}{E_{ij}}, \quad p = Q\!\left(\frac{df}{2},\, \frac{\chi^2}{2}\right)$$
   where $Q(a, x)$ is the regularized upper incomplete gamma function (series expansion for $x < a + 1$, Lentz continued fraction for $x \ge a + 1$). For $2 \times 2$ tables with $> 20\%$ expected cell counts $< 5$, exact hypergeometric probabilities are summed across all tables with $P_{\text{cand}} \le P_{\text{obs}}$.

4. **Independent Student's $t$-Test, Welch's $t$-Test & Pearson $r$ Exact $p$-Values:**
   $$t = \frac{\bar{x}_1 - \bar{x}_2}{s_p\sqrt{\frac{1}{n_1} + \frac{1}{n_2}}}, \quad t_r = r\sqrt{\frac{n - 2}{1 - r^2}}, \quad p = I_{\frac{df}{df + t^2}}\!\left(\frac{df}{2},\, \frac{1}{2}\right)$$
   where $I_x(a, b)$ is the regularized incomplete beta function evaluated via Lentz's continued fraction (precision $\approx 10^{-12}$).

5. **Mann–Whitney $U$ Test (Tie-Corrected Non-Parametric Sensitivity Check):**
   $$z = \frac{|U_1 - \frac{n_1 n_2}{2}| - 0.5}{\sqrt{\frac{n_1 n_2}{12}\left[(N+1) - \frac{\sum (t_k^3 - t_k)}{N(N-1)}\right]}}, \quad p = \operatorname{erfc}\!\left(\frac{|z|}{\sqrt{2}}\right)$$

### 7.3 SPSS v25 Export Codebook (`spss_ready_dataset.csv`)

| Column Name | SPSS Type | Numeric Coding |
| :--- | :--- | :--- |
| `Patient_ID` | String | `FT-001` through `FT-100` |
| `Age_Years` | Scale | Integer (`7`–`75`) |
| `Age_Group_Code` | Ordinal | `1` = Young (7–25), `2` = Middle-Aged (26–50), `3` = Older Adults (51–75) |
| `Sex_Code_0M_1F` | Nominal | `0` = Male, `1` = Female |
| `Side_Code_1R_2L` | Nominal | `1` = Right Temporal Bone, `2` = Left Temporal Bone |
| `FOV_Code` | Nominal | `1` = `7.5 × 14.5 cm`, `2` = `13 × 14.5 cm` |
| `Obs1_T1`, `Obs1_T2`, `Obs2_T1`, `Obs2_T2` | Nominal | `0` = Absent, `1` = Present (`> 0.01 mm`) |
| `FT_Present_0No_1Yes` | Nominal | `0` = Absent, `1` = Multiplanar Consensus Present |
| `Morphology_Code` | Nominal | `0` = None, `1` = Ovoid, `2` = Round, `3` = Irregular |
| `Axial_Mediolateral_mm` | Scale | Mean axial width in mm (blank if absent) |
| `Sagittal_Superoinferior_mm` | Scale | Mean sagittal height in mm (blank if absent) |

---

## 8. Statistical Test Selection & QA Decision Flow

```mermaid
flowchart TD
    Data(["Eligible Included Cohort\n(200 Temporal Bones / 100 Patients)"]) --> Split

    subgraph Split["Automated Statistical Routing"]
        direction LR
        Cat["Categorical Variables\n(Sex, Age Group, Side vs FT)"] --> CellChk{"2x2 Table AND\n>20% Expected Cells < 5?"}
        CellChk -->|Yes| Fisher["Report Fisher's Exact p\n(Primary) + Chi2 Reference"]
        CellChk -->|No| Chi2["Report Pearson Chi-Square\n(chi2, df, p)"]

        Cont["Continuous Dimensions (mm)\n(Axial & Sagittal by Sex/Side)"] --> TTest["Independent Student's t-test\n+ Welch's t-test\n+ Mann-Whitney U Sensitivity"]

        Corr["Age / Sex vs Dimensions (mm)"] --> RTest["Pearson r (or Point-Biserial)\n+ Spearman rho Sensitivity"]

        Rel["Dual-Examiner T1 & T2"] --> Kap["Cohen's Kappa (95% CI, z-test)\n+ Continuous ICC(2,1) & MAE"]
    end

    Fisher --> QA
    Chi2 --> QA
    TTest --> QA
    RTest --> QA
    Kap --> QA

    subgraph QA["8-Point Autonomous QA Verification Gate"]
        Q1["1. Sample Size = 100 Patients / 200 Bones"]
        Q2["2. Gender Balance = 50 Males / 50 Females"]
        Q3["3. 100% Positive FT Multiplanar Confirmed"]
        Q4["4. 100% Positive FT Dimensions > 0.01 mm"]
        Q5["5. All Cohen's Kappa >= 0.61 (Substantial+)"]
        Q6["6. Chi-Square / Fisher Assumption Verified"]
        Q7["7. Prevalence Within Published Range (3.4%–22.7%)"]
        Q8["8. CONSORT Eligibility Screening Audited"]
    end

    QA --> Pass{"All 8 Checks\nPassed?"}
    Pass -->|Yes| Ready["Status: PASS — Publication-Ready Report & Dashboard"]
    Pass -->|No| Warn["Status: WARN/FAIL — Surface Specific Recalibration / Data Flags"]
```

---

## 9. Diagnostic Accuracy, Confusion Matrices & Morphometric Validation

All classification and morphometric metrics below are reproducibly computed by [`scripts/run_validation_benchmark.js`](./scripts/run_validation_benchmark.js) and archived in [`outputs/validation_metrics.json`](./outputs/validation_metrics.json).

> **Validation Scope:** Controlled benchmark using 100 multiplanar synthetic CBCT scans (50 positive defects spanning `0.8–4.0 mm` and 50 intact temporal plates under randomized CBCT quantum noise and intensity shifts) plus the 200-temporal-bone dual-examiner cohort dataset. Re-run `node scripts/run_validation_benchmark.js` anytime to reproduce or adapt to clinical Scanora 3D ground truth.

### 9.1 Raw CBCT Multiplanar AI Detector Confusion Matrices ($N = 100$ Scans)

#### A. Foramen Tympanicum Dehiscence Detection (`> 0.01 mm`, Multiplanar Confirmed)

| | Actual Positive ($n = 50$) | Actual Intact ($n = 50$) |
| :--- | :---: | :---: |
| **Predicted Present** | **50** (TP) | **2** (FP) |
| **Predicted Absent** | **0** (FN) | **48** (TN) |

#### B. Pre-Operative TMJ Arthroscopy High-Risk Triage ($\ge 3.0\text{ mm}$ Threshold [1])

| | True High Risk ($n = 31$) | True Low / Moderate ($n = 69$) |
| :--- | :---: | :---: |
| **Predicted High Risk** | **31** (TP) | **4** (FP) |
| **Predicted Non-High** | **0** (FN) | **65** (TN) |

### 9.2 Classification & Linear Morphometry Accuracy Summary

| Evaluation Metric | Multiplanar FT Detection ($N = 100$) | $\ge 3.0\text{ mm}$ Arthroscopy Risk Triage ($N = 100$) |
| :--- | :---: | :---: |
| **Overall Accuracy** | **98.00%** | **96.00%** |
| **Sensitivity (Recall / TPR)** | **100.00%** *(0 False Negatives)* | **100.00%** *(0 Missed High-Risk)* |
| **Specificity (TNR)** | **96.00%** | **94.20%** |
| **Precision (PPV)** | **96.15%** | **88.57%** |
| **Negative Predictive Value (NPV)** | **100.00%** | **100.00%** |
| **Balanced Accuracy** | **98.00%** | **97.10%** |
| **F1-Score** | **0.9804** | **0.9394** |
| **Matthews Correlation Coefficient (MCC)** | **0.9608** | **0.9134** |
| **Axial Mediolateral MAE / RMSE** (`0.20 mm/px`) | `0.116 mm` / `0.152 mm` | *Sub-voxel error (< 1 px)* |
| **Sagittal Superoinferior MAE / RMSE** (`0.20 mm/px`) | `0.100 mm` / `0.141 mm` | *0.5-voxel error* |

### 9.3 Dual-Examiner Cohort Confusion Matrices & Reliability ($N = 200$ Temporal Bones)

| Examiner Comparison | TP | FP | FN | TN | Accuracy | Sensitivity | Specificity | PPV | NPV | F1-Score | MCC |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Examiner 1 ($T_1$) vs Consensus** | 12 | 0 | 0 | 188 | 100.00% | 100.00% | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 |
| **Examiner 1 ($T_2$) vs Consensus** | 12 | 4 | 0 | 184 | 98.00% | 100.00% | 97.87% | 75.00% | 100.00% | 0.8571 | 0.8568 |
| **Examiner 2 ($T_1$) vs Consensus** | 12 | 5 | 0 | 183 | 97.50% | 100.00% | 97.34% | 70.59% | 100.00% | 0.8276 | 0.8289 |
| **Examiner 2 ($T_2$) vs Consensus** | 12 | 1 | 0 | 187 | 99.50% | 100.00% | 99.47% | 92.31% | 100.00% | 0.9600 | 0.9582 |
| **Inter-Observer ($T_1$: Obs 1 vs Obs 2)** | 12 | 0 | 5 | 183 | 97.50% | 70.59% | 100.00% | 100.00% | 97.34% | 0.8276 | 0.8289 |

- **Cohen's Kappa Summary:** Intra-Examiner 1 $\kappa = 0.8466$ (*Almost Perfect*), Intra-Examiner 2 $\kappa = 0.7841$ (*Substantial*), Inter-Examiner $T_1$ $\kappa = 0.8145$ (*Almost Perfect*), Inter-Examiner $T_2$ $\kappa = 0.8143$ (*Almost Perfect*).
- **Continuous Morphometry Agreement:** Axial $\text{ICC}(2,1) = 0.9739$ · Sagittal $\text{ICC}(2,1) = 0.9824$.

---

## 10. 6-Study International Literature Benchmark

The agent automatically benchmarks every cohort run and every individual patient CBCT scan against all 6 reference CBCT studies from Section 6.2 of the synopsis:

| Ref | Study (Year) | Population / Imaging System | Patients / Ears | Prevalence | Laterality & Sex Findings | Mean Axial × Sagittal (mm) |
| :-: | :--- | :--- | :---: | :---: | :--- | :---: |
| **[4]** | Tozoglu et al. (2012) | Turkey (FPD-CBCT) | 207 / 414 | **17.9%** | Unilateral 11.6%, Bilateral 6.3% | **5.00 × 2.00** |
| **[2]** | Akbulut N et al. (2014) | Turkey (Orthodontic sample) | 185 / 370 | **22.7%** | Higher female bilaterality; larger in Class II | Axial & sagittal evaluated |
| **[6]** | Sohilipour et al. (2016) | Iran (Isfahan, ages 6–78) | 159 / 318 | **6.9%** | Symmetrical (5%/side); negative age–size $r$ | Oval-shaped |
| **[3]** | Deniz et al. (2017) | Turkey (GALILEOS CBCT) | 200 / 400 | **11.5%** | Females 8% > Males 3.5%; Left 7.5% > Right 4% | **1.13 × 1.44** |
| **[5]** | Akbulut A et al. (2020) | Turkey (Random sample) | 300 / 600 | **18.7%** (13% bones) | Female predominance; weak negative age–axial $r$ | **2.19 ± 0.66 × 2.37 ± 0.73** |
| **[1]** | Hasani et al. (2022) | Iran (TMD Cases vs Controls) | 374 / 748 | **3.4%** cases vs **0.8%** ctrl | 5 females, 1 male; NS difference | Multiplanar confirmed |

---

## 11. API Reference

The live web server ([`server.js`](./server.js)) exposes these endpoints:

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/` | Serves the two-tab Autonomous AI Research Workbench UI |
| `GET` | `/blog` | Serves the live editorial Case Study Blog ([`public/blog.html`](./public/blog.html)) |
| `GET` | `/healthz` | Health check (`{"status":"ok"}`) |
| `GET` | `/api/templates/blank-crf` | Downloads blank 200-temporal-bone Scanora 3D CRF CSV |
| `GET` | `/api/templates/sample-dataset` | Downloads calibrated 208-row simulated cohort CSV |
| `POST` | `/api/analyze-sample` | Runs the 7-stage Cohort Agent on the built-in 100-patient benchmark |
| `POST` | `/api/analyze` | Runs the 7-stage Cohort Agent on an uploaded CRF CSV payload |
| `GET` | `/api/sample-cbct/positive` | Returns synthetic positive 3-plane CBCT slices (Axial, Sagittal, Coronal) |
| `GET` | `/api/sample-cbct/intact` | Returns synthetic intact (negative) 3-plane CBCT slices |
| `POST` | `/api/analyze-cbct-scan` | Runs the 6-stage Raw CBCT Multiplanar Analyzer and generates AI radiology report + CRF row |

---

## 12. Quick Start & CLI Usage

### Option A: Use the Live Hosted Web App & Case Study Blog
- **AI Workbench:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app
- **Full Case Study Blog:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app/blog

### Option B: Run the Web Workbench & Validation Benchmark Locally (Node.js 20+)
```bash
npm run check                               # Syntax verification across server, engines, and frontend
node scripts/run_validation_benchmark.js    # Recompute exact accuracy & confusion matrix metrics
npm start                                   # Starts at http://localhost:8080
```

### Option C: Run the Python Autonomous Research Agent CLI (Python 3.10+)
```bash
# 1. Run full 7-stage autonomous demo pipeline
python3 run_agent.py --demo --save-demo-csv data/sample_simulated_cohort.csv --output outputs

# 2. Generate a blank 100-patient (200 temporal bones) clinical CRF template
python3 run_agent.py --generate-template data/my_clinical_crf.csv

# 3. Run on your completed clinical Scanora 3D dataset
python3 run_agent.py --input data/my_clinical_crf.csv --output outputs_clinical

# 4. Run 2D CBCT slice bony-dehiscence morphometry via CLI
python3 run_agent.py --analyze-slice path/to/axial_slice.png --voxel-mm 0.2 --plane axial --annotate-out annotated.png

# 5. Execute all 10 unit & end-to-end integration tests
python3 -m unittest discover -s tests -v
```

---

## 13. Repository Structure

| Path | Role |
| :--- | :--- |
| [`FORAMEN_TYMPANICUM_STUDY.md`](./FORAMEN_TYMPANICUM_STUDY.md) | Formal academic study synopsis (Sections 6.1–7.4), literature matrix, SOP, CRF template, and statistical plan |
| [`docs/BLOG_FORAMEN_TYMPANICUM_AI.md`](./docs/BLOG_FORAMEN_TYMPANICUM_AI.md) | Markdown version of the complete end-to-end use-case blog article |
| [`public/blog.html`](./public/blog.html) | Live editorial web blog served at `/blog` with confusion matrix heatmaps and clinical walkthrough |
| [`server.js`](./server.js) | Zero-dependency Node.js HTTP server powering both workbench tabs, `/blog`, and REST APIs |
| [`lib/ft_engine.js`](./lib/ft_engine.js) | Pure-JS 7-stage Cohort CSV Autonomous Agent & exact SPSS-equivalent biostatistics engine |
| [`lib/cbct_image_engine.js`](./lib/cbct_image_engine.js) | Pure-JS 6-stage Raw CBCT Multiplanar Analyzer (Otsu segmentation, connected components, 3.0 mm risk stratification) |
| [`public/index.html`](./public/index.html), [`public/styles.css`](./public/styles.css), [`public/app.js`](./public/app.js) | Two-tab responsive web interface (Cohort CSV Agent + Raw CBCT Scan AI Analyzer) |
| [`public/cbct_dicom.js`](./public/cbct_dicom.js) | Native browser DICOM Part 10 (`.dcm`) parser, image decoder, and millimeter caliper canvas renderer |
| [`scripts/run_validation_benchmark.js`](./scripts/run_validation_benchmark.js) | Reproducible 100-scan CBCT + 200-bone examiner confusion matrix & accuracy evaluation suite |
| [`run_agent.py`](./run_agent.py) & [`src/ft_agent/`](./src/ft_agent/) | Modular Python 3 autonomous agent (`agent.py`, `eligibility.py`, `cbct_analyzer.py`, `reliability.py`, `statistics_engine.py`, `visualizer.py`, `qa_verifier.py`, `llm_synthesizer.py`, `report_generator.py`) |
| [`data/blank_crf_template.csv`](./data/blank_crf_template.csv) | Blank 200-temporal-bone recording template (`FT-001`–`FT-100`) |
| [`data/sample_simulated_cohort.csv`](./data/sample_simulated_cohort.csv) | Clearly labeled 208-row simulated cohort (100 eligible + 4 exclusion test cases) |
| [`outputs/`](./outputs/) | Generated report (`STUDY_REPORT.md`), validation metrics (`validation_metrics.json`), HTML dashboard, SPSS CSV, JSON trace, and 4 SVGs |
| [`tests/`](./tests/) | 10 unit and integration tests covering statistics accuracy, Cohen's Kappa/ICC, CBCT slice morphometry, and end-to-end execution |

---

> **Clinical Research Notice:** This software is designed for academic research documentation, biostatistical verification, and pre-operative screening support under the Department of Oral Medicine and Radiology protocol (Rajarajeswari Dental College and Hospital, Bengaluru). All individual patient CBCT findings must be verified interactively across contiguous slices by a qualified Oral & Maxillofacial Radiologist on ONDEMAND 3D / Scanora software.
