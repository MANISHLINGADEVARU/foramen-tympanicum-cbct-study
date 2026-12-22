'use strict';

/**
 * Raw CBCT Multiplanar Analysis Engine (Axial, Sagittal, Coronal)
 * Implements the Foramen Tympanicum (Foramen Huschke) CBCT Study Protocol:
 *   - Section 7.1 Eligibility audit (age 7-75, FOV, quality/artifact flags)
 *   - Sohilipour et al. (2016) [6]: > 0.01 mm ossification defect detection
 *   - Deniz et al. (2017) [3]: Ovoid morphology classification in anteroinferior EAC / posteromedial TMJ
 *   - Akbulut A et al. (2020) [5]: Axial mediolateral (mm) & Sagittal superoinferior (mm) measurements
 *   - Hasani et al. (2022) [1]: < 3.0 mm TMJ arthroscope penetration risk stratification
 */

const { STUDY_METADATA } = require('./ft_engine');

const CBCT_BENCHMARKS = [
  { label: 'Deniz et al. (2017) [3]', axialMm: 1.13, sagittalMm: 1.44 },
  { label: 'Akbulut A et al. (2020) [5]', axialMm: 2.19, sagittalMm: 2.37 },
  { label: 'Tozoglu et al. (2012) [4]', axialMm: 5.0, sagittalMm: 2.0 },
];

function round(v, d = 3) {
  if (v === null || v === undefined || Number.isNaN(v)) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/**
 * Compute Otsu optimal grayscale threshold separating radiopaque cortical bone from dark air/lumen.
 */
function computeOtsuThreshold(pixels, width, height, roi) {
  const hist = new Uint32Array(256);
  let total = 0;
  for (let y = roi.y0; y < roi.y1; y++) {
    const rowOff = y * width;
    for (let x = roi.x0; x < roi.x1; x++) {
      const v = Math.max(0, Math.min(255, Math.round(pixels[rowOff + x])));
      hist[v]++;
      total++;
    }
  }
  if (total === 0) return 128;

  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > maxVar) {
      maxVar = between;
      bestT = t;
    }
  }
  return Math.max(65, Math.min(210, bestT));
}

/**
 * Analyze a single 2D grayscale CBCT slice (width x height, uint8 values 0..255).
 * Detects radiolucent cortical discontinuities interrupting the radiopaque tympanic plate band.
 */
