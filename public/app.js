'use strict';

// ===========================================================================
// Tab Navigation
// ===========================================================================
const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanels = {
  cohort: document.getElementById('tabPanelCohort'),
  cbct: document.getElementById('tabPanelCbct'),
};

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
    Object.entries(tabPanels).forEach(([k, panel]) => {
      panel.classList.toggle('hidden', k !== target);
    });
  });
});

// ===========================================================================
// Shared Formatting & Download Utilities
// ===========================================================================
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function fmtMeanSd(obj) {
  if (!obj || obj.mean === null || obj.mean === undefined) return '—';
  return `${obj.mean.toFixed(2)} ± ${obj.sd.toFixed(2)}`;
}

function fmtP(p) {
  if (p === null || p === undefined) return '—';
  if (p < 0.001) return '<0.001*';
  return `${p.toFixed(4)}${p < 0.05 ? '*' : ''}`;
}

function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ===========================================================================
// TAB 1: COHORT CSV STUDY AGENT
// ===========================================================================
let uploadedCsvText = '';
let latestResult = null;

const csvFileInput = document.getElementById('csvFileInput');
const dropzone = document.getElementById('dropzone');
const fileLabel = document.getElementById('fileLabel');
const runUploadedBtn = document.getElementById('runUploadedBtn');
const runSampleBtn = document.getElementById('runSampleBtn');
const statusBanner = document.getElementById('statusBanner');
const resultsRoot = document.getElementById('resultsRoot');

function showStatus(msg, isError = false) {
  statusBanner.textContent = msg;
  statusBanner.classList.remove('hidden', 'error');
  if (isError) statusBanner.classList.add('error');
}
function hideStatus() { statusBanner.classList.add('hidden'); }

