"""Stage 2: CBCT Case Record Form (CRF) ingestion, template generation, and 2D slice morphometry."""

import csv
import math
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .config import PROTOCOL_CRITERIA
from .models import TemporalBoneRecord

try:
    from PIL import Image, ImageDraw
except ImportError:  # pragma: no cover
    Image = None
    ImageDraw = None


CRF_COLUMNS = [
    "patient_id",
    "age",
    "sex",
    "side",
    "fov_cm",
    "scan_region",
    "image_quality",
    "eac_clearly_visible",
    "has_distortion",
    "has_artifacts",
    "obs1_t1_present",
    "obs1_t2_present",
    "obs2_t1_present",
    "obs2_t2_present",
    "sagittal_confirmed",
    "coronal_confirmed",
    "consensus_present",
    "morphology",
    "obs1_axial_mm",
    "obs2_axial_mm",
    "axial_mediolateral_mm",
    "obs1_sagittal_mm",
    "obs2_sagittal_mm",
    "sagittal_superoinferior_mm",
    "remarks",
]


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in {"1", "true", "yes", "y"}


def _parse_int(val: Any, default: int = 0) -> int:
    s = str(val).strip()
    if not s:
        return default
    return int(float(s))


def _parse_opt_float(val: Any) -> Optional[float]:
    s = str(val).strip()
    if not s or s.lower() in {"na", "n/a", "none", "null", "-"}:
        return None
    return float(s)


def load_crf_csv(csv_path: str | Path) -> List[TemporalBoneRecord]:
    """Load temporal bone records from a Case Record Form CSV file."""
    records: List[TemporalBoneRecord] = []
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            pid = (row.get("patient_id") or "").strip()
            if not pid:
                continue
            obs1_ax = _parse_opt_float(row.get("obs1_axial_mm", ""))
            obs2_ax = _parse_opt_float(row.get("obs2_axial_mm", ""))
            axial = _parse_opt_float(row.get("axial_mediolateral_mm", ""))
            if axial is None and obs1_ax is not None and obs2_ax is not None:
                axial = round((obs1_ax + obs2_ax) / 2.0, 3)

            obs1_sag = _parse_opt_float(row.get("obs1_sagittal_mm", ""))
            obs2_sag = _parse_opt_float(row.get("obs2_sagittal_mm", ""))
            sagittal = _parse_opt_float(row.get("sagittal_superoinferior_mm", ""))
            if sagittal is None and obs1_sag is not None and obs2_sag is not None:
                sagittal = round((obs1_sag + obs2_sag) / 2.0, 3)

            raw_sex = (row.get("sex") or "").strip().lower()
            sex = "Female" if raw_sex.startswith("f") else "Male"
            raw_side = (row.get("side") or "").strip().lower()
            side = "Right" if raw_side.startswith("r") else "Left"

            rec = TemporalBoneRecord(
                patient_id=pid,
                age=_parse_int(row.get("age", 0)),
                sex=sex,
                side=side,
                fov_cm=(row.get("fov_cm") or "13x14.5").strip(),
                scan_region=(row.get("scan_region") or "Full Skull").strip(),
                image_quality=(row.get("image_quality") or "Good").strip(),
                eac_clearly_visible=_parse_bool(row.get("eac_clearly_visible", "true")),
                has_distortion=_parse_bool(row.get("has_distortion", "false")),
                has_artifacts=_parse_bool(row.get("has_artifacts", "false")),
                obs1_t1_present=_parse_int(row.get("obs1_t1_present", 0)),
                obs1_t2_present=_parse_int(row.get("obs1_t2_present", 0)),
                obs2_t1_present=_parse_int(row.get("obs2_t1_present", 0)),
                obs2_t2_present=_parse_int(row.get("obs2_t2_present", 0)),
                sagittal_confirmed=_parse_bool(row.get("sagittal_confirmed", "false")),
                coronal_confirmed=_parse_bool(row.get("coronal_confirmed", "false")),
                consensus_present=_parse_int(row.get("consensus_present", 0)),
                morphology=(row.get("morphology") or "None").strip(),
                obs1_axial_mm=obs1_ax,
                obs2_axial_mm=obs2_ax,
                axial_mediolateral_mm=axial,
                obs1_sagittal_mm=obs1_sag,
                obs2_sagittal_mm=obs2_sag,
                sagittal_superoinferior_mm=sagittal,
                remarks=(row.get("remarks") or "").strip(),
            )
            records.append(rec)
    return records


