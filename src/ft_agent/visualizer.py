"""Stage 5: Publication-quality vector SVG scientific chart generator (zero external dependencies)."""

from html import escape
from pathlib import Path
from typing import Any, Dict, List, Tuple


def _svg_wrap(width: int, height: int, body: str, title: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img" aria-label="{escape(title)}">\n'
        f'  <style>\n'
        f'    text {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}\n'
        f'    .title {{ font-size: 15px; font-weight: 700; fill: #0f172a; }}\n'
        f'    .subtitle {{ font-size: 11px; fill: #475569; }}\n'
        f'    .axis-label {{ font-size: 11px; font-weight: 600; fill: #334155; }}\n'
        f'    .tick {{ font-size: 10px; fill: #64748b; }}\n'
        f'    .val {{ font-size: 10.5px; font-weight: 600; fill: #1e293b; }}\n'
        f'  </style>\n'
        f'  <rect x="0" y="0" width="{width}" height="{height}" rx="10" fill="#ffffff" stroke="#e2e8f0"/>\n'
        f'{body}\n'
        f'</svg>\n'
    )


def generate_prevalence_chart(stats: Dict[str, Any], out_path: Path) -> Path:
    """Figure 1: FT Prevalence by Sex, Laterality, and Age Group."""
    w, h = 760, 360
    prev = stats["prevalence"]
    bars: List[Tuple[str, float, str]] = [
        ("Overall\nPatients", prev["patient_prevalence_pct"], "#2563eb"),
        ("Temporal\nBones", prev["bone_prevalence_pct"], "#3b82f6"),
        ("Male", prev["male_prevalence_pct"], "#0284c7"),
        ("Female", prev["female_prevalence_pct"], "#db2777"),
        ("Right\nBones", prev["right_bones_pct"], "#0d9488"),
        ("Left\nBones", prev["left_bones_pct"], "#14b8a6"),
    ]
    for grp in prev["by_age_group"]:
        bars.append((grp["age_group"].replace(" ", "\n"), grp["prevalence_pct"], "#7c3aed"))

    max_val = max(30.0, max((v for _, v, _ in bars), default=25.0) * 1.25)
    pad_l, pad_r, pad_t, pad_b = 58, 24, 62, 62
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    parts = [
        f'  <text x="{pad_l}" y="28" class="title">Figure 1. Prevalence of Foramen Tympanicum Across Cohorts (%)</text>',
        f'  <text x="{pad_l}" y="45" class="subtitle">N = {stats["sample"]["n_patients"]} patients ({stats["sample"]["n_temporal_bones"]} temporal bones) | Unilateral R: {prev["unilateral_right"]}, Unilateral L: {prev["unilateral_left"]}, Bilateral: {prev["bilateral"]}</text>',
    ]

    # Grid lines
    for i in range(6):
        val = max_val * i / 5.0
        y = pad_t + plot_h - (val / max_val) * plot_h
        parts.append(f'  <line x1="{pad_l}" y1="{y:.1f}" x2="{w - pad_r}" y2="{y:.1f}" stroke="#e2e8f0" stroke-dasharray="3,3"/>')
        parts.append(f'  <text x="{pad_l - 8}" y="{y + 3.5:.1f}" text-anchor="end" class="tick">{val:.0f}%</text>')

    parts.append(f'  <line x1="{pad_l}" y1="{pad_t}" x2="{pad_l}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')
    parts.append(f'  <line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - pad_r}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')

    step = plot_w / max(1, len(bars))
    bar_w = min(46.0, step * 0.62)
    for idx, (label, val, color) in enumerate(bars):
        cx = pad_l + step * (idx + 0.5)
        bh = (val / max_val) * plot_h
        x = cx - bar_w / 2.0
        y = pad_t + plot_h - bh
        parts.append(f'  <rect x="{x:.1f}" y="{y:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="4" fill="{color}" opacity="0.9"/>')
        parts.append(f'  <text x="{cx:.1f}" y="{y - 6:.1f}" text-anchor="middle" class="val">{val:.1f}%</text>')
        for line_i, line in enumerate(label.split("\n")):
            parts.append(f'  <text x="{cx:.1f}" y="{pad_t + plot_h + 16 + line_i * 12:.1f}" text-anchor="middle" class="tick">{escape(line)}</text>')

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(_svg_wrap(w, h, "\n".join(parts), "Prevalence of Foramen Tympanicum"), encoding="utf-8")
    return out_path


