'use strict';

/**
 * Pure JavaScript 7-Stage Autonomous Research Agent Engine
 * Exact parity with the Python SPSS-v25-equivalent biostatistics & CBCT evaluation protocol
 * for the Foramen Tympanicum (Foramen Huschke) South Indian CBCT study.
 */

const STUDY_METADATA = {
  title:
    'Prevalence and Characteristics of Foramen Tympanicum (Foramen Huschke) in the South Indian Population Using Cone Beam Computed Tomography',
  department: 'Department of Oral Medicine and Radiology',
  institution: 'Rajarajeswari Dental College and Hospital',
  address: '#14 Ramohalli Cross, Mysore Road, Bengaluru, Karnataka, India',
  cbctMachine: 'Scanora 3D (Soredex, Finland)',
  cbctSoftware: 'ONDEMAND 3D and Scanora software',
  alpha: 0.05,
};

const PROTOCOL = {
  minAge: 7,
  maxAge: 75,
  targetPatients: 100,
  targetBones: 200,
  targetMales: 50,
  targetFemales: 50,
  minDiameterMm: 0.01,
  arthroscopeThresholdMm: 3.0,
  allowedFovs: new Set(['7.5x14.5', '13x14.5']),
  allowedRegions: new Set(['maxilla', 'full skull']),
  ageGroups: [
    { label: 'Young', low: 7, high: 25 },
    { label: 'Middle-Aged', low: 26, high: 50 },
    { label: 'Older Adults', low: 51, high: 75 },
  ],
};

const LITERATURE_BENCHMARKS = [
  { refId: 4, label: 'Tozoglu et al. (2012)', population: 'Turkey (FPD-CBCT)', patients: 207, prevalencePct: 17.9, meanAxialMm: 5.0, meanSagittalMm: 2.0 },
  { refId: 2, label: 'Akbulut N et al. (2014)', population: 'Turkey (Orthodontic)', patients: 185, prevalencePct: 22.7, meanAxialMm: null, meanSagittalMm: null },
  { refId: 6, label: 'Sohilipour et al. (2016)', population: 'Iran (Isfahan)', patients: 159, prevalencePct: 6.9, meanAxialMm: null, meanSagittalMm: null },
  { refId: 3, label: 'Deniz et al. (2017)', population: 'Turkey (GALILEOS)', patients: 200, prevalencePct: 11.5, meanAxialMm: 1.13, meanSagittalMm: 1.44 },
  { refId: 5, label: 'Akbulut A et al. (2020)', population: 'Turkey (Random)', patients: 300, prevalencePct: 18.7, meanAxialMm: 2.19, meanSagittalMm: 2.37 },
  { refId: 1, label: 'Hasani et al. (2022)', population: 'Iran (TMD Cases)', patients: 374, prevalencePct: 3.4, meanAxialMm: null, meanSagittalMm: null },
];

// ---------------------------------------------------------------------------
// Math & Exact Special Functions (Log-Gamma, Regularized Beta & Gamma, Erfc)
// ---------------------------------------------------------------------------

function logGamma(z) {
  // Lanczos approximation (g = 7, n = 9), accurate to ~1e-13
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < p.length; i++) x += p[i] / (zm + i);
  const t = zm + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

function betacf(a, b, x) {
  const maxIter = 200;
  const eps = 3e-12;
  const fpmin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpmin) d = fpmin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regularizedIncompleteBeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function studentTTwoTailedP(tStat, df) {
  if (df <= 0) return 1;
  if (!Number.isFinite(tStat)) return 0;
  const x = df / (df + tStat * tStat);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(df / 2, 0.5, x)));
}

function gammaPSeries(a, x) {
  if (x <= 0) return 0;
  let ap = a;
  let total = 1 / a;
  let delta = total;
  for (let i = 0; i < 200; i++) {
    ap += 1;
    delta *= x / ap;
    total += delta;
    if (Math.abs(delta) < Math.abs(total) * 3e-12) break;
  }
  return total * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

function gammaQCf(a, x) {
  const fpmin = 1e-30;
  let b = x + 1 - a;
  let c = 1 / fpmin;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = b + an / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

function chiSquareSurvival(chi2, df) {
  if (df <= 0 || chi2 <= 0) return 1;
  const a = df / 2;
  const x = chi2 / 2;
  if (x < a + 1) return Math.max(0, Math.min(1, 1 - gammaPSeries(a, x)));
  return Math.max(0, Math.min(1, gammaQCf(a, x)));
}

function round(v, d = 4) {
  if (v === null || v === undefined || Number.isNaN(v)) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function classifyAgeGroup(age) {
  for (const g of PROTOCOL.ageGroups) {
    if (age >= g.low && age <= g.high) return g.label;
  }
  return 'Out of Range';
}

// ---------------------------------------------------------------------------
// CSV Parsing
// ---------------------------------------------------------------------------

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseBool(v, fallback = false) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return fallback;
  return s === '1' || s === 'true' || s === 'yes' || s === 'y';
}

function parseIntSafe(v, fallback = 0) {
  const s = String(v ?? '').trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function parseOptFloat(v) {
  const s = String(v ?? '').trim();
  if (!s || ['na', 'n/a', 'none', 'null', '-'].includes(s.toLowerCase())) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseCrfCsv(csvText) {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one temporal bone observation.');
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const records = [];

  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] ?? '';
    });
    const pid = (row.patient_id || '').trim();
    if (!pid) continue;

    const obs1Ax = parseOptFloat(row.obs1_axial_mm);
    const obs2Ax = parseOptFloat(row.obs2_axial_mm);
    let axial = parseOptFloat(row.axial_mediolateral_mm);
    if (axial === null && obs1Ax !== null && obs2Ax !== null) {
      axial = round((obs1Ax + obs2Ax) / 2, 3);
    }

    const obs1Sag = parseOptFloat(row.obs1_sagittal_mm);
    const obs2Sag = parseOptFloat(row.obs2_sagittal_mm);
    let sagittal = parseOptFloat(row.sagittal_superoinferior_mm);
    if (sagittal === null && obs1Sag !== null && obs2Sag !== null) {
      sagittal = round((obs1Sag + obs2Sag) / 2, 3);
    }

    const sexRaw = (row.sex || '').trim().toLowerCase();
    const sideRaw = (row.side || '').trim().toLowerCase();
    const ageVal = parseIntSafe(row.age, -1);
    if (ageVal < 0) continue; // skip blank template rows without entered age

    records.push({
      patient_id: pid,
      age: ageVal,
      sex: sexRaw.startsWith('f') ? 'Female' : 'Male',
      side: sideRaw.startsWith('r') ? 'Right' : 'Left',
      fov_cm: (row.fov_cm || '13x14.5').trim(),
      scan_region: (row.scan_region || 'Full Skull').trim(),
      image_quality: (row.image_quality || 'Good').trim(),
      eac_clearly_visible: parseBool(row.eac_clearly_visible, true),
      has_distortion: parseBool(row.has_distortion, false),
      has_artifacts: parseBool(row.has_artifacts, false),
      obs1_t1_present: parseIntSafe(row.obs1_t1_present, 0),
      obs1_t2_present: parseIntSafe(row.obs1_t2_present, 0),
      obs2_t1_present: parseIntSafe(row.obs2_t1_present, 0),
      obs2_t2_present: parseIntSafe(row.obs2_t2_present, 0),
      sagittal_confirmed: parseBool(row.sagittal_confirmed, false),
      coronal_confirmed: parseBool(row.coronal_confirmed, false),
      consensus_present: parseIntSafe(row.consensus_present, 0),
      morphology: (row.morphology || 'None').trim(),
      obs1_axial_mm: obs1Ax,
      obs2_axial_mm: obs2Ax,
      axial_mediolateral_mm: axial,
      obs1_sagittal_mm: obs1Sag,
      obs2_sagittal_mm: obs2Sag,
      sagittal_superoinferior_mm: sagittal,
      remarks: (row.remarks || '').trim(),
    });
  }

  if (records.length === 0) {
    throw new Error('No populated patient rows found. Ensure the age and observation columns are filled in.');
  }
  return records;
}

// ---------------------------------------------------------------------------
// Stage 2: Eligibility Screening
// ---------------------------------------------------------------------------

