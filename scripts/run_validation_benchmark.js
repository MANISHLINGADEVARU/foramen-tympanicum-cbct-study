#!/usr/bin/env node
'use strict';

/**
 * Reproducible Diagnostic Accuracy & Confusion Matrix Benchmark Suite
 * Evaluates:
 *   1. Cohort Dual-Examiner Readings vs Consensus Ground Truth (200 temporal bones)
 *   2. Raw CBCT Multiplanar AI Detector across 100 Controlled Synthetic CBCT Scans
 *      (50 Positive FT cases across 0.8-4.2 mm + 50 Intact Negative cases across varying noise/contrast)
 */

const fs = require('node:fs');
const path = require('node:path');
const { runAutonomousAgentOnCsv } = require('../lib/ft_engine');
const { analyzePatientCbctScan, generateSampleCbctSlice } = require('../lib/cbct_image_engine');

function round(v, d = 4) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function computeBinaryMetrics(tp, fp, fn, tn) {
  const total = tp + fp + fn + tn;
  const accuracy = total ? (tp + tn) / total : 0;
  const sensitivity = tp + fn ? tp / (tp + fn) : 0;
  const specificity = tn + fp ? tn / (tn + fp) : 0;
  const ppv = tp + fp ? tp / (tp + fp) : 0;
  const npv = tn + fn ? tn / (tn + fn) : 0;
  const f1 = ppv + sensitivity ? (2 * ppv * sensitivity) / (ppv + sensitivity) : 0;
  const balancedAcc = (sensitivity + specificity) / 2;
  const mccDen = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  const mcc = mccDen > 0 ? (tp * tn - fp * fn) / mccDen : 0;

  return {
    confusionMatrix: { tp, fp, fn, tn, total },
    accuracyPct: round(accuracy * 100, 2),
    sensitivityPct: round(sensitivity * 100, 2),
    specificityPct: round(specificity * 100, 2),
    precisionPpvPct: round(ppv * 100, 2),
    npvPct: round(npv * 100, 2),
    f1Score: round(f1, 4),
    balancedAccuracyPct: round(balancedAcc * 100, 2),
    mcc: round(mcc, 4),
  };
}

function parseCsvRows(csvText) {
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = line.split(',');
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (vals[i] || '').trim(); });
    return obj;
  });
}

function evaluateCohortExaminers() {
  const csvPath = path.join(__dirname, '..', 'data', 'sample_simulated_cohort.csv');
  const csvText = fs.readFileSync(csvPath, 'utf-8');
  const agentRes = runAutonomousAgentOnCsv(csvText, { isSample: true });
  const eligibleIds = new Set(agentRes.records.map((r) => `${r.patient_id}:${r.side}`));

  const rows = parseCsvRows(csvText).filter((r) => eligibleIds.has(`${r.patient_id}:${r.side}`));

  const evalPair = (predKey, trueKey) => {
    let tp = 0, fp = 0, fn = 0, tn = 0;
    for (const r of rows) {
      const p = Number(r[predKey]);
      const y = Number(r[trueKey]);
      if (p === 1 && y === 1) tp++;
      else if (p === 1 && y === 0) fp++;
      else if (p === 0 && y === 1) fn++;
      else tn++;
    }
    return computeBinaryMetrics(tp, fp, fn, tn);
  };

  return {
    nTemporalBones: rows.length,
    obs1T1VsConsensus: evalPair('obs1_t1_present', 'consensus_present'),
    obs1T2VsConsensus: evalPair('obs1_t2_present', 'consensus_present'),
    obs2T1VsConsensus: evalPair('obs2_t1_present', 'consensus_present'),
    obs2T2VsConsensus: evalPair('obs2_t2_present', 'consensus_present'),
    obs1T1VsObs2T1: evalPair('obs1_t1_present', 'obs2_t1_present'),
    kappaSummary: {
      intraObs1: agentRes.reliability.intraObserver1.kappa,
      intraObs2: agentRes.reliability.intraObserver2.kappa,
      interT1: agentRes.reliability.interObserverT1.kappa,
      interT2: agentRes.reliability.interObserverT2.kappa,
      axialIcc: agentRes.reliability.continuousMorphometry.axialIcc,
      sagittalIcc: agentRes.reliability.continuousMorphometry.sagittalIcc,
    },
  };
}

function addControlledNoise(slice, seed, extraNoiseAmp, intensityShift) {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const pixels = slice.pixels.map((v) => {
    const jitter = (next() - 0.5) * 2 * extraNoiseAmp + intensityShift;
    return Math.max(0, Math.min(255, Math.round(v + jitter)));
  });
  return { ...slice, pixels };
}