def generate_dimensions_chart(stats: Dict[str, Any], out_path: Path) -> Path:
    """Figure 2: Axial (Mediolateral) and Sagittal (Superoinferior) Mean ± SD Dimensions (mm)."""
    w, h = 760, 360
    dims = stats["dimensions"]
    groups = [
        ("Overall", dims["axial_overall"], dims["sagittal_overall"]),
        ("Male", dims["axial_male"], dims["sagittal_male"]),
        ("Female", dims["axial_female"], dims["sagittal_female"]),
        ("Right Side", dims["axial_right"], dims["sagittal_right"]),
        ("Left Side", dims["axial_left"], dims["sagittal_left"]),
    ]

    max_y = 4.0
    for _, ax, sag in groups:
        for d in (ax, sag):
            if d["mean"] is not None:
                max_y = max(max_y, (d["mean"] + (d["sd"] or 0.0)) * 1.25)

    pad_l, pad_r, pad_t, pad_b = 58, 28, 66, 56
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    parts = [
        f'  <text x="{pad_l}" y="28" class="title">Figure 2. Foramen Tympanicum Dimensions (Mean ± SD, mm)</text>',
        f'  <text x="{pad_l}" y="45" class="subtitle">Axial (Mediolateral) vs Sagittal (Superoinferior) measurements | Dashed red line = 3.0 mm arthroscope risk threshold</text>',
        f'  <rect x="{w - 230}" y="18" width="12" height="12" rx="2" fill="#2563eb"/><text x="{w - 213}" y="28" class="tick">Axial (Mediolateral)</text>',
        f'  <rect x="{w - 230}" y="35" width="12" height="12" rx="2" fill="#f59e0b"/><text x="{w - 213}" y="45" class="tick">Sagittal (Superoinferior)</text>',
    ]

    for i in range(6):
        val = max_y * i / 5.0
        y = pad_t + plot_h - (val / max_y) * plot_h
        parts.append(f'  <line x1="{pad_l}" y1="{y:.1f}" x2="{w - pad_r}" y2="{y:.1f}" stroke="#e2e8f0" stroke-dasharray="3,3"/>')
        parts.append(f'  <text x="{pad_l - 8}" y="{y + 3.5:.1f}" text-anchor="end" class="tick">{val:.1f} mm</text>')

    # 3.0 mm arthroscope clinical threshold line
    y_thresh = pad_t + plot_h - (3.0 / max_y) * plot_h
    parts.append(f'  <line x1="{pad_l}" y1="{y_thresh:.1f}" x2="{w - pad_r}" y2="{y_thresh:.1f}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="6,4"/>')
    parts.append(f'  <text x="{w - pad_r - 4}" y="{y_thresh - 5:.1f}" text-anchor="end" style="font-size:10px;fill:#dc2626;font-weight:600;">3.0 mm Arthroscope Risk Line</text>')

    parts.append(f'  <line x1="{pad_l}" y1="{pad_t}" x2="{pad_l}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')
    parts.append(f'  <line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - pad_r}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')

    step = plot_w / len(groups)
    bw = 36.0
    for idx, (label, ax, sag) in enumerate(groups):
        gx = pad_l + step * (idx + 0.5)
        for offset, d, color in ((-bw * 0.58, ax, "#2563eb"), (bw * 0.58, sag, "#f59e0b")):
            mean = d["mean"] or 0.0
            sd = d["sd"] or 0.0
            bh = (mean / max_y) * plot_h
            cx = gx + offset
            x = cx - bw / 2.0
            y = pad_t + plot_h - bh
            parts.append(f'  <rect x="{x:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="3" fill="{color}" opacity="0.88"/>')
            if d["mean"] is not None:
                y_top = pad_t + plot_h - ((mean + sd) / max_y) * plot_h
                y_bot = pad_t + plot_h - (max(0.0, mean - sd) / max_y) * plot_h
                parts.append(f'  <line x1="{cx:.1f}" y1="{y_top:.1f}" x2="{cx:.1f}" y2="{y_bot:.1f}" stroke="#0f172a" stroke-width="1.4"/>')
                parts.append(f'  <line x1="{cx - 5:.1f}" y1="{y_top:.1f}" x2="{cx + 5:.1f}" y2="{y_top:.1f}" stroke="#0f172a" stroke-width="1.4"/>')
                parts.append(f'  <line x1="{cx - 5:.1f}" y1="{y_bot:.1f}" x2="{cx + 5:.1f}" y2="{y_bot:.1f}" stroke="#0f172a" stroke-width="1.4"/>')
                parts.append(f'  <text x="{cx:.1f}" y="{y_top - 5:.1f}" text-anchor="middle" class="val">{mean:.2f}</text>')
        parts.append(f'  <text x="{gx:.1f}" y="{pad_t + plot_h + 18:.1f}" text-anchor="middle" class="axis-label">{escape(label)}</text>')

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(_svg_wrap(w, h, "\n".join(parts), "Foramen Tympanicum Dimensions"), encoding="utf-8")
    return out_path


