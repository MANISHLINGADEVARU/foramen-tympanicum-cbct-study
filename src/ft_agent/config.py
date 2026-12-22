"""Protocol configuration, CBCT imaging specifications, and literature benchmarks."""

from dataclasses import dataclass
from typing import List, Optional, Tuple


STUDY_METADATA = {
    "title": (
        "Prevalence and Characteristics of Foramen Tympanicum (Foramen Huschke) "
        "in the South Indian Population Using Cone Beam Computed Tomography"
    ),
    "department": "Department of Oral Medicine and Radiology",
    "institution": "Rajarajeswari Dental College and Hospital",
    "address": "#14 Ramohalli Cross, Mysore Road, Bengaluru, Karnataka, India",
    "study_type": "Retrospective, Observational, In Vitro CBCT Study",
    "ethical_clearance": "Obtained",
    "statistical_software_target": "SPSS Windows Version 25 (Exact Equivalent)",
    "alpha": 0.05,
}

CBCT_ARMAMENTARIUM = {
    "machine": "Scanora 3D (Soredex, Finland)",
    "software": "ONDEMAND 3D and Scanora software",
    "tube_current_ma": (4.0, 10.0),
    "tube_voltage_kvp": (60.0, 90.0),
    "allowed_fovs_cm": ("7.5x14.5", "13x14.5"),
}

PROTOCOL_CRITERIA = {
    "min_age_years": 7,
    "max_age_years": 75,
    "target_patients": 100,
    "target_temporal_bones": 200,
    "target_males": 50,
    "target_females": 50,
    "min_defect_diameter_mm": 0.01,  # Sohilipour et al. (2016)
    "arthroscope_risk_threshold_mm": 3.0,  # Endoscopes < 3 mm risk EAC/middle ear penetration
    "age_groups": (
        ("Young", 7, 25),
        ("Middle-Aged", 26, 50),
        ("Older Adults", 51, 75),
    ),
}


@dataclass(frozen=True)
class LiteratureBenchmark:
    ref_id: int
    citation: str
    year: int
    population: str
    patients: int
    ears: int
    prevalence_pct: float
    bilateral_pct: Optional[float]
    mean_axial_mm: Optional[float]
    mean_sagittal_mm: Optional[float]
    key_finding: str


LITERATURE_BENCHMARKS: List[LiteratureBenchmark] = [
    LiteratureBenchmark(
        ref_id=4,
        citation="Tozoglu et al.",
        year=2012,
        population="Turkey (FPD-CBCT)",
        patients=207,
        ears=414,
        prevalence_pct=17.9,
        bilateral_pct=6.3,
        mean_axial_mm=5.0,
        mean_sagittal_mm=2.0,
        key_finding="Unilateral 11.6%, bilateral 6.3%; well demonstrated on CBCT.",
    ),
    LiteratureBenchmark(
        ref_id=2,
        citation="Akbulut N et al.",
        year=2014,
        population="Turkey (Orthodontic sample)",
        patients=185,
        ears=370,
        prevalence_pct=22.7,
        bilateral_pct=None,
        mean_axial_mm=None,
        mean_sagittal_mm=None,
        key_finding="More bilaterality in females; larger dimensions in Class II malocclusion.",
    ),
    LiteratureBenchmark(
        ref_id=6,
        citation="Sohilipour et al.",
        year=2016,
        population="Iran (Isfahan, 6-78 yrs)",
        patients=159,
        ears=318,
        prevalence_pct=6.9,
        bilateral_pct=None,
        mean_axial_mm=None,
        mean_sagittal_mm=None,
        key_finding="Symmetrical (5% per side); negative correlation between age and diameter.",
    ),
    LiteratureBenchmark(
        ref_id=3,
        citation="Deniz et al.",
        year=2017,
        population="Turkey (GALILEOS CBCT)",
        patients=200,
        ears=400,
        prevalence_pct=11.5,
        bilateral_pct=2.5,
        mean_axial_mm=1.13,
        mean_sagittal_mm=1.44,
        key_finding="Higher in females (8% vs 3.5%) and left side (7.5% vs 4%).",
    ),
    LiteratureBenchmark(
        ref_id=5,
        citation="Akbulut A et al.",
        year=2020,
        population="Turkey (Random sample)",
        patients=300,
        ears=600,
        prevalence_pct=18.7,
        bilateral_pct=None,
        mean_axial_mm=2.19,
        mean_sagittal_mm=2.37,
        key_finding="13% of temporal bones; female predominance; weak negative age-axial correlation.",
    ),
    LiteratureBenchmark(
        ref_id=1,
        citation="Hasani et al.",
        year=2022,
        population="Iran (TMD Cases vs Controls)",
        patients=374,
        ears=748,
        prevalence_pct=3.4,
        bilateral_pct=None,
        mean_axial_mm=None,
        mean_sagittal_mm=None,
        key_finding="3.4% in TMD cases vs 0.8% in controls (NS); 5 females, 1 male.",
    ),
]


def classify_age_group(age: float) -> str:
    """Map patient age (7-75 years) to standardized study age strata."""
    for label, low, high in PROTOCOL_CRITERIA["age_groups"]:
        if low <= age <= high:
            return label
    return "Out of Range"


def age_group_order() -> Tuple[str, ...]:
    return tuple(label for label, _, _ in PROTOCOL_CRITERIA["age_groups"])