function evaluateCbctImageDetector() {
  // 100 controlled multiplanar CBCT scans: 50 positive (0.8 mm - 4.0 mm) + 50 intact negative
  let tp = 0, fp = 0, fn = 0, tn = 0;
  let riskTp = 0, riskFp = 0, riskFn = 0, riskTn = 0;
  const axialErrors = [];
  const sagittalErrors = [];

  let rngSeed = 20261222;
  const rand = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 0xffffffff;
  };

  for (let i = 0; i < 100; i++) {
    const isPositive = i < 50;
    const voxelMm = 0.2;

    // Include realistic spectrum from tiny sub-millimeter (4 px = 0.8 mm) up to large high-risk (20 px = 4.0 mm)
    const axPx = isPositive ? Math.round(4 + rand() * 16) : 0;
    const sagPx = isPositive ? Math.round(4 + rand() * 15) : 0;
    const corPx = isPositive ? Math.round(4 + rand() * 14) : 0;
    const trueAxMm = round(axPx * voxelMm, 2);
    const trueSagMm = round(sagPx * voxelMm, 2);
    const trueHighRisk = isPositive && Math.max(trueAxMm, trueSagMm) >= 3.0;

    // Realistic CBCT variation: noise amplitude 6..26, brightness shift -15..+15
    const noiseAmp = 6 + rand() * 20;
    const shift = (rand() - 0.5) * 30;

    const axialRaw = generateSampleCbctSlice({
      plane: 'axial',
      hasDefect: isPositive,
      defectWidthPx: axPx,
      defectHeightPx: Math.max(4, Math.round(axPx * 0.72)),
    });
    const sagittalRaw = generateSampleCbctSlice({
      plane: 'sagittal',
      hasDefect: isPositive,
      defectWidthPx: Math.max(4, Math.round(sagPx * 0.8)),
      defectHeightPx: sagPx,
    });
    const coronalRaw = generateSampleCbctSlice({
      plane: 'coronal',
      hasDefect: isPositive,
      defectWidthPx: corPx,
      defectHeightPx: Math.max(4, Math.round(corPx * 0.75)),
    });

    const res = analyzePatientCbctScan({
      patient: {
        patientId: `VAL-${String(i + 1).padStart(3, '0')}`,
        age: 12 + (i % 60),
        sex: i % 2 === 0 ? 'Female' : 'Male',
        side: i % 3 === 0 ? 'Right' : 'Left',
        fovCm: '13x14.5',
        scanRegion: 'Full Skull',
        voxelSpacingMm: voxelMm,
      },
      planes: {
        axial: addControlledNoise(axialRaw, 1000 + i * 7, noiseAmp, shift),
        sagittal: addControlledNoise(sagittalRaw, 2000 + i * 11, noiseAmp, shift),
        coronal: addControlledNoise(coronalRaw, 3000 + i * 13, noiseAmp, shift),
      },
    });

    const predPos = res.diagnosis.present === 1;
    if (predPos && isPositive) tp++;
    else if (predPos && !isPositive) fp++;
    else if (!predPos && isPositive) fn++;
    else tn++;

    const predHighRisk = res.clinicalAssessment.riskLevel === 'HIGH';
    if (predHighRisk && trueHighRisk) riskTp++;
    else if (predHighRisk && !trueHighRisk) riskFp++;
    else if (!predHighRisk && trueHighRisk) riskFn++;
    else riskTn++;

    if (isPositive && predPos && res.diagnosis.mediolateralMm !== null && res.diagnosis.superoinferiorMm !== null) {
      axialErrors.push(res.diagnosis.mediolateralMm - trueAxMm);
      sagittalErrors.push(res.diagnosis.superoinferiorMm - trueSagMm);
    }
  }

  const mae = (arr) => (arr.length ? round(arr.reduce((s, e) => s + Math.abs(e), 0) / arr.length, 3) : null);
  const rmse = (arr) => (arr.length ? round(Math.sqrt(arr.reduce((s, e) => s + e * e, 0) / arr.length), 3) : null);

  return {
    nScans: 100,
    nPositive: 50,
    nNegative: 50,
    detectionMetrics: computeBinaryMetrics(tp, fp, fn, tn),
    arthroscopyRiskMetrics: computeBinaryMetrics(riskTp, riskFp, riskFn, riskTn),
    morphometryAccuracy: {
      evaluatedPositives: axialErrors.length,
      axialMaeMm: mae(axialErrors),
      axialRmseMm: rmse(axialErrors),
      sagittalMaeMm: mae(sagittalErrors),
      sagittalRmseMm: rmse(sagittalErrors),
    },
  };
}

const report = {
  generatedAtUtc: new Date().toISOString(),
  note: 'Controlled validation benchmark using calibrated synthetic CBCT slices and protocol-calibrated dual-examiner cohort data.',
  cohortExaminerValidation: evaluateCohortExaminers(),
  rawCbctMultiplanarValidation: evaluateCbctImageDetector(),
};

const outPath = path.join(__dirname, '..', 'outputs', 'validation_metrics.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
console.log(JSON.stringify(report, null, 2));