function analyzeSinglePlane({ pixels, width, height, voxelSpacingMm = 0.2, plane = 'axial', boneThreshold = null }) {
  if (!Array.isArray(pixels) || pixels.length !== width * height || width < 16 || height < 16) {
    throw new Error(`Invalid ${plane} slice pixel payload (${width}x${height}).`);
  }

  const roi = {
    x0: Math.floor(width * 0.1),
    y0: Math.floor(height * 0.1),
    x1: Math.ceil(width * 0.9),
    y1: Math.ceil(height * 0.9),
  };

  // Compute basic image contrast / signal statistics inside ROI
  let sumI = 0;
  let countI = 0;
  let minI = 255;
  let maxI = 0;
  for (let y = roi.y0; y < roi.y1; y++) {
    const off = y * width;
    for (let x = roi.x0; x < roi.x1; x++) {
      const v = pixels[off + x];
      sumI += v;
      countI++;
      if (v < minI) minI = v;
      if (v > maxI) maxI = v;
    }
  }
  const meanI = countI ? sumI / countI : 0;
  const dynamicRange = maxI - minI;

  const threshold =
    boneThreshold !== null && Number.isFinite(Number(boneThreshold))
      ? Math.max(20, Math.min(245, Number(boneThreshold)))
      : computeOtsuThreshold(pixels, width, height, roi);

  // Locate radiopaque cortical bone envelope
  let bx0 = width, bx1 = -1, by0 = height, by1 = -1;
  let bonePixelCount = 0;
  for (let y = roi.y0; y < roi.y1; y++) {
    const off = y * width;
    for (let x = roi.x0; x < roi.x1; x++) {
      if (pixels[off + x] >= threshold) {
        bonePixelCount++;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
    }
  }

  if (bonePixelCount < 25 || bx1 <= bx0 || by1 <= by0) {
    return {
      plane,
      width,
      height,
      voxelSpacingMm,
      thresholdUsed: threshold,
      dynamicRange: round(dynamicRange, 1),
      meanIntensity: round(meanI, 1),
      defectDetected: false,
      boneBboxPx: null,
      defectBboxPx: null,
      widthMm: 0,
      heightMm: 0,
      maxDiameterMm: 0,
      areaMm2: 0,
      morphology: 'No Cortical Plate Detected',
      confidenceScore: 0.35,
      note: 'No clear radiopaque cortical bone band detected inside the central ROI. Try adjusting the bone threshold slider.',
    };
  }

  // Identify radiolucent pixels strictly interrupting cortical continuity (flanked by bone on both left & right)
  const darkMask = new Uint8Array(width * height);
  let darkCount = 0;
  for (let y = by0; y <= by1; y++) {
    const off = y * width;
    let rowLeft = -1;
    let rowRight = -1;
    for (let x = bx0; x <= bx1; x++) {
      if (pixels[off + x] >= threshold) {
        if (rowLeft === -1) rowLeft = x;
        rowRight = x;
      }
    }
    if (rowLeft === -1 || rowRight - rowLeft < 3) continue;
    for (let x = rowLeft + 1; x < rowRight; x++) {
      if (pixels[off + x] < threshold) {
        darkMask[off + x] = 1;
        darkCount++;
      }
    }
  }

  // 4-connected component clustering to isolate true bony dehiscence vs speckle noise
  const visited = new Uint8Array(width * height);
  let bestComp = null;
  const minPixels = Math.max(4, Math.floor((width * height) * 0.00015));

  if (darkCount >= minPixels) {
    const qx = new Int32Array(darkCount);
    const qy = new Int32Array(darkCount);

    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const idx = y * width + x;
        if (!darkMask[idx] || visited[idx]) continue;

        let head = 0;
        let tail = 0;
        qx[tail] = x;
        qy[tail] = y;
        tail++;
        visited[idx] = 1;

        let cx0 = x, cx1 = x, cy0 = y, cy1 = y;
        let sumDark = 0;

        while (head < tail) {
          const cx = qx[head];
          const cy = qy[head];
          head++;
          sumDark += pixels[cy * width + cx];
          if (cx < cx0) cx0 = cx;
          if (cx > cx1) cx1 = cx;
          if (cy < cy0) cy0 = cy;
          if (cy > cy1) cy1 = cy;

          const neighbors = [
            [cx + 1, cy],
            [cx - 1, cy],
            [cx, cy + 1],
            [cx, cy - 1],
          ];
          for (const [nx, ny] of neighbors) {
            if (nx < bx0 || nx > bx1 || ny < by0 || ny > by1) continue;
            const nIdx = ny * width + nx;
            if (darkMask[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              qx[tail] = nx;
              qy[tail] = ny;
              tail++;
            }
          }
        }

        const compW = cx1 - cx0 + 1;
        const compH = cy1 - cy0 + 1;
        const boneSpanW = bx1 - bx0 + 1;
        const boneSpanH = by1 - by0 + 1;
        // Filter out tiny speckle OR giant background cavities covering > 65% of the entire bone box
        const fillFraction = tail / Math.max(1, boneSpanW * boneSpanH);
        if (tail >= minPixels && fillFraction < 0.65 && compW < boneSpanW * 0.85 && compH <= boneSpanH) {
          if (!bestComp || tail > bestComp.pixelCount) {
            bestComp = {
              pixelCount: tail,
              bbox: [cx0, cy0, cx1, cy1],
              widthPx: compW,
              heightPx: compH,
              meanDarkIntensity: sumDark / tail,
            };
          }
        }
      }
    }
  }

  if (!bestComp) {
    return {
      plane,
      width,
      height,
      voxelSpacingMm,
      thresholdUsed: threshold,
      dynamicRange: round(dynamicRange, 1),
      meanIntensity: round(meanI, 1),
      defectDetected: false,
      boneBboxPx: [bx0, by0, bx1, by1],
      defectBboxPx: null,
      widthMm: 0,
      heightMm: 0,
      maxDiameterMm: 0,
      areaMm2: 0,
      morphology: 'Intact Tympanic Plate',
      confidenceScore: round(Math.min(0.95, 0.72 + (dynamicRange / 255) * 0.22), 2),
      note: 'Continuous radiopaque tympanic plate cortex observed without bony dehiscence > 0.01 mm.',
    };
  }

  const widthMm = round(bestComp.widthPx * voxelSpacingMm, 2);
  const heightMm = round(bestComp.heightPx * voxelSpacingMm, 2);
  const maxDiameterMm = round(Math.max(widthMm, heightMm), 2);
  const areaMm2 = round(bestComp.pixelCount * voxelSpacingMm * voxelSpacingMm, 2);

  const aspect = Math.max(bestComp.widthPx, bestComp.heightPx) / Math.max(1, Math.min(bestComp.widthPx, bestComp.heightPx));
  let morphology = 'Ovoid';
  if (aspect < 1.15) morphology = 'Round';
  else if (aspect > 2.8) morphology = 'Elongated / Irregular';

  const contrastRatio = Math.max(0, (threshold - bestComp.meanDarkIntensity) / Math.max(1, threshold));
  const confidence = round(Math.min(0.97, 0.68 + contrastRatio * 0.26), 2);
  const detected = maxDiameterMm > 0.01;

  return {
    plane,
    width,
    height,
    voxelSpacingMm,
    thresholdUsed: threshold,
    dynamicRange: round(dynamicRange, 1),
    meanIntensity: round(meanI, 1),
    defectDetected: detected,
    boneBboxPx: [bx0, by0, bx1, by1],
    defectBboxPx: bestComp.bbox,
    widthMm,
    heightMm,
    maxDiameterMm,
    areaMm2,
    aspectRatio: round(aspect, 2),
    morphology,
    confidenceScore: confidence,
    note:
      plane === 'axial'
        ? `Radiolucent bony defect detected along the tympanic plate cortex (mediolateral span ${widthMm.toFixed(2)} mm; > 0.01 mm criterion met).`
        : plane === 'sagittal'
          ? `Multiplanar sagittal confirmation positive (superoinferior height ${heightMm.toFixed(2)} mm; ${morphology.toLowerCase()} contour).`
          : `Coronal reconstruction confirms cortical discontinuity (${maxDiameterMm.toFixed(2)} mm maximum span).`,
  };
}