function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    uploadedCsvText = String(reader.result || '');
    fileLabel.textContent = `Loaded: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    runUploadedBtn.disabled = false;
    showStatus(`Ready to run Autonomous AI Agent on ${file.name}.`);
  };
  reader.readAsText(file);
}

csvFileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});

function renderExplorer() {
  if (!latestResult) return;
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const ft = document.getElementById('ftSelect').value;
  const sex = document.getElementById('sexSelect').value;
  const side = document.getElementById('sideSelect').value;

  const filtered = latestResult.records.filter(
    (r) =>
      (!q || r.patient_id.toLowerCase().includes(q)) &&
      (ft === 'all' || r.ft === ft) &&
      (sex === 'all' || r.sex === sex) &&
      (side === 'all' || r.side === side)
  );
  document.getElementById('explorerCount').textContent = `Showing ${filtered.length} of ${latestResult.records.length} temporal bones`;
  document.getElementById('explorerBody').innerHTML = filtered
    .map(
      (r) => `<tr>
        <td><strong>${esc(r.patient_id)}</strong></td>
        <td>${r.age}</td>
        <td>${esc(r.age_group)}</td>
        <td>${esc(r.sex)}</td>
        <td>${esc(r.side)}</td>
        <td><span class="${r.ft === 'Present' ? 'tag-pos' : 'tag-neg'}">${esc(r.ft)}</span></td>
        <td>${esc(r.morphology)}</td>
        <td>${r.axial_mm === null ? '—' : r.axial_mm.toFixed(2)}</td>
        <td>${r.sagittal_mm === null ? '—' : r.sagittal_mm.toFixed(2)}</td>
      </tr>`
    )
    .join('');
}

['searchInput', 'ftSelect', 'sexSelect', 'sideSelect'].forEach((id) => {
  document.getElementById(id).addEventListener('input', renderExplorer);
});

function renderResults(data) {
  latestResult = data;
  resultsRoot.classList.remove('hidden');

  const badge = document.getElementById('runModeBadge');
  badge.textContent = data.isSample ? 'SIMULATED 100-PATIENT DEMO COHORT' : 'UPLOADED CLINICAL CBCT DATASET';
  badge.className = `pill ${data.isSample ? 'pill-sample' : 'pill-clinical'}`;
  document.getElementById('runTimestamp').textContent = `Completed ${new Date(data.generatedAt).toLocaleString()}`;

  const s = data.statistics.sample;
  const p = data.statistics.prevalence;
  const d = data.statistics.dimensions;
  const rel = data.reliability;
  const risk = data.statistics.clinicalRisk;
  const elig = data.eligibility;

  document.getElementById('kpiGrid').innerHTML = [
    ['Patient Prevalence', `${p.patientPrevalencePct.toFixed(1)}%`, `${p.patientsWithFt} of ${s.nPatients} patients (Bones: ${p.bonePrevalencePct.toFixed(1)}%)`],
    ['Axial Mediolateral', fmtMeanSd(d.axialOverall), 'mm (Mean ± SD)'],
    ['Sagittal Superoinferior', fmtMeanSd(d.sagittalOverall), 'mm (Mean ± SD)'],
    ['Inter-Observer Kappa', rel.interObserverT1.kappa.toFixed(3), `${rel.interObserverT1.interpretation} (T1 Agreement)`],
    ['Arthroscopy Risk (>=3 mm)', `${risk.highRiskBonesCount}`, `temporal bones (${risk.highRiskPatientsCount} patients)`],
    ['Eligibility Screened', `${elig.includedPatientsCount}/${elig.totalPatientsInput}`, `${elig.excludedPatientsCount} excluded per Sec 7.1`],
  ]
    .map(
      ([lbl, val, sub]) =>
        `<div class="kpi"><div class="label">${esc(lbl)}</div><div class="value">${esc(val)}</div><div class="sub">${esc(sub)}</div></div>`
    )
    .join('');

  document.getElementById('traceBody').innerHTML = data.steps
    .map(
      (st) => `<tr>
        <td>${st.step}</td>
        <td><strong>${esc(st.stage)}</strong></td>
        <td>${esc(st.thought)}</td>
        <td>${esc(st.observation)}</td>
        <td>${st.durationMs.toFixed(1)} ms</td>
      </tr>`
    )
    .join('');

  document.getElementById('chart1').innerHTML = data.figures.fig1Prevalence;
  document.getElementById('chart2').innerHTML = data.figures.fig2Dimensions;
  document.getElementById('chart3').innerHTML = data.figures.fig3Correlation;
  document.getElementById('chart4').innerHTML = data.figures.fig4Literature;

  document.getElementById('table1').innerHTML = `
    <thead><tr><th>Category</th><th>n</th><th>%</th></tr></thead>
    <tbody>
      <tr><td><strong>Patients with FT (At least one side)</strong></td><td>${p.patientsWithFt}</td><td>${p.patientPrevalencePct.toFixed(2)}%</td></tr>
      <tr><td>— Unilateral Right</td><td>${p.unilateralRight}</td><td>${p.unilateralRightPct.toFixed(2)}%</td></tr>
      <tr><td>— Unilateral Left</td><td>${p.unilateralLeft}</td><td>${p.unilateralLeftPct.toFixed(2)}%</td></tr>
      <tr><td>— Bilateral</td><td>${p.bilateral}</td><td>${p.bilateralPct.toFixed(2)}%</td></tr>
      <tr><td><strong>Temporal Bones with FT (of ${s.nTemporalBones})</strong></td><td>${p.bonesWithFt}</td><td>${p.bonePrevalencePct.toFixed(2)}%</td></tr>
      <tr><td>— Right / Left Temporal Bones</td><td>${p.rightBonesFt} / ${p.leftBonesFt}</td><td>${p.rightBonesPct.toFixed(1)}% / ${p.leftBonesPct.toFixed(1)}%</td></tr>
    </tbody>`;

  const inf = data.statistics.inferential;
  document.getElementById('table2').innerHTML = `
    <thead><tr><th>Group</th><th>FT Present n (%)</th><th>Total</th><th>Test</th><th>p-value</th></tr></thead>
    <tbody>
      <tr><td><strong>Male</strong></td><td>${p.maleFt} (${p.malePrevalencePct.toFixed(1)}%)</td><td>${s.nMales}</td><td>${esc(inf.genderVsFtChi2.recommendedTest)}</td><td>${fmtP(inf.genderVsFtChi2.recommendedP)}</td></tr>
      <tr><td><strong>Female</strong></td><td>${p.femaleFt} (${p.femalePrevalencePct.toFixed(1)}%)</td><td>${s.nFemales}</td><td>t-test check (t=${inf.genderVsFtTtest.tStat ?? '—'})</td><td>${fmtP(inf.genderVsFtTtest.pValue)}</td></tr>
      ${p.byAgeGroup
        .map(
          (g, idx) =>
            `<tr><td><strong>${esc(g.ageGroup)}</strong></td><td>${g.ftPresent} (${g.prevalencePct.toFixed(1)}%)</td><td>${g.total}</td><td>${idx === 0 ? `Chi-square (${inf.ageGroupVsFtChi2.chi2 ?? 0})` : '—'}</td><td>${idx === 0 ? fmtP(inf.ageGroupVsFtChi2.recommendedP) : '—'}</td></tr>`
        )
        .join('')}
    </tbody>`;

  document.getElementById('table3').innerHTML = `
    <thead><tr><th>Plane</th><th>Overall</th><th>Male / Female</th><th>Sex p</th><th>Right / Left</th><th>Side p</th></tr></thead>
    <tbody>
      <tr><td><strong>Axial (mm)</strong></td><td>${fmtMeanSd(d.axialOverall)}</td><td>${fmtMeanSd(d.axialMale)} / ${fmtMeanSd(d.axialFemale)}</td><td>${fmtP(inf.axialByGenderTtest.pValue)}</td><td>${fmtMeanSd(d.axialRight)} / ${fmtMeanSd(d.axialLeft)}</td><td>${fmtP(inf.axialBySideTtest.pValue)}</td></tr>
      <tr><td><strong>Sagittal (mm)</strong></td><td>${fmtMeanSd(d.sagittalOverall)}</td><td>${fmtMeanSd(d.sagittalMale)} / ${fmtMeanSd(d.sagittalFemale)}</td><td>${fmtP(inf.sagittalByGenderTtest.pValue)}</td><td>${fmtMeanSd(d.sagittalRight)} / ${fmtMeanSd(d.sagittalLeft)}</td><td>${fmtP(inf.sagittalBySideTtest.pValue)}</td></tr>
    </tbody>`;

  document.getElementById('table4').innerHTML = `
    <thead><tr><th>Metric</th><th>Statistic</th><th>p-value</th><th>Interpretation</th></tr></thead>
    <tbody>
      <tr><td>Intra-Observer 1 (T1 vs T2)</td><td>&kappa; = ${rel.intraObserver1.kappa.toFixed(4)}</td><td>${fmtP(rel.intraObserver1.pValue)}</td><td>${esc(rel.intraObserver1.interpretation)}</td></tr>
      <tr><td>Intra-Observer 2 (T1 vs T2)</td><td>&kappa; = ${rel.intraObserver2.kappa.toFixed(4)}</td><td>${fmtP(rel.intraObserver2.pValue)}</td><td>${esc(rel.intraObserver2.interpretation)}</td></tr>
      <tr><td>Inter-Observer (Examiner 1 vs 2, T1)</td><td>&kappa; = ${rel.interObserverT1.kappa.toFixed(4)}</td><td>${fmtP(rel.interObserverT1.pValue)}</td><td>${esc(rel.interObserverT1.interpretation)}</td></tr>
      <tr><td>Morphometry ICC (Axial / Sagittal)</td><td>${rel.continuousMorphometry.axialIcc ?? '—'} / ${rel.continuousMorphometry.sagittalIcc ?? '—'}</td><td>—</td><td>MAE: ${rel.continuousMorphometry.axialMaeMm ?? '—'} / ${rel.continuousMorphometry.sagittalMaeMm ?? '—'} mm</td></tr>
      <tr><td>Pearson: Age vs Axial (mm)</td><td>r = ${inf.corrAgeVsAxial.r ?? '—'} (&rho; = ${inf.corrAgeVsAxial.spearmanRho ?? '—'})</td><td>${fmtP(inf.corrAgeVsAxial.pValue)}</td><td>${inf.corrAgeVsAxial.significant ? 'Significant' : 'Not significant'}</td></tr>
      <tr><td>Pearson: Axial vs Sagittal (mm)</td><td>r = ${inf.corrAxialVsSagittal.r ?? '—'}</td><td>${fmtP(inf.corrAxialVsSagittal.pValue)}</td><td>${inf.corrAxialVsSagittal.significant ? 'Significant' : 'Not significant'}</td></tr>
    </tbody>`;

  document.getElementById('findingsList').innerHTML = data.synthesis.executiveFindings.map((b) => `<li>${esc(b)}</li>`).join('');
  document.getElementById('discussionBox').innerHTML = data.synthesis.discussionParagraphs.map((para) => `<p>${esc(para)}</p>`).join('');

  const exclReasons = Object.entries(elig.exclusionReasonCounts || {}).map(([k, v]) => `${esc(k)} (${v})`).join(' · ');
  document.getElementById('consortSummary').innerHTML = `<strong>CONSORT Screening:</strong> Screened <strong>${elig.totalPatientsInput}</strong> candidate patients (${elig.totalRecordsInput} temporal bones) &rarr; Included <strong>${elig.includedPatientsCount}</strong> (${elig.includedRecordsCount} temporal bones), Excluded <strong>${elig.excludedPatientsCount}</strong>.${exclReasons ? `<br><span class="muted-sm">Exclusion breakdown: ${exclReasons}</span>` : ''}`;

  document.getElementById('qaGrid').innerHTML = data.qaChecks
    .map((c) => `<div class="qa-item"><span class="badge badge-${c.severity.toLowerCase()}">${esc(c.severity)}</span><div><strong>${esc(c.name)}</strong><p>${esc(c.detail)}</p></div></div>`)
    .join('');

  renderExplorer();
}

async function runAnalysis(endpoint, payload) {
  runSampleBtn.disabled = true;
  runUploadedBtn.disabled = true;
  showStatus('Running 7-stage Autonomous AI Research Agent...');
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Analysis failed.');
    hideStatus();
    renderResults(data);
  } catch (err) {
    showStatus(err.message || 'Unexpected error during analysis.', true);
  } finally {
    runSampleBtn.disabled = false;
    runUploadedBtn.disabled = !uploadedCsvText;
  }
}

runSampleBtn.addEventListener('click', () => runAnalysis('/api/analyze-sample'));
runUploadedBtn.addEventListener('click', () => runAnalysis('/api/analyze', { csv: uploadedCsvText }));

document.getElementById('downloadReportBtn').addEventListener('click', () => {
  if (latestResult) downloadBlob('STUDY_REPORT.md', latestResult.exports.markdownReport, 'text/markdown;charset=utf-8');
});
document.getElementById('downloadSpssBtn').addEventListener('click', () => {
  if (latestResult) downloadBlob('spss_ready_dataset.csv', latestResult.exports.spssCsv, 'text/csv;charset=utf-8');
});
document.getElementById('downloadTraceBtn').addEventListener('click', () => {
  if (!latestResult) return;
  const copy = { ...latestResult };
  delete copy.figures;
  delete copy.exports;
  downloadBlob('agent_execution_trace.json', JSON.stringify(copy, null, 2), 'application/json;charset=utf-8');
});

// ===========================================================================
// TAB 2: RAW CBCT SCAN AI ANALYZER
// ===========================================================================
const cbctPlanes = { axial: null, sagittal: null, coronal: null };
let latestCbctReport = null;

const runCbctAnalysisBtn = document.getElementById('runCbctAnalysisBtn');
const clearCbctBtn = document.getElementById('clearCbctBtn');
const cbctStatusBanner = document.getElementById('cbctStatusBanner');
const cbctReportRoot = document.getElementById('cbctReportRoot');

function showCbctStatus(msg, isError = false) {
  cbctStatusBanner.textContent = msg;
  cbctStatusBanner.classList.remove('hidden', 'error');
  if (isError) cbctStatusBanner.classList.add('error');
}
function hideCbctStatus() { cbctStatusBanner.classList.add('hidden'); }

function setPlaneSlice(planeName, sliceObj, labelText) {
  cbctPlanes[planeName] = sliceObj;
  const cap = planeName.charAt(0).toUpperCase() + planeName.slice(1);
  const canvas = document.getElementById(`preview${cap}`);
  const placeholder = document.getElementById(`placeholder${cap}`);
  const info = document.getElementById(`info${cap}`);

  window.CbctDicomTools.renderCbctCanvas(canvas, sliceObj, null);
  canvas.classList.remove('hidden');
  placeholder.classList.add('hidden');
  info.textContent = labelText;

  if (sliceObj.voxelSpacingMm) {
    document.getElementById('cbctVoxelMm').value = sliceObj.voxelSpacingMm;
  }
  if (sliceObj.patientAge) document.getElementById('cbctAge').value = sliceObj.patientAge;
  if (sliceObj.patientSex) document.getElementById('cbctSex').value = sliceObj.patientSex;

  runCbctAnalysisBtn.disabled = !cbctPlanes.axial;
}

function wirePlaneUploader(planeName) {
  const cap = planeName.charAt(0).toUpperCase() + planeName.slice(1);
  const input = document.getElementById(`input${cap}`);
  const drop = document.getElementById(`drop${cap}`);

  const processFile = async (file) => {
    if (!file) return;
    showCbctStatus(`Decoding ${planeName} scan (${file.name})...`);
    try {
      const decoded = await window.CbctDicomTools.decodeCbctUploadFile(file);
      const spacingNote = decoded.voxelSpacingMm ? ` · DICOM spacing ${decoded.voxelSpacingMm} mm/px` : '';
      setPlaneSlice(
        planeName,
        decoded,
        `${file.name} (${decoded.width}×${decoded.height}px${spacingNote})`
      );
      hideCbctStatus();
    } catch (err) {
      showCbctStatus(err.message || `Failed to read ${planeName} file.`, true);
    }
  };

  input.addEventListener('change', (e) => processFile(e.target.files[0]));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('dragover');
    if (e.dataTransfer.files.length) processFile(e.dataTransfer.files[0]);
  });
}

['axial', 'sagittal', 'coronal'].forEach(wirePlaneUploader);

function resetCbctScans() {
  ['axial', 'sagittal', 'coronal'].forEach((p) => {
    cbctPlanes[p] = null;
    const cap = p.charAt(0).toUpperCase() + p.slice(1);
    document.getElementById(`preview${cap}`).classList.add('hidden');
    document.getElementById(`placeholder${cap}`).classList.remove('hidden');
    document.getElementById(`input${cap}`).value = '';
    document.getElementById(`info${cap}`).textContent =
      p === 'axial' ? 'No axial slice loaded' : 'Optional slice';
  });
  runCbctAnalysisBtn.disabled = true;
  cbctReportRoot.classList.add('hidden');
  hideCbctStatus();
}
clearCbctBtn.addEventListener('click', resetCbctScans);

async function loadSampleCbctCase(kind) {
  showCbctStatus(`Loading sample ${kind} multiplanar CBCT slices...`);
  try {
    const res = await fetch(`/api/sample-cbct/${kind}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load sample CBCT slices.');

    document.getElementById('cbctPatientId').value = data.patient.patientId;
    document.getElementById('cbctAge').value = data.patient.age;
    document.getElementById('cbctSex').value = data.patient.sex;
    document.getElementById('cbctSide').value = data.patient.side;
    document.getElementById('cbctFov').value = data.patient.fovCm;
    document.getElementById('cbctVoxelMm').value = data.patient.voxelSpacingMm;
    document.getElementById('cbctDistortion').checked = false;
    document.getElementById('cbctArtifacts').checked = false;

    const symSet = new Set(data.patient.symptoms || []);
    document.querySelectorAll('.cbct-symptom').forEach((chk) => {
      chk.checked = symSet.has(chk.value);
    });

    setPlaneSlice('axial', data.planes.axial, `Sample ${kind} Axial CBCT (200×200px · 0.20 mm/px)`);
    setPlaneSlice('sagittal', data.planes.sagittal, `Sample ${kind} Sagittal CBCT (200×200px · 0.20 mm/px)`);
    setPlaneSlice('coronal', data.planes.coronal, `Sample ${kind} Coronal CBCT (200×200px · 0.20 mm/px)`);

    await executeCbctAiAnalysis();
  } catch (err) {
    showCbctStatus(err.message || 'Could not load sample CBCT case.', true);
  }
}

