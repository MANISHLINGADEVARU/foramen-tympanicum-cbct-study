# From Research Synopsis to Autonomous AI Workbench: Automating a South Indian CBCT Study of Foramen Tympanicum (Foramen Huschke)

> **Live Web Blog:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app/blog  
> **Live Autonomous AI Workbench:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app  
> **Institution:** Department of Oral Medicine and Radiology, Rajarajeswari Dental College and Hospital, Bengaluru, Karnataka, India

---

## 1. The Clinical Problem: A Tiny Bony Defect With Major Surgical Consequences

**Foramen Tympanicum**—also called the **Foramen of Huschke**—is a persistent developmental bony defect caused by incomplete ossification of the tympanic plate of the temporal bone. Located on the anteroinferior portion of the external auditory canal (EAC) and posteromedial to the temporomandibular joint (TMJ), it forms an unintended corridor between two critical craniofacial structures.

Although many individuals remain asymptomatic, a persistent Foramen Tympanicum can present with conductive hearing loss, otalgia, otorrhea, TMJ clicking, tinnitus, soft-tissue herniation of the TMJ into the EAC following trauma or inflammation [2], bidirectional spread of infection or tumor between the infratemporal fossa and EAC [2, 3], or salivary discharge into the EAC during mastication [3].

> **Critical Pre-Operative Surgical Hazard:** During TMJ arthroscopy, standard endoscopes smaller than **3.0 mm** in diameter can inadvertently penetrate through Foramen Tympanicum into the EAC and middle ear—causing **tympanic membrane perforation**, **incus dislocation**, or **damage to the tympanic segment of the facial nerve** [1].

Despite international Cone Beam Computed Tomography (CBCT) studies reporting prevalence from **3.4% to 22.7%** across Turkish and Iranian cohorts [1–6], normative radiographic evidence in the **South Indian ethnic population** remains scarce. To address this gap, a retrospective CBCT study was formulated at Rajarajeswari Dental College and Hospital, Bengaluru analyzing **100 archived Scanora 3D CBCT scans (200 temporal bones; 50 males, 50 females; ages 7–75 years)**.

---

## 2. Why Build an Autonomous AI Research Agent?

Traditional execution of a postgraduate CBCT radiographic study involves disconnected spreadsheets, manual eligibility filtering, error-prone SPSS variable coding, separate reliability calculations, manual chart creation, and repetitive single-patient reporting.

We transformed the entire study protocol into a **dual-mode Autonomous AI Research Workbench**:

1. **Tab 1 — 7-Stage Cohort CSV Study Agent:** Ingests the 25-column Scanora 3D Case Record Form (CRF) CSV, enforces Section 7.1 inclusion/exclusion screening (CONSORT audit), calculates dual-examiner Cohen's Kappa ($\kappa$) and ICC(2,1), executes exact SPSS-v25-equivalent statistical tests, renders 4 vector SVG figures, runs an 8-point autonomous QA self-critique gate, and exports a thesis-ready Markdown report plus numeric SPSS CSV.
2. **Tab 2 — 6-Stage Raw CBCT Multiplanar Scan AI Analyzer:** Decodes raw uncompressed DICOM (`.dcm`) or exported Scanora 3D / ONDEMAND 3D slice images (`.png`, `.jpg`, `.bmp`, `.webp`) across **Axial, Sagittal, and Coronal** planes, auto-extracts DICOM `PixelSpacing` (mm/px), detects tympanic plate discontinuities (`>0.01 mm`), overlays live millimeter calipers, stratifies `>=3.0 mm` TMJ arthroscopy risk, and exports both a clinical AI radiology report and an appendable 25-column CRF row.

---

## 3. System Architecture & Transparent ReAct Execution

Rather than operating as an opaque black box, every analytical run records an auditable **ReAct reasoning trace** (`Thought → Action → Observation → Duration ms`):

1. **Data & Native DICOM Ingestion:** Parses 25-column CRF CSVs or decodes DICOM Part 10 tags (`Rows`, `Columns`, `BitsAllocated`, `PixelSpacing`, `WindowCenter/Width`, `RescaleSlope/Intercept`, `PatientAge`, `PatientSex`).
2. **CONSORT Eligibility Gate (Section 7.1):** Filters out age `<7` or `>75` years, suboptimal image quality, non-protocol FOVs, distortion, and metallic/motion artifacts.
3. **Multiplanar Cortical Segmentation & Morphometry:** Auto-Otsu cortical bone thresholding + 4-connected component clustering isolates radiolucent defects flanked by radiopaque tympanic plate cortex across Axial (mediolateral mm), Sagittal (superoinferior mm), and Coronal confirmation slices.
4. **Dual-Examiner Reliability & Exact SPSS v25 Statistics:** Exact analytical Beta/Gamma/Hypergeometric probability functions deliver identical results across both Node.js and Python runtimes.
5. **Arthroscopy Risk Triage & 6-Study Benchmarking:** Classifies clinical risk (`>=3.0 mm` High, `2.0–2.99 mm` Moderate, `<2.0 mm` Patent, `0 mm` Intact) and compares dimensions against Deniz (2017), Akbulut A (2020), and Tozoglu (2012).
6. **8-Point QA Verification & Publication Exports:** Audits 50M/50F balance, multiplanar confirmation, $\kappa \ge 0.61$, statistical cell assumptions, and generates Markdown, PDF, SVG, JSON, and SPSS CSV outputs.