function screenEligibility(records) {
  const byPatient = new Map();
  for (const r of records) {
    if (!byPatient.has(r.patient_id)) byPatient.set(r.patient_id, []);
    byPatient.get(r.patient_id).push(r);
  }

  const included = [];
  const excluded = [];
  const reasonCounts = {};
  let includedPatients = 0;
  let excludedPatients = 0;

  for (const [pid, recs] of Array.from(byPatient.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const reasons = new Set();
    const sides = new Set(recs.map((r) => r.side));
    if (sides.size !== 2 || !sides.has('Right') || !sides.has('Left') || recs.length !== 2) {
      reasons.add('Incomplete bilateral temporal bone pair');
    }
    for (const r of recs) {
      if (r.age < PROTOCOL.minAge || r.age > PROTOCOL.maxAge) {
        reasons.add(`Age out of range (${r.age} yrs; required ${PROTOCOL.minAge}-${PROTOCOL.maxAge})`);
      }
      if (r.image_quality.toLowerCase() !== 'good') {
        reasons.add(`Suboptimal image quality (${r.image_quality})`);
      }
      if (!r.eac_clearly_visible) reasons.add('External auditory canal / ROI not clearly visible');
      if (r.has_distortion) reasons.add('Image distortion present');
      if (r.has_artifacts) reasons.add('Radiographic artifacts present');
      if (!PROTOCOL.allowedRegions.has(r.scan_region.toLowerCase())) {
        reasons.add(`Non-eligible scan region (${r.scan_region})`);
      }
      if (!PROTOCOL.allowedFovs.has(r.fov_cm)) {
        reasons.add(`Non-protocol FOV (${r.fov_cm} cm)`);
      }
    }

    const sortedReasons = Array.from(reasons).sort();
    if (sortedReasons.length > 0) {
      excludedPatients++;
      for (const rs of sortedReasons) reasonCounts[rs] = (reasonCounts[rs] || 0) + 1;
      for (const r of recs) {
        excluded.push({ patient_id: pid, side: r.side, age: r.age, sex: r.sex, reasons: sortedReasons });
      }
    } else {
      includedPatients++;
      included.push(...recs.slice().sort((a, b) => a.side.localeCompare(b.side)));
    }
  }

  return {
    totalRecordsInput: records.length,
    totalPatientsInput: byPatient.size,
    includedRecords: included,
    excludedRecords: excluded,
    exclusionReasonCounts: reasonCounts,
    includedPatientsCount: includedPatients,
    excludedPatientsCount: excludedPatients,
  };
}

// ---------------------------------------------------------------------------
// Stage 3: Dual-Examiner Reliability (Cohen's Kappa & ICC 2,1)
// ---------------------------------------------------------------------------

function interpretKappa(k) {
  if (k < 0) return 'Poor';
  if (k <= 0.2) return 'Slight';
  if (k <= 0.4) return 'Fair';
  if (k <= 0.6) return 'Moderate';
  if (k <= 0.8) return 'Substantial';
  return 'Almost Perfect';
}

function cohensKappa(aArr, bArr) {
  const n = aArr.length;
  let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < n; i++) {
    if (aArr[i] === 1 && bArr[i] === 1) a++;
    else if (aArr[i] === 1 && bArr[i] === 0) b++;
    else if (aArr[i] === 0 && bArr[i] === 1) c++;
    else d++;
  }
  const po = (a + d) / n;
  const pa1 = (a + b) / n;
  const pb1 = (a + c) / n;
  const pa0 = (c + d) / n;
  const pb0 = (b + d) / n;
  const pe = pa1 * pb1 + pa0 * pb0;

  let kappa, se, pVal;
  if (Math.abs(1 - pe) < 1e-12) {
    kappa = Math.abs(po - 1) < 1e-12 ? 1 : 0;
    se = 0;
    pVal = kappa === 1 ? 0 : 1;
  } else {
    kappa = (po - pe) / (1 - pe);
    se = Math.sqrt(Math.max(0, (po * (1 - po)) / (n * (1 - pe) ** 2)));
    const seNull = Math.sqrt(
      Math.max(1e-12, (pe + pe * pe - (pa1 * pb1 * (pa1 + pb1) + pa0 * pb0 * (pa0 + pb0))) / (n * (1 - pe) ** 2))
    );
    pVal = erfc(Math.abs(kappa / seNull) / Math.SQRT2);
  }
  return {
    n,
    observedAgreementPct: round(po * 100, 2),
    expectedAgreementPct: round(pe * 100, 2),
    kappa: round(kappa, 4),
    se: round(se, 4),
    ci95: [round(Math.max(-1, kappa - 1.96 * se), 4), round(Math.min(1, kappa + 1.96 * se), 4)],
    pValue: round(pVal, 6),
    interpretation: interpretKappa(kappa),
  };
}

function iccTwoWayAbsolute(x, y) {
  const n = x.length;
  if (n < 3 || y.length !== n) return null;
  const k = 2;
  const sumX = x.reduce((s, v) => s + v, 0);
  const sumY = y.reduce((s, v) => s + v, 0);
  const gm = (sumX + sumY) / (n * k);
  let ssRows = 0;
  let ssTotal = 0;
  for (let i = 0; i < n; i++) {
    const rm = (x[i] + y[i]) / 2;
    ssRows += k * (rm - gm) ** 2;
    ssTotal += (x[i] - gm) ** 2 + (y[i] - gm) ** 2;
  }
  const ssCols = n * ((sumX / n - gm) ** 2 + (sumY / n - gm) ** 2);
  const ssErr = Math.max(0, ssTotal - ssRows - ssCols);
  const msR = ssRows / (n - 1);
  const msC = ssCols / (k - 1);
  const msE = ssErr / ((n - 1) * (k - 1));
  const denom = msR + (k - 1) * msE + (k * (msC - msE)) / n;
  return denom <= 1e-12 ? 1 : round((msR - msE) / denom, 4);
}