document.getElementById('loadSamplePosBtn').addEventListener('click', () => loadSampleCbctCase('positive'));
document.getElementById('loadSampleNegBtn').addEventListener('click', () => loadSampleCbctCase('intact'));

function renderCbctReport(report) {
  latestCbctReport = report;
  cbctReportRoot.classList.remove('hidden');

  const diag = report.diagnosis;
  const risk = report.clinicalAssessment;
  const banner = document.getElementById('cbctVerdictBanner');
  banner.className = `verdict-banner verdict-${risk.riskLevel.toLowerCase()}`;
  banner.innerHTML = `
    <h2>${esc(diag.status)}</h2>
    <p><strong>${esc(risk.riskBadge)}</strong> &mdash; Patient ${esc(report.patient.patientId)} (${report.patient.age ?? '?'}y ${esc(report.patient.sex)}, ${esc(report.patient.side)} Temporal Bone)</p>
  `;

  const eligBadge = document.getElementById('cbctEligibilityBadge');
  eligBadge.textContent = report.eligibility.eligible ? 'SECTION 7.1 ELIGIBLE' : 'SECTION 7.1 FLAGGED / EXCLUDED';
  eligBadge.className = `pill ${report.eligibility.eligible ? 'pill-clinical' : 'pill-warn'}`;
  document.getElementById('cbctReportMeta').textContent = `Analyzed ${new Date(report.generatedAt).toLocaleString()} · Voxel ${report.patient.voxelSpacingMm} mm/px`;

  document.getElementById('cbctKpiGrid').innerHTML = [
    ['FT Status', diag.present ? 'PRESENT' : 'ABSENT', `${diag.planesPositive}/${diag.planesProvided} uploaded planes positive`],
    ['Mediolateral (Axial)', diag.mediolateralMm !== null ? `${diag.mediolateralMm.toFixed(2)} mm` : '—', 'Widest axial span (Akbulut A [5])'],
    ['Superoinferior (Sagittal)', diag.superoinferiorMm !== null ? `${diag.superoinferiorMm.toFixed(2)} mm` : '—', 'Max sagittal height (Akbulut A [5])'],
    ['Morphology & Confidence', diag.morphology, `AI Confidence: ${(diag.confidenceScore * 100).toFixed(0)}% (Deniz [3])`],
  ]
    .map(([l, v, sub]) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value">${esc(v)}</div><div class="sub">${esc(sub)}</div></div>`)
    .join('');

  // Render annotated multiplanar canvases
  const grid = document.getElementById('annotatedPlanesGrid');
  grid.innerHTML = '';
  for (const planeKey of ['axial', 'sagittal', 'coronal']) {
    const pRes = report.planes[planeKey];
    const srcSlice = cbctPlanes[planeKey];
    if (!pRes || !srcSlice) continue;

    const card = document.createElement('div');
    card.className = 'annotated-card';
    const title = planeKey.charAt(0).toUpperCase() + planeKey.slice(1) + ' Reconstruction';
    card.innerHTML = `
      <h4>${esc(title)} — ${pRes.defectDetected ? 'Defect Detected' : 'Intact Cortex'}</h4>
      <canvas></canvas>
      <p>${esc(pRes.note)}</p>
      <p><strong>Threshold:</strong> ${pRes.thresholdUsed} &bull; <strong>Span:</strong> ${pRes.widthMm.toFixed(2)} &times; ${pRes.heightMm.toFixed(2)} mm &bull; <strong>Area:</strong> ${pRes.areaMm2.toFixed(2)} mm&sup2;</p>
    `;
    grid.appendChild(card);
    window.CbctDicomTools.renderCbctCanvas(card.querySelector('canvas'), srcSlice, pRes);
  }

  document.getElementById('cbctAlertsBox').innerHTML =
    (report.eligibility.issues.length
      ? `<div class="alert-callout"><strong>Protocol Screening Alert:</strong> ${esc(report.eligibility.issues.join(' '))}</div>`
      : '') +
    risk.surgicalAlerts.map((a) => `<div class="alert-callout">${esc(a)}</div>`).join('');

  document.getElementById('cbctRecommendationsList').innerHTML = risk.recommendations
    .map((r) => `<li>${esc(r)}</li>`)
    .join('');

  document.getElementById('cbctLitTable').innerHTML = `
    <thead><tr><th>Reference Study</th><th>Published Axial / Sagittal</th><th>Patient Delta</th></tr></thead>
    <tbody>
      ${risk.literatureComparison
        .map(
          (b) => `<tr>
            <td><strong>${esc(b.study)}</strong></td>
            <td>${b.publishedAxialMm.toFixed(2)} / ${b.publishedSagittalMm.toFixed(2)} mm</td>
            <td>${
              b.patientDeltaAxialMm !== null
                ? `${b.patientDeltaAxialMm >= 0 ? '+' : ''}${b.patientDeltaAxialMm.toFixed(2)} / ${b.patientDeltaSagittalMm >= 0 ? '+' : ''}${b.patientDeltaSagittalMm.toFixed(2)} mm`
                : 'Intact (0 mm)'
            }</td>
          </tr>`
        )
        .join('')}
    </tbody>`;

  document.getElementById('cbctTraceBody').innerHTML = report.steps
    .map(
      (st) => `<tr>
        <td>${st.step}</td>
        <td><strong>${esc(st.stage)}</strong></td>
        <td>${esc(st.thought)}</td>
        <td>${esc(st.observation)}</td>
        <td>${st.durationMs.toFixed(1)} ms</td>
      </tr>`
    )
    .join('');
}

async function executeCbctAiAnalysis() {
  if (!cbctPlanes.axial) {
    showCbctStatus('Please upload an Axial CBCT slice first (or click Load Sample Positive CBCT).', true);
    return;
  }
  runCbctAnalysisBtn.disabled = true;
  showCbctStatus('Running 6-stage Multiplanar AI CBCT Analysis...');

  const fovVal = document.getElementById('cbctFov').value;
  const voxelMm = Number(document.getElementById('cbctVoxelMm').value || 0.2);
  const useAuto = document.getElementById('cbctAutoThresh').checked;
  const symptoms = Array.from(document.querySelectorAll('.cbct-symptom:checked')).map((el) => el.value);

  const payload = {
    patient: {
      patientId: document.getElementById('cbctPatientId').value.trim() || 'FT-NEW',
      age: Number(document.getElementById('cbctAge').value),
      sex: document.getElementById('cbctSex').value,
      side: document.getElementById('cbctSide').value,
      fovCm: fovVal,
      scanRegion: fovVal === '13x14.5' ? 'Full Skull' : 'Maxilla',
      voxelSpacingMm: voxelMm,
      boneThreshold: useAuto ? null : Number(document.getElementById('cbctThreshold').value),
      hasDistortion: document.getElementById('cbctDistortion').checked,
      hasArtifacts: document.getElementById('cbctArtifacts').checked,
      symptoms,
    },
    planes: {
      axial: {
        width: cbctPlanes.axial.width,
        height: cbctPlanes.axial.height,
        pixels: cbctPlanes.axial.pixels,
        voxelSpacingMm: cbctPlanes.axial.voxelSpacingMm || voxelMm,
      },
      sagittal: cbctPlanes.sagittal
        ? {
            width: cbctPlanes.sagittal.width,
            height: cbctPlanes.sagittal.height,
            pixels: cbctPlanes.sagittal.pixels,
            voxelSpacingMm: cbctPlanes.sagittal.voxelSpacingMm || voxelMm,
          }
        : null,
      coronal: cbctPlanes.coronal
        ? {
            width: cbctPlanes.coronal.width,
            height: cbctPlanes.coronal.height,
            pixels: cbctPlanes.coronal.pixels,
            voxelSpacingMm: cbctPlanes.coronal.voxelSpacingMm || voxelMm,
          }
        : null,
    },
  };

  try {
    const res = await fetch('/api/analyze-cbct-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'CBCT analysis failed.');
    hideCbctStatus();
    renderCbctReport(data);
  } catch (err) {
    showCbctStatus(err.message || 'Error analyzing CBCT scan.', true);
  } finally {
    runCbctAnalysisBtn.disabled = !cbctPlanes.axial;
  }
}

runCbctAnalysisBtn.addEventListener('click', executeCbctAiAnalysis);

document.getElementById('downloadCbctReportBtn').addEventListener('click', () => {
  if (!latestCbctReport) return;
  downloadBlob(
    `CBCT_AI_REPORT_${latestCbctReport.patient.patientId}.md`,
    latestCbctReport.exports.markdownReport,
    'text/markdown;charset=utf-8'
  );
});
document.getElementById('downloadCbctCrfBtn').addEventListener('click', () => {
  if (!latestCbctReport) return;
  downloadBlob(
    `CRF_ROW_${latestCbctReport.patient.patientId}.csv`,
    latestCbctReport.exports.crfCsv,
    'text/csv;charset=utf-8'
  );
});
document.getElementById('printCbctReportBtn').addEventListener('click', () => window.print());

// Auto-run the calibrated sample cohort on Tab 1 load so the app immediately shows live AI results
runAnalysis('/api/analyze-sample');