---

## 4. Diagnostic Accuracy & Confusion Matrix Validation

We validated both analytical engines using a reproducible benchmark suite ([`scripts/run_validation_benchmark.js`](../scripts/run_validation_benchmark.js)) saved in [`outputs/validation_metrics.json`](../outputs/validation_metrics.json).

### 4.1 Raw CBCT Multiplanar AI Detector (100 Controlled Scans: 50 Positive [0.8–4.0 mm] + 50 Intact)

| Confusion Matrix (Dehiscence Detection) | Actual Positive (50) | Actual Intact (50) |
| :--- | :---: | :---: |
| **Predicted Present** | **50** (TP) | **2** (FP) |
| **Predicted Absent** | **0** (FN) | **48** (TN) |

| Confusion Matrix ($\ge 3.0$ mm Arthroscopy High-Risk Triage) | True High Risk (31) | True Non-High (69) |
| :--- | :---: | :---: |
| **Predicted High Risk** | **31** (TP) | **4** (FP) |
| **Predicted Non-High** | **0** (FN) | **65** (TN) |

| Metric | Multiplanar FT Detection ($N=100$) | $\ge 3.0$ mm Arthroscopy Risk Triage ($N=100$) |
| :--- | :---: | :---: |
| **Accuracy** | **98.00%** | **96.00%** |
| **Sensitivity (Recall / TPR)** | **100.00%** | **100.00%** |
| **Specificity (TNR)** | **96.00%** | **94.20%** |
| **Precision (PPV)** | **96.15%** | **88.57%** |
| **Negative Predictive Value (NPV)** | **100.00%** | **100.00%** |
| **F1-Score** | **0.9804** | **0.9394** |
| **Matthews Correlation Coefficient (MCC)** | **0.9608** | **0.9134** |
| **Morphometric MAE / RMSE (Axial)** | `0.116 mm` / `0.152 mm` | Sub-voxel (`0.20 mm/px`) |
| **Morphometric MAE / RMSE (Sagittal)** | `0.100 mm` / `0.141 mm` | 0.5 voxel (`0.20 mm/px`) |

### 4.2 Dual-Examiner Cohort Benchmark (200 Temporal Bones)

| Evaluation Pair | TP / FP / FN / TN | Accuracy | Sensitivity | Specificity | F1-Score | MCC |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Examiner 1 ($T_2$) vs Consensus** | `12 / 4 / 0 / 184` | 98.00% | 100.00% | 97.87% | 0.8571 | 0.8568 |
| **Examiner 2 ($T_1$) vs Consensus** | `12 / 5 / 0 / 183` | 97.50% | 100.00% | 97.34% | 0.8276 | 0.8289 |
| **Examiner 2 ($T_2$) vs Consensus** | `12 / 1 / 0 / 187` | 99.50% | 100.00% | 99.47% | 0.9600 | 0.9582 |
| **Inter-Observer ($T_1$: Obs 1 vs Obs 2)** | `12 / 0 / 5 / 183` | 97.50% | 70.59% | 100.00% | 0.8276 | 0.8289 |

Inter-observer agreement achieved **Cohen's Kappa $\kappa = 0.8145$** (*Almost Perfect*), with continuous measurement reliability **ICC(2,1) = `0.9739`** (axial) and **`0.9824`** (sagittal).

> *Transparency Note:* Validation benchmarks were run on controlled protocol-calibrated synthetic CBCT slices and simulated examiner cohorts to verify zero-miss screening sensitivity and sub-voxel morphometric accuracy. Run `node scripts/run_validation_benchmark.js` to reproduce all metrics locally, or evaluate against real clinical Scanora 3D ground truth once collected.

---

## 5. Clinical Impact & Getting Started

By uniting multiplanar DICOM morphometry with automated SPSS-equivalent cohort biostatistics, clinicians and postgraduate researchers can screen scans pre-operatively in seconds, eliminate manual transcription errors, and compile reproducible thesis tables and charts in one click.

- **Launch the Live AI Workbench:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app
- **Read the Live Web Blog:** https://foramen-tympanicum-ai-922744270277.asia-southeast1.run.app/blog
- **Explore the Open-Source Codebase:** https://github.com/MANISHLINGADEVARU/foramen-tympanicum-cbct-study
