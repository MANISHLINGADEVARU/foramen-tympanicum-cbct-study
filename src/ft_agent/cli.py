"""Command-line interface for the Foramen Tympanicum Autonomous Research Agent."""

import argparse
import json
import sys
from pathlib import Path
from typing import List, Optional

from .agent import ForamenTympanicumAutonomousAgent
from .cbct_analyzer import analyze_cbct_slice_image, generate_blank_crf_template


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="ft-agent",
        description=(
            "Autonomous AI Research Agent for the Foramen Tympanicum (Foramen Huschke) "
            "CBCT Study in the South Indian Population."
        ),
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--demo",
        action="store_true",
        help="Run the full autonomous study pipeline on a protocol-calibrated simulated 100-patient cohort.",
    )
    mode.add_argument(
        "--input",
        type=str,
        metavar="CSV_PATH",
        help="Run the autonomous study pipeline on your clinical Case Record Form (CRF) CSV file.",
    )
    mode.add_argument(
        "--generate-template",
        type=str,
        metavar="OUT_CSV",
        help="Generate a blank 100-patient (200 temporal bones) Scanora 3D CRF template CSV.",
    )
    mode.add_argument(
        "--analyze-slice",
        type=str,
        metavar="IMAGE_PATH",
        help="Analyze a 2D CBCT axial or sagittal slice image (PNG/TIFF/JPG) for tympanic plate dehiscence.",
    )

    parser.add_argument(
        "--output",
        type=str,
        default="outputs",
        help="Output directory for reports, SPSS CSV, SVG figures, and interactive HTML dashboard (default: outputs).",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Random seed for --demo simulated cohort (default: 42).",
    )
    parser.add_argument(
        "--save-demo-csv",
        type=str,
        default=None,
        help="Optional path to save the generated simulated cohort CSV during --demo.",
    )
    parser.add_argument(
        "--no-llm",
        action="store_true",
        help="Disable optional live Gemini/OpenAI API calls and run strictly offline.",
    )
    parser.add_argument(
        "--voxel-mm",
        type=float,
        default=0.2,
        help="Voxel spacing in millimeters for --analyze-slice (default: 0.2 mm).",
    )
    parser.add_argument(
        "--plane",
        type=str,
        choices=["axial", "sagittal"],
        default="axial",
        help="CBCT slice plane for --analyze-slice (default: axial).",
    )
    parser.add_argument(
        "--annotate-out",
        type=str,
        default=None,
        help="Optional output PNG path for annotated dehiscence bounding box in --analyze-slice.",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress step-by-step execution trace logs.",
    )
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.generate_template:
        out = generate_blank_crf_template(args.generate_template)
        print(f"Blank 100-patient (200 temporal bones) CRF template written to: {out}")
        return 0

    if args.analyze_slice:
        res = analyze_cbct_slice_image(
            image_path=args.analyze_slice,
            voxel_spacing_mm=args.voxel_mm,
            plane=args.plane,
            annotated_output_path=args.annotate_out,
        )
        print(json.dumps(res, indent=2))
        return 0

    agent = ForamenTympanicumAutonomousAgent(enable_llm=not args.no_llm, verbose=not args.quiet)
    result = agent.run(
        output_dir=Path(args.output),
        input_csv=None if args.demo else Path(args.input),
        demo_seed=args.seed,
        save_demo_csv_path=Path(args.save_demo_csv) if args.save_demo_csv else None,
    )
    if not args.quiet:
        print("\n=== Autonomous Study Deliverables ===")
        for key, val in result["deliverables"].items():
            if isinstance(val, dict):
                print(f"  {key}: {len(val)} SVG charts")
            else:
                print(f"  {key}: {val}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
