"""Protocol-calibrated synthetic cohort and CBCT slice generator for end-to-end demo & testing."""

import random
from pathlib import Path
from typing import List, Tuple

from .models import TemporalBoneRecord

try:
    from PIL import Image, ImageDraw
except ImportError:  # pragma: no cover
    Image = None
    ImageDraw = None


def generate_simulated_cohort(
    seed: int = 42,
    include_ineligible_cases: bool = True,
) -> List[TemporalBoneRecord]:
    """
    Generate a reproducible, clearly labeled SIMULATED dataset matching the study protocol:
      - 100 eligible patients (200 temporal bones): 50 Males, 50 Females, aged 7-75 years
      - Calibrated to published CBCT literature (~15-18% patient prevalence, slight female
        predominance, mean axial ~2.1 mm, sagittal ~2.3 mm, mild negative age-size trend,
        and realistic dual-examiner T1/T2 readings with high Cohen's Kappa).
      - Optionally injects 4 ineligible candidate scans (age <7, age >75, artifact, distortion)
        so Stage 1 Eligibility Screening is exercised end-to-end.
    """
    rng = random.Random(seed)
    records: List[TemporalBoneRecord] = []

    for idx in range(1, 101):
        pid = f"FT-{idx:03d}"
        sex = "Male" if idx <= 50 else "Female"

        # Stratified realistic age distribution across Young (7-25), Middle (26-50), Older (51-75)
        bucket = idx % 3
        if bucket == 0:
            age = rng.randint(7, 25)
        elif bucket == 1:
            age = rng.randint(26, 50)
        else:
            age = rng.randint(51, 75)

        fov = "13x14.5" if idx % 2 == 0 else "7.5x14.5"
        region = "Full Skull" if fov == "13x14.5" else "Maxilla"

        # Literature-calibrated presence probability (slight female predominance & younger tilt)
        base_prob = 0.20 if sex == "Female" else 0.12
        if age <= 25:
            base_prob += 0.04
        elif age >= 55:
            base_prob -= 0.03

        has_ft_patient = rng.random() < base_prob
        if has_ft_patient:
            lat_draw = rng.random()
            if lat_draw < 0.30:
                side_flags = {"Right": 1, "Left": 1}  # Bilateral
            elif lat_draw < 0.68:
                side_flags = {"Right": 0, "Left": 1}  # Left slightly more common (Deniz 2017)
            else:
                side_flags = {"Right": 1, "Left": 0}  # Right
        else:
            side_flags = {"Right": 0, "Left": 0}

        for side in ("Right", "Left"):
            true_pres = side_flags[side]

            # Dual examiner readings (high reliability, occasional realistic borderline disagreement)
            obs1_t1 = true_pres
            obs1_t2 = true_pres if rng.random() > 0.01 else (1 - true_pres)
            obs2_t1 = true_pres if rng.random() > 0.015 else (1 - true_pres)
            obs2_t2 = true_pres if rng.random() > 0.01 else (1 - true_pres)

            if true_pres == 1:
                # Weak negative age correlation matching Sohilipour (2016) & Akbulut A (2020)
                age_effect = -0.012 * (age - 35)
                sex_effect = 0.18 if sex == "Female" else 0.0
                true_axial = max(0.85, min(4.2, rng.gauss(2.15 + sex_effect + age_effect, 0.55)))
                true_sag = max(0.95, min(4.4, true_axial * rng.uniform(0.92, 1.24)))

                obs1_ax = round(max(0.5, true_axial + rng.gauss(0.0, 0.08)), 2)
                obs2_ax = round(max(0.5, true_axial + rng.gauss(0.0, 0.09)), 2)
                mean_ax = round((obs1_ax + obs2_ax) / 2.0, 2)

                obs1_sag = round(max(0.5, true_sag + rng.gauss(0.0, 0.08)), 2)
                obs2_sag = round(max(0.5, true_sag + rng.gauss(0.0, 0.09)), 2)
                mean_sag = round((obs1_sag + obs2_sag) / 2.0, 2)

                morph = "Ovoid" if rng.random() < 0.88 else "Round"
                sag_conf = True
                cor_conf = True
            else:
                obs1_ax = obs2_ax = mean_ax = None
                obs1_sag = obs2_sag = mean_sag = None
                morph = "None"
                sag_conf = False
                cor_conf = False

            records.append(
                TemporalBoneRecord(
                    patient_id=pid,
                    age=age,
                    sex=sex,
                    side=side,
                    fov_cm=fov,
                    scan_region=region,
                    image_quality="Good",
                    eac_clearly_visible=True,
                    has_distortion=False,
                    has_artifacts=False,
                    obs1_t1_present=obs1_t1,
                    obs1_t2_present=obs1_t2,
                    obs2_t1_present=obs2_t1,
                    obs2_t2_present=obs2_t2,
                    sagittal_confirmed=sag_conf,
                    coronal_confirmed=cor_conf,
                    consensus_present=true_pres,
                    morphology=morph,
                    obs1_axial_mm=obs1_ax,
                    obs2_axial_mm=obs2_ax,
                    axial_mediolateral_mm=mean_ax,
                    obs1_sagittal_mm=obs1_sag,
                    obs2_sagittal_mm=obs2_sag,
                    sagittal_superoinferior_mm=mean_sag,
                    remarks="SIMULATED_DEMO_RECORD",
                )
            )

    if include_ineligible_cases:
        ineligible_specs: List[Tuple[str, int, str, bool, bool, str]] = [
            ("FT-EX01", 5, "Male", False, False, "Age < 7 years"),
            ("FT-EX02", 79, "Female", False, False, "Age > 75 years"),
            ("FT-EX03", 41, "Male", True, False, "Motion distortion"),
            ("FT-EX04", 34, "Female", False, True, "Metallic beam-hardening artifact"),
        ]
        for pid, age, sex, dist, art, note in ineligible_specs:
            for side in ("Right", "Left"):
                records.append(
                    TemporalBoneRecord(
                        patient_id=pid,
                        age=age,
                        sex=sex,
                        side=side,
                        fov_cm="13x14.5",
                        scan_region="Full Skull",
                        image_quality="Poor" if (dist or art) else "Good",
                        eac_clearly_visible=not dist,
                        has_distortion=dist,
                        has_artifacts=art,
                        remarks=f"SIMULATED_EXCLUDED: {note}",
                    )
                )

    return records


def generate_synthetic_cbct_slice(
    output_path: str | Path,
    defect_width_px: int = 12,
    defect_height_px: int = 8,
    has_defect: bool = True,
) -> Path:
    """Create a synthetic grayscale axial CBCT slice PNG for testing 2D dehiscence morphometry."""
    if Image is None:  # pragma: no cover
        raise RuntimeError("Pillow is required to generate synthetic CBCT slice images.")

    img = Image.new("L", (160, 160), color=22)
    draw = ImageDraw.Draw(img)
    # Draw simulated radiopaque tympanic plate cortical bone band
    draw.rectangle([30, 62, 130, 98], fill=205)
    # Draw dark EAC lumen below and TMJ space above
    draw.ellipse([52, 102, 108, 136], fill=15)
    draw.ellipse([50, 26, 110, 56], fill=45)

    if has_defect:
        cx, cy = 80, 80
        x0 = cx - defect_width_px // 2
        x1 = x0 + defect_width_px - 1
        y0 = cy - defect_height_px // 2
        y1 = y0 + defect_height_px - 1
        draw.ellipse([x0, y0, x1, y1], fill=18)

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    return out