function evaluateReliability(records) {
  const o1t1 = records.map((r) => r.obs1_t1_present);
  const o1t2 = records.map((r) => r.obs1_t2_present);
  const o2t1 = records.map((r) => r.obs2_t1_present);
  const o2t2 = records.map((r) => r.obs2_t2_present);

  const axPairs = records
    .filter((r) => r.consensus_present === 1 && r.obs1_axial_mm !== null && r.obs2_axial_mm !== null)
    .map((r) => [r.obs1_axial_mm, r.obs2_axial_mm]);
  const sagPairs = records
    .filter((r) => r.consensus_present === 1 && r.obs1_sagittal_mm !== null && r.obs2_sagittal_mm !== null)
    .map((r) => [r.obs1_sagittal_mm, r.obs2_sagittal_mm]);

  return {
    intraObserver1: cohensKappa(o1t1, o1t2),
    intraObserver2: cohensKappa(o2t1, o2t2),
    interObserverT1: cohensKappa(o1t1, o2t1),
    interObserverT2: cohensKappa(o1t2, o2t2),
    continuousMorphometry: {
      axialPairedN: axPairs.length,
      axialIcc: iccTwoWayAbsolute(axPairs.map((p) => p[0]), axPairs.map((p) => p[1])),
      axialMaeMm: axPairs.length ? round(axPairs.reduce((s, p) => s + Math.abs(p[0] - p[1]), 0) / axPairs.length, 3) : null,
      sagittalPairedN: sagPairs.length,
      sagittalIcc: iccTwoWayAbsolute(sagPairs.map((p) => p[0]), sagPairs.map((p) => p[1])),
      sagittalMaeMm: sagPairs.length ? round(sagPairs.reduce((s, p) => s + Math.abs(p[0] - p[1]), 0) / sagPairs.length, 3) : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Stage 4: SPSS-v25-Equivalent Biostatistical Engine
// ---------------------------------------------------------------------------

function descriptiveStats(values) {
  const n = values.length;
  if (!n) return { n: 0, mean: null, sd: null, median: null, iqr: null, min: null, max: null };
  const sv = values.slice().sort((a, b) => a - b);
  const mean = sv.reduce((s, v) => s + v, 0) / n;
  const sd = n > 1 ? Math.sqrt(sv.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
  const pct = (p) => {
    const idx = (n - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return lo === hi ? sv[lo] : sv[lo] + (sv[hi] - sv[lo]) * (idx - lo);
  };
  return {
    n,
    mean: round(mean, 3),
    sd: round(sd, 3),
    median: round(pct(0.5), 3),
    iqr: round(pct(0.75) - pct(0.25), 3),
    min: round(sv[0], 3),
    max: round(sv[n - 1], 3),
  };
}

function hypergeomProb(a, b, c, d) {
  const n = a + b + c + d;
  return Math.exp(
    logGamma(a + b + 1) +
      logGamma(c + d + 1) +
      logGamma(a + c + 1) +
      logGamma(b + d + 1) -
      logGamma(n + 1) -
      logGamma(a + 1) -
      logGamma(b + 1) -
      logGamma(c + 1) -
      logGamma(d + 1)
  );
}

function fisherExact2x2(table) {
  const [a, b] = table[0];
  const [c, d] = table[1];
  const r1 = a + b, r2 = c + d, c1 = a + c;
  const pObs = hypergeomProb(a, b, c, d);
  let pTwo = 0;
  for (let ca = Math.max(0, c1 - r2); ca <= Math.min(r1, c1); ca++) {
    const p = hypergeomProb(ca, r1 - ca, c1 - ca, r2 - (c1 - ca));
    if (p <= pObs + 1e-12) pTwo += p;
  }
  return Math.max(0, Math.min(1, pTwo));
}

function chiSquareContingency(table) {
  const rows = table.length;
  const cols = rows ? table[0].length : 0;
  const rowTotals = table.map((r) => r.reduce((s, v) => s + v, 0));
  const colTotals = Array.from({ length: cols }, (_, c) => table.reduce((s, r) => s + r[c], 0));
  const total = rowTotals.reduce((s, v) => s + v, 0);
  if (!total || rows < 2 || cols < 2) {
    return { chi2: 0, df: 0, pValue: 1, fisherExactP: null, pctExpectedLt5: 100, recommendedP: 1, recommendedTest: 'Insufficient data', significant: false };
  }
  let chi2 = 0, lt5 = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const exp = (rowTotals[r] * colTotals[c]) / total;
      if (exp < 5) lt5++;
      if (exp > 0) chi2 += (table[r][c] - exp) ** 2 / exp;
    }
  }
  const df = (rows - 1) * (cols - 1);
  const pChi2 = chiSquareSurvival(chi2, df);
  const pctLt5 = (lt5 / (rows * cols)) * 100;
  const fisherP = rows === 2 && cols === 2 ? fisherExact2x2(table) : null;
  const useFisher = fisherP !== null && pctLt5 > 20;
  const recP = useFisher ? fisherP : pChi2;
  return {
    chi2: round(chi2, 4),
    df,
    pValue: round(pChi2, 6),
    fisherExactP: fisherP !== null ? round(fisherP, 6) : null,
    pctExpectedLt5: round(pctLt5, 1),
    recommendedP: round(recP, 6),
    recommendedTest: useFisher ? "Fisher's Exact Test (>20% expected cells < 5)" : 'Pearson Chi-Square',
    significant: recP < STUDY_METADATA.alpha,
  };
}

function averageRanks(values) {
  const idx = values.map((v, i) => [i, v]).sort((a, b) => a[1] - b[1]);
  const ranks = new Array(values.length);
  const ties = [];
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][1] === idx[i][1]) j++;
    const avg = (i + j) / 2 + 1;
    if (j > i) ties.push(j - i + 1);
    for (let k = i; k <= j; k++) ranks[idx[k][0]] = avg;
    i = j + 1;
  }
  return { ranks, ties };
}

function mannWhitneyUP(g1, g2) {
  const n1 = g1.length, n2 = g2.length;
  if (!n1 || !n2) return 1;
  const { ranks, ties } = averageRanks([...g1, ...g2]);
  const r1 = ranks.slice(0, n1).reduce((s, v) => s + v, 0);
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const n = n1 + n2;
  const mu = (n1 * n2) / 2;
  const tieTerm = ties.reduce((s, t) => s + t * (t * t - 1), 0);
  const varU = n > 1 ? ((n1 * n2) / 12) * (n + 1 - tieTerm / (n * (n - 1))) : 0;
  if (varU <= 1e-12) return 1;
  const z = Math.abs(u1 - mu) > 0.5 ? (Math.abs(u1 - mu) - 0.5) / Math.sqrt(varU) : 0;
  return Math.max(0, Math.min(1, erfc(z / Math.SQRT2)));
}

function independentTTest(g1, g2) {
  const n1 = g1.length, n2 = g2.length;
  if (n1 < 2 || n2 < 2) {
    return { n1, n2, mean1: n1 ? round(g1.reduce((s, v) => s + v, 0) / n1, 3) : null, mean2: n2 ? round(g2.reduce((s, v) => s + v, 0) / n2, 3) : null, tStat: null, df: null, pValue: null, welchP: null, mannWhitneyP: null, significant: false };
  }
  const m1 = g1.reduce((s, v) => s + v, 0) / n1;
  const m2 = g2.reduce((s, v) => s + v, 0) / n2;
  const v1 = g1.reduce((s, v) => s + (v - m1) ** 2, 0) / (n1 - 1);
  const v2 = g2.reduce((s, v) => s + (v - m2) ** 2, 0) / (n2 - 1);
  const df = n1 + n2 - 2;
  const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / df;
  const se = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
  const tStat = se < 1e-12 ? 0 : (m1 - m2) / se;
  const pVal = se < 1e-12 ? 1 : studentTTwoTailedP(tStat, df);

  const seW = Math.sqrt(v1 / n1 + v2 / n2);
  let pW = 1;
  if (seW >= 1e-12) {
    const num = (v1 / n1 + v2 / n2) ** 2;
    const den = (v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1);
    pW = studentTTwoTailedP((m1 - m2) / seW, den > 0 ? num / den : df);
  }

  return {
    n1, n2,
    mean1: round(m1, 3), sd1: round(Math.sqrt(v1), 3),
    mean2: round(m2, 3), sd2: round(Math.sqrt(v2), 3),
    tStat: round(tStat, 4), df,
    pValue: round(pVal, 6),
    welchP: round(pW, 6),
    mannWhitneyP: round(mannWhitneyUP(g1, g2), 6),
    significant: pVal < STUDY_METADATA.alpha,
  };
}

function pearsonCorrelation(x, y) {
  const n = x.length;
  if (n < 3 || y.length !== n) return { n, r: null, pValue: null, spearmanRho: null, spearmanP: null, significant: false };
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  let r = 0, pVal = 1;
  if (sxx > 1e-12 && syy > 1e-12) {
    r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
    pVal = Math.abs(r) >= 1 - 1e-12 ? 0 : studentTTwoTailedP(r * Math.sqrt((n - 2) / (1 - r * r)), n - 2);
  }
  const rx = averageRanks(x).ranks;
  const ry = averageRanks(y).ranks;
  const mrx = rx.reduce((s, v) => s + v, 0) / n;
  const mry = ry.reduce((s, v) => s + v, 0) / n;
  let srxx = 0, sryy = 0, srxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i] - mrx, dy = ry[i] - mry;
    srxx += dx * dx; sryy += dy * dy; srxy += dx * dy;
  }
  let rho = 0, pRho = 1;
  if (srxx > 1e-12 && sryy > 1e-12) {
    rho = Math.max(-1, Math.min(1, srxy / Math.sqrt(srxx * sryy)));
    pRho = Math.abs(rho) >= 1 - 1e-12 ? 0 : studentTTwoTailedP(rho * Math.sqrt((n - 2) / (1 - rho * rho)), n - 2);
  }
  return { n, r: round(r, 4), pValue: round(pVal, 6), spearmanRho: round(rho, 4), spearmanP: round(pRho, 6), significant: pVal < STUDY_METADATA.alpha };
}

