"""Stage 1: Automated eligibility screening against protocol inclusion and exclusion criteria."""

from collections import defaultdict
from typing import Dict, List

from .config import CBCT_ARMAMENTARIUM, PROTOCOL_CRITERIA
from .models import EligibilityReport, TemporalBoneRecord


def screen_eligibility(records: List[TemporalBoneRecord]) -> EligibilityReport:
    """
    Validate all candidate CBCT temporal bone records against Section 7.1 criteria.

    Inclusion Criteria:
      1. Age between 7 and 75 years (inclusive).
      2. Good-quality CBCT images clearly showing the external auditory canal.
      3. CBCT images involving Maxilla or Full Skull from departmental archives.

    Exclusion Criteria:
      1. Age < 7 or > 75 years.
      2. Distortion or region of interest not clearly visible.
      3. Presence of artifacts in the image.
      4. Incomplete bilateral pair (both Right and Left temporal bones required per patient).
    """
    by_patient: Dict[str, List[TemporalBoneRecord]] = defaultdict(list)
    for rec in records:
        by_patient[rec.patient_id].append(rec)

    included: List[TemporalBoneRecord] = []
    excluded: List[Dict[str, object]] = []
    reason_counts: Dict[str, int] = defaultdict(int)
    included_patients = 0
    excluded_patients = 0

    min_age = PROTOCOL_CRITERIA["min_age_years"]
    max_age = PROTOCOL_CRITERIA["max_age_years"]
    allowed_regions = {"maxilla", "full skull"}

    for pid, patient_records in sorted(by_patient.items()):
        patient_reasons: List[str] = []

        sides = {r.side for r in patient_records}
        if sides != {"Right", "Left"} or len(patient_records) != 2:
            patient_reasons.append("Incomplete bilateral temporal bone pair")

        for r in patient_records:
            if r.age < min_age or r.age > max_age:
                patient_reasons.append(f"Age out of range ({r.age} yrs; required {min_age}-{max_age})")
            if r.image_quality.strip().lower() != "good":
                patient_reasons.append(f"Suboptimal image quality ({r.image_quality})")
            if not r.eac_clearly_visible:
                patient_reasons.append("External auditory canal / ROI not clearly visible")
            if r.has_distortion:
                patient_reasons.append("Image distortion present")
            if r.has_artifacts:
                patient_reasons.append("Radiographic artifacts present")
            if r.scan_region.strip().lower() not in allowed_regions:
                patient_reasons.append(f"Non-eligible scan region ({r.scan_region})")
            if r.fov_cm not in CBCT_ARMAMENTARIUM["allowed_fovs_cm"]:
                patient_reasons.append(f"Non-protocol FOV ({r.fov_cm} cm)")

        # Deduplicate patient-level reasons
        unique_reasons = sorted(set(patient_reasons))
        if unique_reasons:
            excluded_patients += 1
            for reason in unique_reasons:
                reason_counts[reason] += 1
            for r in patient_records:
                excluded.append(
                    {
                        "patient_id": r.patient_id,
                        "side": r.side,
                        "age": r.age,
                        "sex": r.sex,
                        "reasons": unique_reasons,
                    }
                )
        else:
            included_patients += 1
            included.extend(sorted(patient_records, key=lambda x: x.side))

    return EligibilityReport(
        total_records_input=len(records),
        total_patients_input=len(by_patient),
        included_records=included,
        excluded_records=excluded,
        exclusion_reason_counts=dict(reason_counts),
        included_patients_count=included_patients,
        excluded_patients_count=excluded_patients,
    )