def save_crf_csv(records: List[TemporalBoneRecord], csv_path: str | Path) -> Path:
    """Save temporal bone records to a standardized CSV file."""
    path = Path(csv_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CRF_COLUMNS)
        writer.writeheader()
        for rec in records:
            row = rec.to_dict()
            for k, v in list(row.items()):
                if v is None:
                    row[k] = ""
            writer.writerow({k: row[k] for k in CRF_COLUMNS})
    return path


def generate_blank_crf_template(
    output_path: str | Path,
    num_patients: int = 100,
) -> Path:
    """Create a blank 100-patient (200 temporal bones) CRF CSV ready for Scanora 3D data entry."""
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CRF_COLUMNS)
        writer.writeheader()
        for idx in range(1, num_patients + 1):
            pid = f"FT-{idx:03d}"
            default_sex = "Male" if idx <= num_patients // 2 else "Female"
            for side in ("Right", "Left"):
                writer.writerow(
                    {
                        "patient_id": pid,
                        "age": "",
                        "sex": default_sex,
                        "side": side,
                        "fov_cm": "13x14.5",
                        "scan_region": "Full Skull",
                        "image_quality": "Good",
                        "eac_clearly_visible": "true",
                        "has_distortion": "false",
                        "has_artifacts": "false",
                        "obs1_t1_present": "",
                        "obs1_t2_present": "",
                        "obs2_t1_present": "",
                        "obs2_t2_present": "",
                        "sagittal_confirmed": "",
                        "coronal_confirmed": "",
                        "consensus_present": "",
                        "morphology": "",
                        "obs1_axial_mm": "",
                        "obs2_axial_mm": "",
                        "axial_mediolateral_mm": "",
                        "obs1_sagittal_mm": "",
                        "obs2_sagittal_mm": "",
                        "sagittal_superoinferior_mm": "",
                        "remarks": "",
                    }
                )
    return path