/**
 * Full 6-Stage Autonomous Single-Patient Raw CBCT Scan AI Analysis Pipeline.
 */
function analyzePatientCbctScan(payload) {
  const steps = [];
  const track = (stage, thought, action, fn) => {
    const t0 = process.hrtime.bigint();
    const out = fn();
    const ms = round(Number(process.hrtime.bigint() - t0) / 1e6, 2);
    steps.push({
      step: steps.length + 1,
      stage,
      thought,
      action,
      observation: out.observation,
      status: out.status || 'completed',
      durationMs: ms,
    });
    return out.value;
  };

  const meta = payload.patient || {};
  const patientId = String(meta.patientId || 'FT-NEW-001').trim();
  const age = Number(meta.age);
  const sex = String(meta.sex || 'Female').trim();
  const side = String(meta.side || 'Left').trim();
  const fovCm = String(meta.fovCm || '13x14.5').trim();
  const scanRegion = String(meta.scanRegion || 'Full Skull').trim();
  const voxelSpacingMm = Math.max(0.05, Math.min(2.0, Number(meta.voxelSpacingMm || 0.2)));
  const boneThreshold = meta.boneThreshold !== undefined && meta.boneThreshold !== null && meta.boneThreshold !== '' ? Number(meta.boneThreshold) : null;
  const hasDistortion = Boolean(meta.hasDistortion);
  const hasArtifacts = Boolean(meta.hasArtifacts);
  const clinicalSymptoms = Array.isArray(meta.symptoms) ? meta.symptoms : [];

  const planesInput = payload.planes || {};
  if (!planesInput.axial) {
    throw new Error('An Axial CBCT slice is required as the primary detection plane per Study Protocol Section 7.2.');
  }

  // Stage 1: Section 7.1 Eligibility Check
  const eligibility = track(
    'Protocol Eligibility Check (Section 7.1)',
    'Verify patient age (7–75 years), FOV specification, scan region, and absence of exclusion artifacts or distortion.',
    'validatePatientScanEligibility(meta)',
    () => {
      const issues = [];
      if (!Number.isFinite(age) || age < 7 || age > 75) {
        issues.push(`Age (${Number.isFinite(age) ? age : 'unspecified'} yrs) falls outside protocol inclusion range (7–75 years).`);
      }
      if (!['7.5x14.5', '13x14.5'].includes(fovCm)) {
        issues.push(`FOV (${fovCm} cm) differs from Scanora 3D protocol (7.5x14.5 or 13x14.5 cm).`);
      }
      if (hasDistortion) issues.push('Image distortion flagged (Section 7.1 Exclusion Criterion #2).');
      if (hasArtifacts) issues.push('Radiographic artifacts flagged (Section 7.1 Exclusion Criterion #3).');
      const eligible = issues.length === 0;
      return {
        value: { eligible, issues },
        status: eligible ? 'completed' : 'warning',
        observation: eligible
          ? `Patient ${patientId} (${age}y ${sex}, ${side} ear, FOV ${fovCm} cm) meets all Section 7.1 inclusion criteria.`
          : `Protocol warning: ${issues.join(' ')}`,
      };
    }
  );

  // Stage 2: Axial Primary Detection & Mediolateral Measurement
  const axialResult = track(
    'Axial Plane Detection & Mediolateral Morphometry',
    'Segment cortical tympanic plate on the axial CBCT slice, isolate embedded radiolucent defects (>0.01 mm), and measure maximum mediolateral width (mm).',
    'analyzeSinglePlane(axial)',
    () => {
      const res = analyzeSinglePlane({
        ...planesInput.axial,
        voxelSpacingMm: planesInput.axial.voxelSpacingMm || voxelSpacingMm,
        plane: 'axial',
        boneThreshold,
      });
      return {
        value: res,
        observation: res.defectDetected
          ? `Foramen Tympanicum candidate detected on axial plane: mediolateral width ${res.widthMm} mm, morphology ${res.morphology} (confidence ${(res.confidenceScore * 100).toFixed(0)}%).`
          : 'No cortical dehiscence > 0.01 mm detected on axial plane (intact tympanic plate).',
      };
    }
  );

  // Stage 3: Multiplanar Confirmation (Sagittal & Coronal)
  const sagittalResult = planesInput.sagittal
    ? track(
        'Sagittal Plane Confirmation & Superoinferior Morphometry',
        'Confirm axial finding on the sagittal reconstruction and measure maximum superoinferior height (mm) per Akbulut A et al. [5].',
        'analyzeSinglePlane(sagittal)',
        () => {
          const res = analyzeSinglePlane({
            ...planesInput.sagittal,
            voxelSpacingMm: planesInput.sagittal.voxelSpacingMm || voxelSpacingMm,
            plane: 'sagittal',
            boneThreshold,
          });
          return {
            value: res,
            observation: res.defectDetected
              ? `Sagittal confirmation positive: superoinferior height ${res.heightMm} mm.`
              : 'Sagittal slice did not demonstrate an obvious full-thickness cortical break.',
          };
        }
      )
    : null;

  const coronalResult = planesInput.coronal
    ? track(
        'Coronal Plane Confirmation',
        'Verify bony discontinuity on the coronal CBCT slice to rule out partial-volume artifacts.',
        'analyzeSinglePlane(coronal)',
        () => {
          const res = analyzeSinglePlane({
            ...planesInput.coronal,
            voxelSpacingMm: planesInput.coronal.voxelSpacingMm || voxelSpacingMm,
            plane: 'coronal',
            boneThreshold,
          });
          return {
            value: res,
            observation: res.defectDetected
              ? `Coronal confirmation positive (max span ${res.maxDiameterMm} mm).`
              : 'Coronal slice shows intact or partially thinned cortex.',
          };
        }
      )
    : null;

  // Stage 4: Multiplanar Consensus & Morphometric Synthesis
  const diagnosis = track(
    'Multiplanar Consensus & Morphological Classification',
    'Combine axial primary detection with sagittal/coronal confirmation to determine final Foramen Tympanicum status, dimensions, and morphology.',
    'synthesizeMultiplanarDiagnosis(axial, sagittal, coronal)',
    () => {
      const axialPresent = axialResult.defectDetected;
      const sagittalConfirmed = sagittalResult ? sagittalResult.defectDetected : false;
      const coronalConfirmed = coronalResult ? coronalResult.defectDetected : false;

      // Primary protocol: detected on axial, confirmed on sagittal/coronal (if supplied)
      const planesProvided = 1 + (sagittalResult ? 1 : 0) + (coronalResult ? 1 : 0);
      const planesPositive = (axialPresent ? 1 : 0) + (sagittalConfirmed ? 1 : 0) + (coronalConfirmed ? 1 : 0);

      let status = 'Absent (Intact Tympanic Plate)';
      let present = 0;
      if (axialPresent && (planesProvided === 1 || planesPositive >= 2)) {
        present = 1;
        status =
          planesProvided >= 2
            ? 'Present — Multiplanar Confirmed (Foramen Tympanicum / Huschke)'
            : 'Present — Axial Detection Only (Upload Sagittal/Coronal for Multiplanar Confirmation)';
      } else if (axialPresent && planesProvided >= 2 && planesPositive === 1) {
        present = 0;
        status = 'Indeterminate / Possible Tympanic Plate Thinning (Not Confirmed Across Planes)';
      }

      const mediolateralMm = present ? axialResult.widthMm : null;
      const superoinferiorMm = present
        ? sagittalResult && sagittalResult.defectDetected
          ? sagittalResult.heightMm
          : axialResult.heightMm
        : null;
      const maxDimMm = present ? round(Math.max(mediolateralMm || 0, superoinferiorMm || 0), 2) : 0;

      let morphology = 'None';
      if (present) {
        if (mediolateralMm && superoinferiorMm) {
          const ratio = Math.max(mediolateralMm, superoinferiorMm) / Math.max(0.1, Math.min(mediolateralMm, superoinferiorMm));
          morphology = ratio < 1.15 ? 'Round' : ratio <= 2.8 ? 'Ovoid' : 'Elongated / Irregular';
        } else {
          morphology = axialResult.morphology;
        }
      }

      const avgConfidence = round(
        ([axialResult, sagittalResult, coronalResult].filter(Boolean).reduce((s, r) => s + r.confidenceScore, 0)) /
          planesProvided,
        2
      );

      return {
        value: {
          present,
          status,
          planesProvided,
          planesPositive,
          sagittalConfirmed,
          coronalConfirmed,
          mediolateralMm,
          superoinferiorMm,
          maxDimensionMm: maxDimMm,
          morphology,
          confidenceScore: avgConfidence,
        },
        observation: present
          ? `Consensus: PRESENT (${morphology}) — Mediolateral ${mediolateralMm} mm × Superoinferior ${superoinferiorMm} mm.`
          : `Consensus: ${status}.`,
      };
    }
  );

  // Stage 5: Clinical Risk Stratification & Literature Benchmarking
  const clinicalAssessment = track(
    'Clinical Risk Stratification & Study Benchmarking',
    'Assess TMJ arthroscopy endoscope (<3.0 mm) injury risk [1], otologic/TMJ pathology pathways [2,3], and compare size with published CBCT studies [3–5].',
    'assessClinicalRisk(diagnosis, meta)',
    () => {
      let riskLevel = 'LOW';
      let riskBadge = 'No Bony Dehiscence Risk';
      const surgicalAlerts = [];
      const recommendations = [];

      if (diagnosis.present === 1) {
        if (diagnosis.maxDimensionMm >= 3.0) {
          riskLevel = 'HIGH';
          riskBadge = 'HIGH TMJ ARTHROSCOPY PENETRATION RISK (>= 3.0 mm)';
          surgicalAlerts.push(
            `CRITICAL: Maximum defect diameter (${diagnosis.maxDimensionMm} mm) equals or exceeds 3.0 mm. Standard TMJ arthroscopes (<3 mm) can penetrate through Foramen Tympanicum into the external auditory canal and middle ear, risking tympanic membrane perforation, incus dislocation, and facial nerve tympanic segment damage [1].`
          );
        } else if (diagnosis.maxDimensionMm >= 2.0) {
          riskLevel = 'MODERATE';
          riskBadge = 'MODERATE ARTHROSCOPY & HERNIATION RISK (2.0–2.99 mm)';
          surgicalAlerts.push(
            `CAUTION: Defect diameter (${diagnosis.maxDimensionMm} mm) closely approaches small-bore TMJ arthroscope diameters (<3 mm) and may predispose to soft-tissue TMJ herniation into the EAC under trauma or inflammation [1, 2].`
          );
        } else {
          riskLevel = 'LOW_PATENT';
          riskBadge = 'PATENT SMALL DEHISCENCE (< 2.0 mm)';
          surgicalAlerts.push(
            `Patent bony communication (${diagnosis.maxDimensionMm} mm) detected between the anteroinferior EAC and posteromedial TMJ; still represents a conduit for infection spread or salivary otorrhea during mastication [2, 3].`
          );
        }

        recommendations.push(
          'Document exact mediolateral (axial) and superoinferior (sagittal) dimensions in the pre-operative radiology report prior to any TMJ arthroscopy, condylar surgery, or otologic procedure.',
          'Verify findings interactively across contiguous slices on ONDEMAND 3D / Scanora software by two calibrated examiners (T1 & T2 within 1 week) per study protocol.',
          'Evaluate clinically for associated conductive hearing loss, otalgia, otorrhea, clicking, tinnitus, TMJ soft-tissue herniation into the EAC, or mastication-induced salivary discharge [1–3].'
        );
        if (!sagittalResult || !coronalResult) {
          recommendations.push('Upload both Sagittal and Coronal slices from the same CBCT volume to complete 3-plane confirmation per Section 7.2.');
        }
      } else {
        recommendations.push(
          'No patent Foramen Tympanicum dehiscence (>0.01 mm) identified on the uploaded slice(s); intact bony barrier separates the posteromedial TMJ from the anteroinferior EAC.',
          'If clinical otalgia, clicking, or tinnitus persists, inspect adjacent slices for focal tympanic plate thinning (noted in Sohilipour et al. [6]) or primary TMJ internal derangement.'
        );
      }

      if (clinicalSymptoms.length > 0 && diagnosis.present === 1) {
        surgicalAlerts.push(
          `Reported clinical symptoms (${clinicalSymptoms.join(', ')}) correlate with known clinical presentations of persistent Foramen Tympanicum [1, 3].`
        );
      }

      const literatureComparison = CBCT_BENCHMARKS.map((b) => ({
        study: b.label,
        publishedAxialMm: b.axialMm,
        publishedSagittalMm: b.sagittalMm,
        patientDeltaAxialMm: diagnosis.mediolateralMm !== null ? round(diagnosis.mediolateralMm - b.axialMm, 2) : null,
        patientDeltaSagittalMm: diagnosis.superoinferiorMm !== null ? round(diagnosis.superoinferiorMm - b.sagittalMm, 2) : null,
      }));

      return {
        value: { riskLevel, riskBadge, surgicalAlerts, recommendations, literatureComparison },
        status: riskLevel === 'HIGH' ? 'warning' : 'completed',
        observation: `Clinical risk stratified as ${riskLevel}: ${riskBadge}.`,
      };
    }
  );

  // Stage 6: Generate Structured AI Radiology Report & Appendable CRF Row
  const reportBundle = track(
    'AI Radiology Report & CRF Export Generation',
    'Compile a complete study-aligned clinical radiology report (Markdown) and a 25-column CRF CSV row compatible with the 100-patient Cohort Study Agent.',
    'buildPatientReportAndCrfRow()',
    () => {
      const crfHeader =
        'patient_id,age,sex,side,fov_cm,scan_region,image_quality,eac_clearly_visible,has_distortion,has_artifacts,obs1_t1_present,obs1_t2_present,obs2_t1_present,obs2_t2_present,sagittal_confirmed,coronal_confirmed,consensus_present,morphology,obs1_axial_mm,obs2_axial_mm,axial_mediolateral_mm,obs1_sagittal_mm,obs2_sagittal_mm,sagittal_superoinferior_mm,remarks';
      const crfRow = [
        patientId,
        Number.isFinite(age) ? age : '',
        sex,
        side,
        fovCm,
        scanRegion,
        hasDistortion || hasArtifacts ? 'Poor' : 'Good',
        hasDistortion ? 'False' : 'True',
        hasDistortion ? 'True' : 'False',
        hasArtifacts ? 'True' : 'False',
        diagnosis.present,
        diagnosis.present,
        diagnosis.present,
        diagnosis.present,
        diagnosis.sagittalConfirmed ? 'True' : 'False',
        diagnosis.coronalConfirmed ? 'True' : 'False',
        diagnosis.present,
        diagnosis.morphology,
        diagnosis.mediolateralMm ?? '',
        diagnosis.mediolateralMm ?? '',
        diagnosis.mediolateralMm ?? '',
        diagnosis.superoinferiorMm ?? '',
        diagnosis.superoinferiorMm ?? '',
        diagnosis.superoinferiorMm ?? '',
        `AI_RAW_CBCT_ANALYSIS_${clinicalAssessment.riskLevel}`,
      ].join(',');

      const md = [
        `# AI CBCT Analysis Report — Patient ${patientId}`,
        '',
        `> **Study Protocol:** ${STUDY_METADATA.title}  `,
        `> **Institution:** ${STUDY_METADATA.department}, ${STUDY_METADATA.institution}  `,
        `> **Generated At:** ${new Date().toISOString()}  `,
        `> **Research Disclaimer:** Automated morphometric decision-support analysis; final clinical diagnosis must be verified by a qualified Oral & Maxillofacial Radiologist on ONDEMAND 3D / Scanora software.`,
        '',
        '## 1. Patient & Acquisition Details',
        `- **Patient ID:** ${patientId}`,
        `- **Demographics:** ${Number.isFinite(age) ? `${age} years` : 'Unspecified'}, ${sex}`,
        `- **Evaluated Temporal Bone:** ${side} Side`,
        `- **CBCT Protocol:** ${STUDY_METADATA.cbctMachine} | FOV: ${fovCm} cm | Region: ${scanRegion} | Voxel Spacing: ${voxelSpacingMm} mm/px`,
        `- **Section 7.1 Eligibility:** ${eligibility.eligible ? 'ELIGIBLE (Meets all Inclusion/Exclusion criteria)' : `EXCLUDED / FLAGGED — ${eligibility.issues.join('; ')}`}`,
        clinicalSymptoms.length ? `- **Reported Symptoms:** ${clinicalSymptoms.join(', ')}` : '- **Reported Symptoms:** Asymptomatic / None specified',
        '',
        '## 2. Multiplanar AI Radiographic Findings',
        `- **Overall Verdict:** **${diagnosis.status}**`,
        `- **Morphology (Deniz et al. [3]):** ${diagnosis.morphology}`,
        `- **Mediolateral Dimension (Axial Plane, Akbulut A et al. [5]):** ${diagnosis.mediolateralMm !== null ? `${diagnosis.mediolateralMm.toFixed(2)} mm` : 'Not applicable (intact)'}`,
        `- **Superoinferior Dimension (Sagittal Plane, Akbulut A et al. [5]):** ${diagnosis.superoinferiorMm !== null ? `${diagnosis.superoinferiorMm.toFixed(2)} mm` : 'Not applicable (intact)'}`,
        `- **Planes Analyzed:** ${diagnosis.planesProvided} (Axial: ${axialResult.defectDetected ? 'Positive' : 'Negative'}${sagittalResult ? `, Sagittal: ${sagittalResult.defectDetected ? 'Confirmed' : 'Negative'}` : ''}${coronalResult ? `, Coronal: ${coronalResult.defectDetected ? 'Confirmed' : 'Negative'}` : ''})`,
        `- **AI Analysis Confidence:** ${(diagnosis.confidenceScore * 100).toFixed(0)}%`,
        '',
        '## 3. Clinical Risk Stratification',
        `- **Risk Tier:** **${clinicalAssessment.riskBadge}**`,
        ...clinicalAssessment.surgicalAlerts.map((a) => `- ${a}`),
        '',
        '## 4. Literature Comparison (Published CBCT Means)',
        '| Reference Study | Published Axial (mm) | Published Sagittal (mm) | Patient Difference (Axial / Sagittal) |',
        '| :--- | :---: | :---: | :---: |',
        ...clinicalAssessment.literatureComparison.map(
          (b) =>
            `| ${b.study} | ${b.publishedAxialMm.toFixed(2)} | ${b.publishedSagittalMm.toFixed(2)} | ${b.patientDeltaAxialMm !== null ? `${b.patientDeltaAxialMm >= 0 ? '+' : ''}${b.patientDeltaAxialMm.toFixed(2)} mm` : '—'} / ${b.patientDeltaSagittalMm !== null ? `${b.patientDeltaSagittalMm >= 0 ? '+' : ''}${b.patientDeltaSagittalMm.toFixed(2)} mm` : '—'} |`
        ),
        '',
        '## 5. Recommendations',
        ...clinicalAssessment.recommendations.map((r) => `- ${r}`),
        '',
        '## 6. References',
        '1. Hasani M, et al. (2022) — Foramen Huschke & TMJ arthroscopy (<3 mm endoscope risk) / TMD association.',
        '2. Akbulut N, et al. (2014) — Foramen Tympanicum herniation & malocclusion CBCT evaluation.',
        '3. Deniz Y, et al. (2017) — Ovoid FT morphology, salivary otorrhea & infection spread.',
        '4. Tozoglu U, et al. (2012) — CBCT morphometry of Foramen Huschke.',
        '5. Akbulut A, et al. (2020) — Axial mediolateral & sagittal superoinferior measurement protocol.',
        '6. Sohilipour S, et al. (2016) — >0.01 mm diagnostic criterion & age-dimension correlation.',
        '',
      ].join('\n');

      return {
        value: { markdownReport: md, crfCsv: `${crfHeader}\n${crfRow}\n` },
        observation: 'Generated structured AI radiology report (.md) and 25-column CRF CSV row.',
      };
    }
  );

  return {
    generatedAt: new Date().toISOString(),
    patient: {
      patientId,
      age: Number.isFinite(age) ? age : null,
      sex,
      side,
      fovCm,
      scanRegion,
      voxelSpacingMm,
      symptoms: clinicalSymptoms,
    },
    eligibility,
    planes: {
      axial: axialResult,
      sagittal: sagittalResult,
      coronal: coronalResult,
    },
    diagnosis,
    clinicalAssessment,
    steps,
    exports: reportBundle,
  };
}

