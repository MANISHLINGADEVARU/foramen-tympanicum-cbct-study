"""Domain data models for temporal bones, patients, agent logs, and QA checks."""

from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional


@dataclass
class TemporalBoneRecord:
    """Single temporal bone (one ear) observation from a CBCT scan."""

    patient_id: str
    age: int
    sex: str  # "Male" or "Female"
    side: str  # "Right" or "Left"
    fov_cm: str = "13x14.5"
    scan_region: str = "Full Skull"  # "Maxilla" or "Full Skull"
    image_quality: str = "Good"  # "Good" or "Poor"
    eac_clearly_visible: bool = True
    has_distortion: bool = False
    has_artifacts: bool = False

    # Dual-examiner readings (0 = Absent, 1 = Present > 0.01 mm)
    obs1_t1_present: int = 0
    obs1_t2_present: int = 0
    obs2_t1_present: int = 0
    obs2_t2_present: int = 0
    sagittal_confirmed: bool = False
    coronal_confirmed: bool = False

    # Consensus & Morphometry (mm)
    consensus_present: int = 0
    morphology: str = "None"  # "Ovoid", "Round", "Irregular", "None"
    obs1_axial_mm: Optional[float] = None
    obs2_axial_mm: Optional[float] = None
    axial_mediolateral_mm: Optional[float] = None
    obs1_sagittal_mm: Optional[float] = None
    obs2_sagittal_mm: Optional[float] = None
    sagittal_superoinferior_mm: Optional[float] = None
    remarks: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class PatientSummary:
    """Patient-level aggregation combining Right and Left temporal bones."""

    patient_id: str
    age: int
    age_group: str
    sex: str
    right_present: int
    left_present: int
    has_ft: int  # 1 if present on at least one side
    laterality: str  # "None", "Unilateral Right", "Unilateral Left", "Bilateral"
    mean_axial_mm: Optional[float] = None
    mean_sagittal_mm: Optional[float] = None
    max_dimension_mm: Optional[float] = None
    arthroscopy_risk_flag: bool = False


@dataclass
class EligibilityReport:
    """CONSORT-style screening log for inclusion and exclusion criteria."""

    total_records_input: int
    total_patients_input: int
    included_records: List[TemporalBoneRecord]
    excluded_records: List[Dict[str, Any]]
    exclusion_reason_counts: Dict[str, int]
    included_patients_count: int
    excluded_patients_count: int


@dataclass
class AgentStepLog:
    """Structured reasoning and execution trace for one autonomous agent stage."""

    step_number: int
    stage: str
    thought: str
    action: str
    observation: str
    status: str  # "completed", "warning", "failed"
    duration_ms: float
    metrics: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class QACheckResult:
    """Single quality-assurance verification outcome."""

    check_name: str
    passed: bool
    severity: str  # "PASS", "WARN", "FAIL"
    detail: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