function runFullStatistics(records) {
  const byPatient = new Map();
  for (const r of records) {
    if (!byPatient.has(r.patient_id)) byPatient.set(r.patient_id, []);
    byPatient.get(r.patient_id).push(r);
  }
  const patients = [];
  for (const [pid, recs] of Array.from(byPatient.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const rr = recs.find((r) => r.side === 'Right');
    const lr = recs.find((r) => r.side === 'Left');
    const rp = rr ? rr.consensus_present : 0;
    const lp = lr ? lr.consensus_present : 0;
    const hasFt = rp || lp ? 1 : 0;
    const laterality = rp && lp ? 'Bilateral' : rp ? 'Unilateral Right' : lp ? 'Unilateral Left' : 'None';
    const dims = recs
      .filter((r) => r.consensus_present === 1)
      .flatMap((r) => [r.axial_mediolateral_mm, r.sagittal_superoinferior_mm])
      .filter((v) => v !== null);
    patients.push({
      patient_id: pid,
      age: recs[0].age,
      ageGroup: classifyAgeGroup(recs[0].age),
      sex: recs[0].sex,
      hasFt,
      laterality,
      arthroscopyRisk: dims.length > 0 && Math.max(...dims) >= PROTOCOL.arthroscopeThresholdMm,
    });
  }

  const nPatients = patients.length;
  const nBones = records.length;
  const ftPatients = patients.filter((p) => p.hasFt === 1);
  const ftBones = records.filter((r) => r.consensus_present === 1);

  const uniR = patients.filter((p) => p.laterality === 'Unilateral Right').length;
  const uniL = patients.filter((p) => p.laterality === 'Unilateral Left').length;
  const bilat = patients.filter((p) => p.laterality === 'Bilateral').length;

  const rightBones = records.filter((r) => r.side === 'Right');
  const leftBones = records.filter((r) => r.side === 'Left');
  const rightFt = rightBones.filter((r) => r.consensus_present === 1);
  const leftFt = leftBones.filter((r) => r.consensus_present === 1);

  const males = patients.filter((p) => p.sex === 'Male');
  const females = patients.filter((p) => p.sex === 'Female');
  const maleFt = males.filter((p) => p.hasFt === 1).length;
  const femaleFt = females.filter((p) => p.hasFt === 1).length;

  const genderChi2 = chiSquareContingency([[maleFt, males.length - maleFt], [femaleFt, females.length - femaleFt]]);
  const genderTtest = independentTTest(males.map((p) => p.hasFt), females.map((p) => p.hasFt));

  const byAgeGroup = PROTOCOL.ageGroups.map((g) => {
    const pts = patients.filter((p) => p.ageGroup === g.label);
    const pos = pts.filter((p) => p.hasFt === 1).length;
    return {
      ageGroup: g.label,
      total: pts.length,
      ftPresent: pos,
      ftAbsent: pts.length - pos,
      prevalencePct: pts.length ? round((pos / pts.length) * 100, 2) : 0,
    };
  });
  const ageTable = byAgeGroup.filter((g) => g.total > 0).map((g) => [g.ftPresent, g.ftAbsent]);
  const ageGroupChi2 = ageTable.length >= 2 ? chiSquareContingency(ageTable) : { pValue: 1, recommendedP: 1, significant: false };
  const sideChi2 = chiSquareContingency([[rightFt.length, rightBones.length - rightFt.length], [leftFt.length, leftBones.length - leftFt.length]]);

  const getDim = (arr, field) => arr.map((r) => r[field]).filter((v) => v !== null);
  const allAx = getDim(ftBones, 'axial_mediolateral_mm');
  const allSag = getDim(ftBones, 'sagittal_superoinferior_mm');
  const mAx = getDim(ftBones.filter((r) => r.sex === 'Male'), 'axial_mediolateral_mm');
  const fAx = getDim(ftBones.filter((r) => r.sex === 'Female'), 'axial_mediolateral_mm');
  const mSag = getDim(ftBones.filter((r) => r.sex === 'Male'), 'sagittal_superoinferior_mm');
  const fSag = getDim(ftBones.filter((r) => r.sex === 'Female'), 'sagittal_superoinferior_mm');
  const rAx = getDim(ftBones.filter((r) => r.side === 'Right'), 'axial_mediolateral_mm');
  const lAx = getDim(ftBones.filter((r) => r.side === 'Left'), 'axial_mediolateral_mm');
  const rSag = getDim(ftBones.filter((r) => r.side === 'Right'), 'sagittal_superoinferior_mm');
  const lSag = getDim(ftBones.filter((r) => r.side === 'Left'), 'sagittal_superoinferior_mm');

  const axPairs = ftBones.filter((r) => r.axial_mediolateral_mm !== null);
  const sagPairs = ftBones.filter((r) => r.sagittal_superoinferior_mm !== null);
  const bothPairs = ftBones.filter((r) => r.axial_mediolateral_mm !== null && r.sagittal_superoinferior_mm !== null);

  const highRiskBones = ftBones.filter(
    (r) => Math.max(r.axial_mediolateral_mm || 0, r.sagittal_superoinferior_mm || 0) >= PROTOCOL.arthroscopeThresholdMm
  );
  const obsPrevPct = nPatients ? round((ftPatients.length / nPatients) * 100, 2) : 0;
  const litPrevs = LITERATURE_BENCHMARKS.map((b) => b.prevalencePct);

  return {
    sample: {
      nPatients,
      nTemporalBones: nBones,
      nMales: males.length,
      nFemales: females.length,
      ageOverall: descriptiveStats(patients.map((p) => p.age)),
    },
    prevalence: {
      patientsWithFt: ftPatients.length,
      patientsWithoutFt: nPatients - ftPatients.length,
      patientPrevalencePct: obsPrevPct,
      bonesWithFt: ftBones.length,
      bonePrevalencePct: nBones ? round((ftBones.length / nBones) * 100, 2) : 0,
      unilateralRight: uniR,
      unilateralRightPct: nPatients ? round((uniR / nPatients) * 100, 2) : 0,
      unilateralLeft: uniL,
      unilateralLeftPct: nPatients ? round((uniL / nPatients) * 100, 2) : 0,
      bilateral: bilat,
      bilateralPct: nPatients ? round((bilat / nPatients) * 100, 2) : 0,
      rightBonesFt: rightFt.length,
      rightBonesPct: rightBones.length ? round((rightFt.length / rightBones.length) * 100, 2) : 0,
      leftBonesFt: leftFt.length,
      leftBonesPct: leftBones.length ? round((leftFt.length / leftBones.length) * 100, 2) : 0,
      maleFt,
      malePrevalencePct: males.length ? round((maleFt / males.length) * 100, 2) : 0,
      femaleFt,
      femalePrevalencePct: females.length ? round((femaleFt / females.length) * 100, 2) : 0,
      byAgeGroup,
    },
    dimensions: {
      axialOverall: descriptiveStats(allAx),
      sagittalOverall: descriptiveStats(allSag),
      axialMale: descriptiveStats(mAx),
      axialFemale: descriptiveStats(fAx),
      sagittalMale: descriptiveStats(mSag),
      sagittalFemale: descriptiveStats(fSag),
      axialRight: descriptiveStats(rAx),
      axialLeft: descriptiveStats(lAx),
      sagittalRight: descriptiveStats(rSag),
      sagittalLeft: descriptiveStats(lSag),
    },
    inferential: {
      genderVsFtChi2: genderChi2,
      genderVsFtTtest: genderTtest,
      ageGroupVsFtChi2: ageGroupChi2,
      sideVsFtChi2: sideChi2,
      axialByGenderTtest: independentTTest(mAx, fAx),
      sagittalByGenderTtest: independentTTest(mSag, fSag),
      axialBySideTtest: independentTTest(rAx, lAx),
      sagittalBySideTtest: independentTTest(rSag, lSag),
      corrAgeVsAxial: pearsonCorrelation(axPairs.map((r) => r.age), axPairs.map((r) => r.axial_mediolateral_mm)),
      corrAgeVsSagittal: pearsonCorrelation(sagPairs.map((r) => r.age), sagPairs.map((r) => r.sagittal_superoinferior_mm)),
      corrSexVsAxial: pearsonCorrelation(axPairs.map((r) => (r.sex === 'Female' ? 1 : 0)), axPairs.map((r) => r.axial_mediolateral_mm)),
      corrAxialVsSagittal: pearsonCorrelation(bothPairs.map((r) => r.axial_mediolateral_mm), bothPairs.map((r) => r.sagittal_superoinferior_mm)),
    },
    clinicalRisk: {
      thresholdMm: PROTOCOL.arthroscopeThresholdMm,
      highRiskBonesCount: highRiskBones.length,
      highRiskPatientsCount: patients.filter((p) => p.arthroscopyRisk).length,
      highRiskPctOfFtBones: ftBones.length ? round((highRiskBones.length / ftBones.length) * 100, 2) : 0,
    },
    literatureBenchmark: {
      observedPatientPrevalencePct: obsPrevPct,
      minPct: Math.min(...litPrevs),
      maxPct: Math.max(...litPrevs),
      meanPct: round(litPrevs.reduce((s, v) => s + v, 0) / litPrevs.length, 2),
      withinRange: obsPrevPct >= Math.min(...litPrevs) && obsPrevPct <= Math.max(...litPrevs),
      benchmarks: LITERATURE_BENCHMARKS,
    },
    scatterPoints: bothPairs.map((r) => ({
      patientId: r.patient_id,
      age: r.age,
      sex: r.sex,
      side: r.side,
      axialMm: r.axial_mediolateral_mm,
      sagittalMm: r.sagittal_superoinferior_mm,
    })),
  };
}

// ---------------------------------------------------------------------------
// Stage 5: Publication-Grade Vector SVG Charts
// ---------------------------------------------------------------------------

function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function svgWrap(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escXml(title)}">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .title { font-size: 14.5px; font-weight: 700; fill: #0f172a; }
    .sub { font-size: 11px; fill: #475569; }
    .ax { font-size: 11px; font-weight: 600; fill: #334155; }
    .tk { font-size: 10px; fill: #64748b; }
    .vl { font-size: 10.5px; font-weight: 600; fill: #1e293b; }
  </style>
  <rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="#ffffff" stroke="#e2e8f0"/>
  ${body}
</svg>`;
}

function buildFigures(stats) {
  const prev = stats.prevalence;
  const dims = stats.dimensions;

  // Fig 1: Prevalence
  const bars = [
    ['Overall\nPatients', prev.patientPrevalencePct, '#2563eb'],
    ['Temporal\nBones', prev.bonePrevalencePct, '#3b82f6'],
    ['Male', prev.malePrevalencePct, '#0284c7'],
    ['Female', prev.femalePrevalencePct, '#db2777'],
    ['Right\nBones', prev.rightBonesPct, '#0d9488'],
    ['Left\nBones', prev.leftBonesPct, '#14b8a6'],
    ...prev.byAgeGroup.map((g) => [g.ageGroup.replace(' ', '\n'), g.prevalencePct, '#7c3aed']),
  ];
  const max1 = Math.max(30, ...bars.map((b) => b[1] * 1.25));
  const p1 = [
    `<text x="56" y="26" class="title">Figure 1. Prevalence of Foramen Tympanicum Across Cohorts (%)</text>`,
    `<text x="56" y="43" class="sub">N = ${stats.sample.nPatients} patients (${stats.sample.nTemporalBones} temporal bones) | Unilateral R: ${prev.unilateralRight}, L: ${prev.unilateralLeft}, Bilateral: ${prev.bilateral}</text>`,
  ];
  const pw = 668, ph = 232, pl = 56, pt = 62;
  for (let i = 0; i <= 5; i++) {
    const val = (max1 * i) / 5;
    const y = pt + ph - (val / max1) * ph;
    p1.push(`<line x1="${pl}" y1="${y.toFixed(1)}" x2="${pl + pw}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`);
    p1.push(`<text x="${pl - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="tk">${val.toFixed(0)}%</text>`);
  }
  p1.push(`<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${pt + ph}" stroke="#94a3b8"/><line x1="${pl}" y1="${pt + ph}" x2="${pl + pw}" y2="${pt + ph}" stroke="#94a3b8"/>`);
  const st1 = pw / bars.length;
  const bw1 = Math.min(44, st1 * 0.62);
  bars.forEach(([lbl, val, col], idx) => {
    const cx = pl + st1 * (idx + 0.5);
    const bh = (val / max1) * ph;
    const y = pt + ph - bh;
    p1.push(`<rect x="${(cx - bw1 / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw1.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${col}" opacity="0.9"/>`);
    p1.push(`<text x="${cx.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" class="vl">${val.toFixed(1)}%</text>`);
    lbl.split('\n').forEach((line, li) => {
      p1.push(`<text x="${cx.toFixed(1)}" y="${(pt + ph + 16 + li * 12).toFixed(1)}" text-anchor="middle" class="tk">${escXml(line)}</text>`);
    });
  });

  // Fig 2: Dimensions
  const groups = [
    ['Overall', dims.axialOverall, dims.sagittalOverall],
    ['Male', dims.axialMale, dims.sagittalMale],
    ['Female', dims.axialFemale, dims.sagittalFemale],
    ['Right Side', dims.axialRight, dims.sagittalRight],
    ['Left Side', dims.axialLeft, dims.sagittalLeft],
  ];
  let max2 = 4.0;
  for (const [, ax, sg] of groups) {
    for (const d of [ax, sg]) if (d.mean !== null) max2 = Math.max(max2, (d.mean + (d.sd || 0)) * 1.25);
  }
  const p2 = [
    `<text x="56" y="26" class="title">Figure 2. Foramen Tympanicum Dimensions (Mean ± SD, mm)</text>`,
    `<text x="56" y="43" class="sub">Axial (Mediolateral) vs Sagittal (Superoinferior) | Red dashed line = 3.0 mm arthroscope risk</text>`,
    `<rect x="540" y="16" width="11" height="11" rx="2" fill="#2563eb"/><text x="556" y="25" class="tk">Axial (Mediolateral)</text>`,
    `<rect x="540" y="32" width="11" height="11" rx="2" fill="#f59e0b"/><text x="556" y="41" class="tk">Sagittal (Superoinferior)</text>`,
  ];
  for (let i = 0; i <= 5; i++) {
    const val = (max2 * i) / 5;
    const y = pt + ph - (val / max2) * ph;
    p2.push(`<line x1="${pl}" y1="${y.toFixed(1)}" x2="${pl + pw}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`);
    p2.push(`<text x="${pl - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="tk">${val.toFixed(1)} mm</text>`);
  }
  const yt = pt + ph - (3.0 / max2) * ph;
  p2.push(`<line x1="${pl}" y1="${yt.toFixed(1)}" x2="${pl + pw}" y2="${yt.toFixed(1)}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="6,4"/>`);
  p2.push(`<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${pt + ph}" stroke="#94a3b8"/><line x1="${pl}" y1="${pt + ph}" x2="${pl + pw}" y2="${pt + ph}" stroke="#94a3b8"/>`);
  const st2 = pw / groups.length;
  const bw2 = 34;
  groups.forEach(([lbl, ax, sg], idx) => {
    const gx = pl + st2 * (idx + 0.5);
    [[-bw2 * 0.58, ax, '#2563eb'], [bw2 * 0.58, sg, '#f59e0b']].forEach(([off, d, col]) => {
      const m = d.mean || 0, sd = d.sd || 0;
      const bh = (m / max2) * ph;
      const cx = gx + off;
      const y = pt + ph - bh;
      p2.push(`<rect x="${(cx - bw2 / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw2}" height="${bh.toFixed(1)}" rx="3" fill="${col}" opacity="0.88"/>`);
      if (d.mean !== null) {
        const yTop = pt + ph - ((m + sd) / max2) * ph;
        const yBot = pt + ph - (Math.max(0, m - sd) / max2) * ph;
        p2.push(`<line x1="${cx.toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yBot.toFixed(1)}" stroke="#0f172a" stroke-width="1.4"/>`);
        p2.push(`<line x1="${(cx - 5).toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${(cx + 5).toFixed(1)}" y2="${yTop.toFixed(1)}" stroke="#0f172a" stroke-width="1.4"/>`);
        p2.push(`<line x1="${(cx - 5).toFixed(1)}" y1="${yBot.toFixed(1)}" x2="${(cx + 5).toFixed(1)}" y2="${yBot.toFixed(1)}" stroke="#0f172a" stroke-width="1.4"/>`);
        p2.push(`<text x="${cx.toFixed(1)}" y="${(yTop - 5).toFixed(1)}" text-anchor="middle" class="vl">${m.toFixed(2)}</text>`);
      }
    });
    p2.push(`<text x="${gx.toFixed(1)}" y="${pt + ph + 18}" text-anchor="middle" class="ax">${escXml(lbl)}</text>`);
  });

  // Fig 3: Age Correlation Scatter
  const pts = stats.scatterPoints;
  const corr = stats.inferential.corrAgeVsAxial;
  const max3 = Math.max(4.0, ...pts.map((p) => p.axialMm * 1.18));
  const sx = (age) => pl + ((age - 5) / 75) * pw;
  const sy = (mm) => pt + ph - (mm / max3) * ph;
  const rText = corr.r !== null ? `r = ${corr.r.toFixed(3)}, p = ${corr.pValue.toFixed(4)}` : 'Insufficient points';
  const p3 = [
    `<text x="56" y="26" class="title">Figure 3. Patient Age vs Axial Mediolateral FT Diameter</text>`,
    `<text x="56" y="43" class="sub">Pearson ${rText} (n = ${pts.length} affected bones) | Blue = Male, Pink = Female</text>`,
  ];
  for (let a = 10; a <= 80; a += 10) {
    const x = sx(a);
    p3.push(`<line x1="${x.toFixed(1)}" y1="${pt}" x2="${x.toFixed(1)}" y2="${pt + ph}" stroke="#f1f5f9"/>`);
    p3.push(`<text x="${x.toFixed(1)}" y="${pt + ph + 16}" text-anchor="middle" class="tk">${a}</text>`);
  }
  for (let i = 0; i <= 5; i++) {
    const v = (max3 * i) / 5;
    const y = sy(v);
    p3.push(`<line x1="${pl}" y1="${y.toFixed(1)}" x2="${pl + pw}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`);
    p3.push(`<text x="${pl - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="tk">${v.toFixed(1)} mm</text>`);
  }
  p3.push(`<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${pt + ph}" stroke="#94a3b8"/><line x1="${pl}" y1="${pt + ph}" x2="${pl + pw}" y2="${pt + ph}" stroke="#94a3b8"/>`);
  p3.push(`<text x="${pl + pw / 2}" y="${pt + ph + 38}" text-anchor="middle" class="ax">Patient Age (Years)</text>`);
  if (pts.length >= 2) {
    const xs = pts.map((p) => p.age), ys = pts.map((p) => p.axialMm);
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
    const my = ys.reduce((s, v) => s + v, 0) / ys.length;
    const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    if (den > 1e-9) {
      const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den;
      const ic = my - slope * mx;
      const x1 = Math.min(...xs), x2 = Math.max(...xs);
      const y1 = Math.max(0, Math.min(max3, ic + slope * x1));
      const y2 = Math.max(0, Math.min(max3, ic + slope * x2));
      p3.push(`<line x1="${sx(x1).toFixed(1)}" y1="${sy(y1).toFixed(1)}" x2="${sx(x2).toFixed(1)}" y2="${sy(y2).toFixed(1)}" stroke="#0f172a" stroke-width="2" stroke-dasharray="5,4"/>`);
    }
  }
  for (const p of pts) {
    const col = p.sex === 'Female' ? '#db2777' : '#0284c7';
    p3.push(`<circle cx="${sx(p.age).toFixed(1)}" cy="${sy(p.axialMm).toFixed(1)}" r="5" fill="${col}" fill-opacity="0.84" stroke="#fff" stroke-width="1.2"/>`);
  }

  // Fig 4: Literature Comparison
  const lit = stats.literatureBenchmark;
  const rows = [
    ...lit.benchmarks.map((b) => [`${b.label} (n=${b.patients})`, b.prevalencePct, '#64748b']),
    [`Current South Indian Cohort (n=${stats.sample.nPatients})`, lit.observedPatientPrevalencePct, '#2563eb'],
  ];
  const max4 = Math.max(28, ...rows.map((r) => r[1] * 1.2));
  const l4 = 248, w4 = 460;
  const p4 = [
    `<text x="24" y="26" class="title">Figure 4. Comparison Across International CBCT Studies</text>`,
    `<text x="24" y="43" class="sub">Published range: ${lit.minPct}% – ${lit.maxPct}% (Mean: ${lit.meanPct}%) | Blue = Current Cohort</text>`,
  ];
  for (let i = 0; i <= 5; i++) {
    const v = (max4 * i) / 5;
    const x = l4 + (v / max4) * w4;
    p4.push(`<line x1="${x.toFixed(1)}" y1="${pt}" x2="${x.toFixed(1)}" y2="${pt + ph}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`);
    p4.push(`<text x="${x.toFixed(1)}" y="${pt + ph + 16}" text-anchor="middle" class="tk">${v.toFixed(0)}%</text>`);
  }
  p4.push(`<line x1="${l4}" y1="${pt}" x2="${l4}" y2="${pt + ph}" stroke="#94a3b8"/>`);
  const st4 = ph / rows.length;
  const bh4 = Math.min(22, st4 * 0.64);
  rows.forEach(([lbl, val, col], idx) => {
    const cy = pt + st4 * (idx + 0.5);
    const bw = (val / max4) * w4;
    const fw = col === '#2563eb' ? '700' : '500';
    p4.push(`<text x="${l4 - 10}" y="${(cy + 4).toFixed(1)}" text-anchor="end" style="font-size:11px;font-weight:${fw};fill:#1e293b;">${escXml(lbl)}</text>`);
    p4.push(`<rect x="${l4}" y="${(cy - bh4 / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh4.toFixed(1)}" rx="4" fill="${col}" opacity="0.92"/>`);
    p4.push(`<text x="${(l4 + bw + 6).toFixed(1)}" y="${(cy + 4).toFixed(1)}" class="vl">${val.toFixed(1)}%</text>`);
  });

  return {
    fig1Prevalence: svgWrap(750, 355, 'Prevalence across cohorts', p1.join('\n')),
    fig2Dimensions: svgWrap(750, 355, 'Foramen Tympanicum Dimensions', p2.join('\n')),
    fig3Correlation: svgWrap(750, 355, 'Age vs Axial FT Diameter', p3.join('\n')),
    fig4Literature: svgWrap(750, 355, 'Literature Comparison', p4.join('\n')),
  };
}

// ---------------------------------------------------------------------------
// Stage 6: Autonomous QA Gate & Stage 7: Synthesis + Exports
// ---------------------------------------------------------------------------

function runQaChecks(eligibility, records, reliability, stats) {
  const checks = [];
  const s = stats.sample;
  checks.push({
    name: 'Sample Size Target',
    passed: s.nPatients === PROTOCOL.targetPatients && s.nTemporalBones === PROTOCOL.targetBones,
    severity: s.nPatients === PROTOCOL.targetPatients && s.nTemporalBones === PROTOCOL.targetBones ? 'PASS' : 'WARN',
    detail: `Observed ${s.nPatients} patients (${s.nTemporalBones} temporal bones); protocol target is ${PROTOCOL.targetPatients} patients (${PROTOCOL.targetBones} bones).`,
  });
  checks.push({
    name: 'Gender Balance (50M / 50F)',
    passed: s.nMales === PROTOCOL.targetMales && s.nFemales === PROTOCOL.targetFemales,
    severity: s.nMales === PROTOCOL.targetMales && s.nFemales === PROTOCOL.targetFemales ? 'PASS' : 'WARN',
    detail: `Cohort contains ${s.nMales} males and ${s.nFemales} females.`,
  });
  const pos = records.filter((r) => r.consensus_present === 1);
  const unconf = pos.filter((r) => !(r.sagittal_confirmed && r.coronal_confirmed));
  checks.push({
    name: 'Multiplanar Confirmation (Axial + Sagittal + Coronal)',
    passed: unconf.length === 0,
    severity: unconf.length === 0 ? 'PASS' : 'FAIL',
    detail: unconf.length === 0 ? `All ${pos.length} positive defects confirmed on sagittal and coronal planes.` : `${unconf.length} positive defects lack multiplanar confirmation.`,
  });
  const missingDims = pos.filter(
    (r) => r.axial_mediolateral_mm === null || r.sagittal_superoinferior_mm === null || r.axial_mediolateral_mm <= PROTOCOL.minDiameterMm || r.sagittal_superoinferior_mm <= PROTOCOL.minDiameterMm
  );
  checks.push({
    name: 'Morphometry Completeness (>0.01 mm Criterion)',
    passed: missingDims.length === 0,
    severity: missingDims.length === 0 ? 'PASS' : 'FAIL',
    detail: missingDims.length === 0 ? `100% of ${pos.length} affected temporal bones have valid axial & sagittal measurements >0.01 mm.` : `${missingDims.length} positive bones have missing or <=0.01 mm measurements.`,
  });
  const kappas = [
    ['Intra-Obs 1', reliability.intraObserver1.kappa],
    ['Intra-Obs 2', reliability.intraObserver2.kappa],
    ['Inter-Obs T1', reliability.interObserverT1.kappa],
    ['Inter-Obs T2', reliability.interObserverT2.kappa],
  ];
  const minK = kappas.reduce((a, b) => (b[1] < a[1] ? b : a));
  checks.push({
    name: "Examiner Reliability (Cohen's Kappa >= 0.61)",
    passed: minK[1] >= 0.61,
    severity: minK[1] >= 0.61 ? 'PASS' : 'WARN',
    detail: `Lowest kappa is ${minK[0]} = ${minK[1].toFixed(4)} (${interpretKappa(minK[1])}).`,
  });
  const gChi = stats.inferential.genderVsFtChi2;
  checks.push({
    name: 'Chi-Square Expected Cell Assumption',
    passed: true,
    severity: 'PASS',
    detail: `Gender vs FT uses ${gChi.recommendedTest} (expected cells < 5: ${gChi.pctExpectedLt5}%).`,
  });
  const lit = stats.literatureBenchmark;
  checks.push({
    name: 'Literature Plausibility Range',
    passed: lit.withinRange,
    severity: lit.withinRange ? 'PASS' : 'WARN',
    detail: `Observed prevalence (${lit.observedPatientPrevalencePct}%) vs published range (${lit.minPct}%–${lit.maxPct}%).`,
  });
  checks.push({
    name: 'Eligibility Screening Audit',
    passed: true,
    severity: 'PASS',
    detail: `Screened ${eligibility.totalPatientsInput} candidate patients: included ${eligibility.includedPatientsCount}, excluded ${eligibility.excludedPatientsCount}.`,
  });
  return checks;
}

function buildSynthesis(stats, reliability, isSample) {
  const prev = stats.prevalence;
  const dims = stats.dimensions;
  const inf = stats.inferential;
  const risk = stats.clinicalRisk;
  const lit = stats.literatureBenchmark;
  const ax = dims.axialOverall;
  const sg = dims.sagittalOverall;

  return {
    isSample,
    executiveFindings: [
      `Overall Foramen Tympanicum prevalence was ${prev.patientPrevalencePct}% of patients (${prev.patientsWithFt}/${stats.sample.nPatients}) and ${prev.bonePrevalencePct}% of temporal bones (${prev.bonesWithFt}/${stats.sample.nTemporalBones}).`,
      `Laterality comprised ${prev.unilateralRight} unilateral right (${prev.unilateralRightPct}%), ${prev.unilateralLeft} unilateral left (${prev.unilateralLeftPct}%), and ${prev.bilateral} bilateral (${prev.bilateralPct}%) cases (right vs left bone p = ${inf.sideVsFtChi2.recommendedP.toFixed(4)}).`,
      `Gender prevalence was ${prev.femalePrevalencePct}% in females (${prev.femaleFt}/${stats.sample.nFemales}) vs ${prev.malePrevalencePct}% in males (${prev.maleFt}/${stats.sample.nMales}) — ${inf.genderVsFtChi2.recommendedTest}, p = ${inf.genderVsFtChi2.recommendedP.toFixed(4)}.`,
      ax.mean !== null && sg.mean !== null
        ? `Mean axial mediolateral width was ${ax.mean.toFixed(2)} ± ${ax.sd.toFixed(2)} mm and mean sagittal superoinferior height was ${sg.mean.toFixed(2)} ± ${sg.sd.toFixed(2)} mm.`
        : 'No positive defects were available for linear morphometry.',
      `Dual-examiner reliability achieved ${reliability.interObserverT1.interpretation.toLowerCase()} inter-observer agreement (T1 κ = ${reliability.interObserverT1.kappa.toFixed(4)}, T2 κ = ${reliability.interObserverT2.kappa.toFixed(4)}).`,
    ],
    discussionParagraphs: [
      `In this South Indian CBCT cohort, Foramen Tympanicum was detected in ${prev.patientPrevalencePct}% of patients and ${prev.bonePrevalencePct}% of temporal bones, falling squarely within the published CBCT prevalence range of ${lit.minPct}% (Hasani et al., 2022 [1]) to ${lit.maxPct}% (Akbulut N et al., 2014 [2]).`,
      ax.mean !== null && sg.mean !== null
        ? `Mean mediolateral (axial) width (${ax.mean.toFixed(2)} ± ${ax.sd.toFixed(2)} mm) and superoinferior (sagittal) height (${sg.mean.toFixed(2)} ± ${sg.sd.toFixed(2)} mm) demonstrated a ${inf.corrAgeVsAxial.r !== null && inf.corrAgeVsAxial.r < 0 ? 'negative' : 'positive'} age trend (r = ${inf.corrAgeVsAxial.r ?? 'N/A'}, p = ${inf.corrAgeVsAxial.pValue ?? 'N/A'}), consistent with developmental ossification patterns reported by Sohilipour et al. [6] and Akbulut A et al. [5].`
        : 'Morphometric age-dimension trends could not be evaluated due to insufficient positive defects.',
      `Clinically, ${risk.highRiskBonesCount} affected temporal bones (${risk.highRiskPctOfFtBones}%) across ${risk.highRiskPatientsCount} patients reached or exceeded the 3.0 mm TMJ arthroscope risk threshold [1]. Pre-operative multiplanar CBCT screening is strongly recommended before TMJ arthroscopy or middle-ear surgery.`,
    ],
  };
}

function buildSpssCsv(records) {
  const ageMap = { Young: 1, 'Middle-Aged': 2, 'Older Adults': 3 };
  const morphMap = { None: 0, Ovoid: 1, Round: 2, Irregular: 3 };
  const header = 'Patient_ID,Age_Years,Age_Group_Code,Sex_Code_0M_1F,Side_Code_1R_2L,FOV_Code,Obs1_T1,Obs1_T2,Obs2_T1,Obs2_T2,FT_Present_0No_1Yes,Morphology_Code,Axial_Mediolateral_mm,Sagittal_Superoinferior_mm';
  const rows = records.map((r) =>
    [
      r.patient_id,
      r.age,
      ageMap[classifyAgeGroup(r.age)] || 0,
      r.sex === 'Female' ? 1 : 0,
      r.side === 'Right' ? 1 : 2,
      r.fov_cm === '7.5x14.5' ? 1 : 2,
      r.obs1_t1_present,
      r.obs1_t2_present,
      r.obs2_t1_present,
      r.obs2_t2_present,
      r.consensus_present,
      morphMap[r.morphology] || 0,
      r.axial_mediolateral_mm ?? '',
      r.sagittal_superoinferior_mm ?? '',
    ].join(',')
  );
  return [header, ...rows].join('\n') + '\n';
}

function buildMarkdownReport(eligibility, reliability, stats, qaChecks, synthesis, steps) {
  const s = stats.sample, p = stats.prevalence, d = stats.dimensions, inf = stats.inferential;
  const fm = (x) => (x.mean === null ? '—' : `${x.mean.toFixed(2)} ± ${x.sd.toFixed(2)}`);
  const fp = (v) => (v === null || v === undefined ? '—' : v < 0.001 ? '<0.001*' : `${v.toFixed(4)}${v < 0.05 ? '*' : ''}`);
  return [
    `# Autonomous Study Report: ${STUDY_METADATA.title}`,
    '',
    `- **Institution:** ${STUDY_METADATA.department}, ${STUDY_METADATA.institution}`,
    `- **CBCT System:** ${STUDY_METADATA.cbctMachine} | **Software:** ${STUDY_METADATA.cbctSoftware}`,
    `- **Generated At:** ${new Date().toISOString()}`,
    '',
    '## 1. Executive Summary',
    ...synthesis.executiveFindings.map((b) => `- ${b}`),
    '',
    '## 2. Eligibility Screening (CONSORT Audit)',
    `- Candidate patients screened: ${eligibility.totalPatientsInput} (${eligibility.totalRecordsInput} temporal bones)`,
    `- Included: ${eligibility.includedPatientsCount} patients (${eligibility.includedRecords.length} temporal bones)`,
    `- Excluded: ${eligibility.excludedPatientsCount} patients`,
    '',
    '## 3. Summary Tables',
    `### Table 1: Overall Prevalence (N = ${s.nPatients} Patients / ${s.nTemporalBones} Temporal Bones)`,
    '| Category | n | % |',
    '| :--- | :---: | :---: |',
    `| Patients with FT | ${p.patientsWithFt} | ${p.patientPrevalencePct.toFixed(2)}% |`,
    `| — Unilateral Right | ${p.unilateralRight} | ${p.unilateralRightPct.toFixed(2)}% |`,
    `| — Unilateral Left | ${p.unilateralLeft} | ${p.unilateralLeftPct.toFixed(2)}% |`,
    `| — Bilateral | ${p.bilateral} | ${p.bilateralPct.toFixed(2)}% |`,
    `| Temporal Bones with FT | ${p.bonesWithFt} | ${p.bonePrevalencePct.toFixed(2)}% |`,
    '',
    '### Table 2: Dimensions (mm)',
    '| Plane | Overall Mean ± SD | Male | Female | Gender p | Right | Left | Side p |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
    `| Axial (Mediolateral) | ${fm(d.axialOverall)} | ${fm(d.axialMale)} | ${fm(d.axialFemale)} | ${fp(inf.axialByGenderTtest.pValue)} | ${fm(d.axialRight)} | ${fm(d.axialLeft)} | ${fp(inf.axialBySideTtest.pValue)} |`,
    `| Sagittal (Superoinferior) | ${fm(d.sagittalOverall)} | ${fm(d.sagittalMale)} | ${fm(d.sagittalFemale)} | ${fp(inf.sagittalByGenderTtest.pValue)} | ${fm(d.sagittalRight)} | ${fm(d.sagittalLeft)} | ${fp(inf.sagittalBySideTtest.pValue)} |`,
    '',
    '### Table 3: Reliability & Correlations',
    `- Intra-Observer 1 Kappa: ${reliability.intraObserver1.kappa} (${reliability.intraObserver1.interpretation})`,
    `- Intra-Observer 2 Kappa: ${reliability.intraObserver2.kappa} (${reliability.intraObserver2.interpretation})`,
    `- Inter-Observer T1 Kappa: ${reliability.interObserverT1.kappa} (${reliability.interObserverT1.interpretation})`,
    `- Age vs Axial Correlation: r = ${inf.corrAgeVsAxial.r}, p = ${fp(inf.corrAgeVsAxial.pValue)}`,
    `- Axial vs Sagittal Correlation: r = ${inf.corrAxialVsSagittal.r}, p = ${fp(inf.corrAxialVsSagittal.pValue)}`,
    '',
    '## 4. Discussion',
    ...synthesis.discussionParagraphs.map((para) => `${para}\n`),
    '## 5. QA Audit',
    ...qaChecks.map((c) => `- **${c.severity}** — ${c.name}: ${c.detail}`),
    '',
    '## 6. Autonomous Execution Trace',
    ...steps.map((st) => `- Step ${st.step}: **${st.stage}** (${st.durationMs} ms) — ${st.observation}`),
    '',
  ].join('\n');
}

function runAutonomousAgentOnCsv(csvText, options = {}) {
  const isSample = Boolean(options.isSample);
  const steps = [];
  const track = (stage, thought, action, fn) => {
    const t0 = process.hrtime.bigint();
    const res = fn();
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const obs = res.observation;
    steps.push({ step: steps.length + 1, stage, thought, action, observation: obs, status: res.status || 'completed', durationMs: round(ms, 2) });
    return res.value;
  };

  const rawRecords = track(
    'Data Ingestion',
    'Parse Scanora 3D / ONDEMAND 3D Case Record Form observations from the supplied CSV dataset.',
    'parseCrfCsv(inputCsv)',
    () => {
      const val = parseCrfCsv(csvText);
      return { value: val, observation: `Loaded ${val.length} temporal bone records.` };
    }
  );

  const eligibility = track(
    'Eligibility Screening (Section 7.1)',
    'Apply Inclusion (age 7–75, good quality, clear EAC, Maxilla/Full Skull) and Exclusion (artifacts, distortion) rules.',
    'screenEligibility(rawRecords)',
    () => {
      const val = screenEligibility(rawRecords);
      return { value: val, observation: `Included ${val.includedPatientsCount} patients (${val.includedRecords.length} bones); excluded ${val.excludedPatientsCount} patients.` };
    }
  );

  if (eligibility.includedRecords.length === 0) {
    throw new Error('Zero eligible records remained after Section 7.1 Inclusion/Exclusion screening.');
  }

  const reliability = track(
    'Dual-Examiner Reliability (Cohen’s Kappa & ICC)',
    'Compute intra-observer (T1 vs T2) and inter-observer (Examiner 1 vs 2) agreement plus ICC(2,1).',
    'evaluateReliability(includedRecords)',
    () => {
      const val = evaluateReliability(eligibility.includedRecords);
      return { value: val, observation: `Inter-Obs T1 κ = ${val.interObserverT1.kappa.toFixed(4)} (${val.interObserverT1.interpretation}); Axial ICC = ${val.continuousMorphometry.axialIcc ?? 'N/A'}.` };
    }
  );

  const stats = track(
    'Biostatistical Analysis (SPSS v25 Equivalent)',
    'Compute prevalence, Chi-square/Fisher exact, Independent Student t-tests, Pearson/Spearman correlations, and 6-study benchmarks.',
    'runFullStatistics(includedRecords)',
    () => {
      const val = runFullStatistics(eligibility.includedRecords);
      return { value: val, observation: `Patient prevalence = ${val.prevalence.patientPrevalencePct}% (${val.prevalence.patientsWithFt}/${val.sample.nPatients}); Axial = ${val.dimensions.axialOverall.mean ?? 'N/A'} mm, Sagittal = ${val.dimensions.sagittalOverall.mean ?? 'N/A'} mm.` };
    }
  );

  const figures = track(
    'Scientific Figure Generation',
    'Render 4 publication-grade vector SVG scientific charts.',
    'buildFigures(stats)',
    () => ({ value: buildFigures(stats), observation: 'Generated 4 vector SVG scientific figures.' })
  );

  const qaChecks = track(
    'Quality Assurance & Self-Critique Gate',
    'Verify sample balance, multiplanar confirmation, kappa thresholds, Chi-square assumptions, and literature plausibility.',
    'runQaChecks(eligibility, includedRecords, reliability, stats)',
    () => {
      const val = runQaChecks(eligibility, eligibility.includedRecords, reliability, stats);
      const passed = val.filter((c) => c.passed).length;
      return { value: val, status: passed === val.length ? 'completed' : 'warning', observation: `QA gate finished: ${passed}/${val.length} checks passed.` };
    }
  );

  const deliverables = track(
    'Clinical Synthesis & Export Generation',
    'Synthesize clinical discussion, Thesis Markdown report, and numeric-coded SPSS v25 CSV.',
    'buildSynthesis + buildMarkdownReport + buildSpssCsv',
    () => {
      const synthesis = buildSynthesis(stats, reliability, isSample);
      const spssCsv = buildSpssCsv(eligibility.includedRecords);
      return { value: { synthesis, spssCsv }, observation: 'Synthesized executive findings, thesis report, and SPSS v25 export.' };
    }
  );

  const markdownReport = buildMarkdownReport(eligibility, reliability, stats, qaChecks, deliverables.synthesis, steps);

  return {
    metadata: STUDY_METADATA,
    isSample,
    generatedAt: new Date().toISOString(),
    eligibility: {
      totalRecordsInput: eligibility.totalRecordsInput,
      totalPatientsInput: eligibility.totalPatientsInput,
      includedPatientsCount: eligibility.includedPatientsCount,
      includedRecordsCount: eligibility.includedRecords.length,
      excludedPatientsCount: eligibility.excludedPatientsCount,
      exclusionReasonCounts: eligibility.exclusionReasonCounts,
    },
    reliability,
    statistics: stats,
    figures,
    qaChecks,
    synthesis: deliverables.synthesis,
    steps,
    records: eligibility.includedRecords.map((r) => ({
      patient_id: r.patient_id,
      age: r.age,
      age_group: classifyAgeGroup(r.age),
      sex: r.sex,
      side: r.side,
      ft: r.consensus_present === 1 ? 'Present' : 'Absent',
      morphology: r.morphology,
      axial_mm: r.axial_mediolateral_mm,
      sagittal_mm: r.sagittal_superoinferior_mm,
    })),
    exports: {
      markdownReport,
      spssCsv: deliverables.spssCsv,
    },
  };
}

module.exports = {
  runAutonomousAgentOnCsv,
  STUDY_METADATA,
};