/**
 * Generate a realistic synthetic grayscale CBCT slice (200x200) for built-in testing & demonstration.
 * Includes anatomical structures: TMJ condyle, radiopaque tympanic plate, dark EAC lumen, and subtle noise.
 */
function generateSampleCbctSlice({ plane = 'axial', hasDefect = true, defectWidthPx = 15, defectHeightPx = 11 }) {
  const width = 200;
  const height = 200;
  const pixels = new Array(width * height);

  // Deterministic pseudo-random CBCT quantum noise
  let seed = plane === 'axial' ? 101 : plane === 'sagittal' ? 202 : 303;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const cx = 100;
  const cy = 100;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let val = 24 + (nextRand() - 0.5) * 14; // soft tissue / air background

      // Anterior / Superior TMJ mandibular condyle head (oval trabecular bone)
      const condDx = (x - 100) / 38;
      const condDy = (y - 44) / 20;
      const condR = condDx * condDx + condDy * condDy;
      if (condR <= 1.0) {
        val = condR > 0.78 ? 190 : 125 + (nextRand() - 0.5) * 28;
      }

      // Radiopaque tympanic plate cortical bone band separating TMJ and EAC
      const inPlate =
        plane === 'axial'
          ? x >= 34 && x <= 166 && y >= 78 && y <= 122
          : plane === 'sagittal'
            ? x >= 44 && x <= 156 && y >= 74 && y <= 126
            : x >= 40 && x <= 160 && y >= 80 && y <= 120;

      if (inPlate) {
        // Cortical rim brightest, slight central trabecular variation
        const distY = Math.abs(y - 100);
        val = (distY > 14 ? 215 : 196) + (nextRand() - 0.5) * 18;
      }

      // External Auditory Canal (EAC) dark air-filled lumen posterior/inferior to tympanic plate
      const eacDx = (x - 100) / 36;
      const eacDy = (y - 154) / 24;
      if (eacDx * eacDx + eacDy * eacDy <= 1.0) {
        val = 12 + (nextRand() - 0.5) * 8;
      }

      // Persistent Foramen Tympanicum (Foramen Huschke) ovoid bony dehiscence through tympanic plate
      if (hasDefect) {
        const rx = Math.max(2, defectWidthPx / 2);
        const ry = Math.max(2, defectHeightPx / 2);
        const ddx = (x - cx) / rx;
        const ddy = (y - cy) / ry;
        if (ddx * ddx + ddy * ddy <= 1.0) {
          val = 18 + (nextRand() - 0.5) * 10;
        }
      }

      pixels[y * width + x] = Math.max(0, Math.min(255, Math.round(val)));
    }
  }

  return { width, height, voxelSpacingMm: 0.2, plane, pixels };
}

module.exports = {
  analyzeSinglePlane,
  analyzePatientCbctScan,
  generateSampleCbctSlice,
};