def analyze_cbct_slice_image(
    image_path: str | Path,
    voxel_spacing_mm: float = 0.2,
    plane: str = "axial",
    bone_threshold: int = 130,
    roi_box: Optional[Tuple[int, int, int, int]] = None,
    annotated_output_path: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """
    Automated CBCT 2D slice bony-dehiscence detector & morphometry helper.

    Detects radiolucent (low-intensity) discontinuities embedded within or bridging
    a radiopaque tympanic plate cortical band in an axial or sagittal CBCT slice.
    Converts pixel span to millimeters via `voxel_spacing_mm` and applies the
    Sohilipour et al. (>0.01 mm) detection criterion and Deniz et al. ovoid morphology check.
    """
    if Image is None:  # pragma: no cover
        raise RuntimeError("Pillow (PIL) is required for CBCT slice image analysis.")

    img_path = Path(image_path)
    gray = Image.open(img_path).convert("L")
    width, height = gray.size
    pixels = gray.load()

    if roi_box is None:
        # Default central ROI covering the tympanic plate / anteroinferior EAC corridor
        x0, y0 = int(width * 0.15), int(height * 0.15)
        x1, y1 = int(width * 0.85), int(height * 0.85)
    else:
        x0, y0, x1, y1 = roi_box

    # Identify cortical bone pixels (>= bone_threshold) inside ROI
    bone_xs: List[int] = []
    bone_ys: List[int] = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if pixels[x, y] >= bone_threshold:
                bone_xs.append(x)
                bone_ys.append(y)

    if not bone_xs:
        return {
            "image_path": str(img_path),
            "plane": plane,
            "voxel_spacing_mm": voxel_spacing_mm,
            "defect_detected": False,
            "reason": "No radiopaque cortical tympanic plate detected in ROI.",
        }

    bx0, bx1 = min(bone_xs), max(bone_xs)
    by0, by1 = min(bone_ys), max(bone_ys)

    # Search for radiolucent (dark) connected components strictly inside the bone band
    # that interrupt the cortical continuity (dark pixels flanked horizontally or vertically by bone).
    candidate_dark = set()
    for y in range(by0, by1 + 1):
        row_bone = [x for x in range(bx0, bx1 + 1) if pixels[x, y] >= bone_threshold]
        if len(row_bone) < 2:
            continue
        left_b, right_b = row_bone[0], row_bone[-1]
        for x in range(left_b + 1, right_b):
            if pixels[x, y] < bone_threshold:
                candidate_dark.add((x, y))

    # Connected-component clustering (4-connectivity)
    visited = set()
    components: List[List[Tuple[int, int]]] = []
    for pt in candidate_dark:
        if pt in visited:
            continue
        comp: List[Tuple[int, int]] = []
        queue = deque([pt])
        visited.add(pt)
        while queue:
            cx, cy = queue.popleft()
            comp.append((cx, cy))
            for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                if (nx, ny) in candidate_dark and (nx, ny) not in visited:
                    visited.add((nx, ny))
                    queue.append((nx, ny))
        if len(comp) >= 4:  # ignore single-pixel quantum speckle noise
            components.append(comp)

    if not components:
        result = {
            "image_path": str(img_path),
            "plane": plane,
            "voxel_spacing_mm": voxel_spacing_mm,
            "defect_detected": False,
            "width_mm": 0.0,
            "height_mm": 0.0,
            "max_diameter_mm": 0.0,
            "morphology": "Intact Tympanic Plate",
            "arthroscopy_risk": False,
        }
        return result

    # Select largest radiolucent dehiscence component
    largest = max(components, key=len)
    xs = [p[0] for p in largest]
    ys = [p[1] for p in largest]
    dx0, dx1 = min(xs), max(xs)
    dy0, dy1 = min(ys), max(ys)

    width_px = dx1 - dx0 + 1
    height_px = dy1 - dy0 + 1
    width_mm = round(width_px * voxel_spacing_mm, 3)
    height_mm = round(height_px * voxel_spacing_mm, 3)
    max_diameter_mm = round(max(width_mm, height_mm), 3)
    area_mm2 = round(len(largest) * (voxel_spacing_mm ** 2), 3)

    aspect = max(width_px, height_px) / max(1, min(width_px, height_px))
    if 1.15 <= aspect <= 2.8:
        morphology = "Ovoid"
    elif aspect < 1.15:
        morphology = "Round"
    else:
        morphology = "Elongated / Irregular"

    detected = max_diameter_mm > PROTOCOL_CRITERIA["min_defect_diameter_mm"]
    arthroscopy_risk = max_diameter_mm >= PROTOCOL_CRITERIA["arthroscope_risk_threshold_mm"]

    annotated_path_str = None
    if annotated_output_path is not None:
        rgb = gray.convert("RGB")
        draw = ImageDraw.Draw(rgb)
        draw.rectangle([bx0, by0, bx1, by1], outline=(56, 189, 248), width=1)
        draw.rectangle([dx0 - 1, dy0 - 1, dx1 + 1, dy1 + 1], outline=(239, 68, 68), width=2)
        out_p = Path(annotated_output_path)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        rgb.save(out_p)
        annotated_path_str = str(out_p)

    return {
        "image_path": str(img_path),
        "plane": plane,
        "voxel_spacing_mm": voxel_spacing_mm,
        "defect_detected": detected,
        "defect_bbox_px": [dx0, dy0, dx1, dy1],
        "width_mm": width_mm,
        "height_mm": height_mm,
        "max_diameter_mm": max_diameter_mm,
        "area_mm2": area_mm2,
        "morphology": morphology,
        "arthroscopy_risk": arthroscopy_risk,
        "annotated_image": annotated_path_str,
    }