def generate_age_correlation_chart(stats: Dict[str, Any], out_path: Path) -> Path:
    """Figure 3: Scatter Plot & Linear Fit of Patient Age vs Axial Mediolateral Dimension."""
    w, h = 760, 360
    pts = stats["scatter_points"]
    corr = stats["inferential"]["corr_age_vs_axial"]

    pad_l, pad_r, pad_t, pad_b = 58, 30, 62, 54
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    min_x, max_x = 5.0, 80.0
    max_y = max(4.0, max((p["axial_mm"] for p in pts), default=3.5) * 1.18)

    def sx(age: float) -> float:
        return pad_l + ((age - min_x) / (max_x - min_x)) * plot_w

    def sy(mm: float) -> float:
        return pad_t + plot_h - (mm / max_y) * plot_h

    r_str = f"r = {corr['r']:.3f}, p = {corr['p_value']:.4f}" if corr["r"] is not None else "Insufficient points"
    parts = [
        f'  <text x="{pad_l}" y="28" class="title">Figure 3. Correlation Between Patient Age and Axial FT Diameter</text>',
        f'  <text x="{pad_l}" y="45" class="subtitle">Pearson {r_str} (n = {len(pts)} affected temporal bones) | Blue = Male, Pink = Female</text>',
    ]

    for age_tick in range(10, 81, 10):
        x = sx(age_tick)
        parts.append(f'  <line x1="{x:.1f}" y1="{pad_t}" x2="{x:.1f}" y2="{pad_t + plot_h}" stroke="#f1f5f9"/>')
        parts.append(f'  <text x="{x:.1f}" y="{pad_t + plot_h + 16:.1f}" text-anchor="middle" class="tick">{age_tick}</text>')

    for i in range(6):
        val = max_y * i / 5.0
        y = sy(val)
        parts.append(f'  <line x1="{pad_l}" y1="{y:.1f}" x2="{w - pad_r}" y2="{y:.1f}" stroke="#e2e8f0" stroke-dasharray="3,3"/>')
        parts.append(f'  <text x="{pad_l - 8}" y="{y + 3.5:.1f}" text-anchor="end" class="tick">{val:.1f} mm</text>')

    parts.append(f'  <line x1="{pad_l}" y1="{pad_t}" x2="{pad_l}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')
    parts.append(f'  <line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - pad_r}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')
    parts.append(f'  <text x="{pad_l + plot_w / 2:.1f}" y="{h - 14}" text-anchor="middle" class="axis-label">Patient Age (Years)</text>')

    # Linear regression trendline
    if len(pts) >= 2:
        xs = [float(p["age"]) for p in pts]
        ys = [float(p["axial_mm"]) for p in pts]
        mx = sum(xs) / len(xs)
        my = sum(ys) / len(ys)
        denom = sum((x - mx) ** 2 for x in xs)
        if denom > 1e-9:
            slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / denom
            intercept = my - slope * mx
            x1_age, x2_age = min(xs), max(xs)
            y1_mm = max(0.0, min(max_y, intercept + slope * x1_age))
            y2_mm = max(0.0, min(max_y, intercept + slope * x2_age))
            parts.append(
                f'  <line x1="{sx(x1_age):.1f}" y1="{sy(y1_mm):.1f}" x2="{sx(x2_age):.1f}" y2="{sy(y2_mm):.1f}" '
                f'stroke="#0f172a" stroke-width="2" stroke-dasharray="5,4"/>'
            )

    for p in pts:
        color = "#db2777" if p["sex"] == "Female" else "#0284c7"
        parts.append(
            f'  <circle cx="{sx(p["age"]):.1f}" cy="{sy(p["axial_mm"]):.1f}" r="5" '
            f'fill="{color}" fill-opacity="0.82" stroke="#ffffff" stroke-width="1.2"/>'
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(_svg_wrap(w, h, "\n".join(parts), "Age vs Axial FT Diameter"), encoding="utf-8")
    return out_path


def generate_literature_comparison_chart(stats: Dict[str, Any], out_path: Path) -> Path:
    """Figure 4: Horizontal Bar Comparison vs 6 Published CBCT Studies."""
    w, h = 760, 360
    lit = stats["literature_benchmark"]
    rows: List[Tuple[str, float, str]] = [
        (b["label"] + f" (n={b['patients']})", b["prevalence_pct"], "#64748b")
        for b in lit["benchmarks"]
    ]
    rows.append(
        (
            f"Current South Indian Study (n={stats['sample']['n_patients']})",
            lit["observed_patient_prevalence_pct"],
            "#2563eb",
        )
    )

    max_x = max(28.0, max(v for _, v, _ in rows) * 1.2)
    pad_l, pad_r, pad_t, pad_b = 250, 48, 60, 40
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    parts = [
        '  <text x="24" y="28" class="title">Figure 4. Comparison of Foramen Tympanicum Prevalence Across CBCT Studies</text>',
        f'  <text x="24" y="45" class="subtitle">Published literature range: {lit["literature_min_pct"]}% – {lit["literature_max_pct"]}% (Mean: {lit["literature_mean_pct"]}%) | Highlighted blue = Current Study</text>',
    ]

    for i in range(6):
        val = max_x * i / 5.0
        x = pad_l + (val / max_x) * plot_w
        parts.append(f'  <line x1="{x:.1f}" y1="{pad_t}" x2="{x:.1f}" y2="{pad_t + plot_h}" stroke="#e2e8f0" stroke-dasharray="3,3"/>')
        parts.append(f'  <text x="{x:.1f}" y="{pad_t + plot_h + 16:.1f}" text-anchor="middle" class="tick">{val:.0f}%</text>')

    parts.append(f'  <line x1="{pad_l}" y1="{pad_t}" x2="{pad_l}" y2="{pad_t + plot_h}" stroke="#94a3b8"/>')
    step = plot_h / len(rows)
    bar_h = min(24.0, step * 0.64)
    for idx, (label, val, color) in enumerate(rows):
        cy = pad_t + step * (idx + 0.5)
        bw = (val / max_x) * plot_w
        y = cy - bar_h / 2.0
        font_weight = "700" if color == "#2563eb" else "500"
        parts.append(f'  <text x="{pad_l - 10}" y="{cy + 4:.1f}" text-anchor="end" style="font-size:11px;font-weight:{font_weight};fill:#1e293b;">{escape(label)}</text>')
        parts.append(f'  <rect x="{pad_l}" y="{y:.1f}" width="{bw:.1f}" height="{bar_h:.1f}" rx="4" fill="{color}" opacity="0.92"/>')
        parts.append(f'  <text x="{pad_l + bw + 6:.1f}" y="{cy + 4:.1f}" class="val">{val:.1f}%</text>')

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(_svg_wrap(w, h, "\n".join(parts), "Literature Comparison"), encoding="utf-8")
    return out_path


def generate_all_figures(stats: Dict[str, Any], figures_dir: Path) -> Dict[str, str]:
    """Generate all 4 publication-grade SVG charts and return relative/absolute paths."""
    figures_dir.mkdir(parents=True, exist_ok=True)
    paths = {
        "fig1_prevalence": str(generate_prevalence_chart(stats, figures_dir / "fig1_prevalence_demographics.svg")),
        "fig2_dimensions": str(generate_dimensions_chart(stats, figures_dir / "fig2_dimensions_comparison.svg")),
        "fig3_correlation": str(generate_age_correlation_chart(stats, figures_dir / "fig3_age_dimension_correlation.svg")),
        "fig4_literature": str(generate_literature_comparison_chart(stats, figures_dir / "fig4_literature_comparison.svg")),
    }
    return paths
