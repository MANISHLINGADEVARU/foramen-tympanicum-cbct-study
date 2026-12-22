'use strict';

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

function hideStatus() {
  statusBanner.classList.add('hidden');
}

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

  document.getElementById('findingsList').innerHTML = data.synthesis.executiveFindings
    .map((b) => `<li>${esc(b)}</li>`)
    .join('');
  document.getElementById('discussionBox').innerHTML = data.synthesis.discussionParagraphs
    .map((para) => `<p>${esc(para)}</p>`)
    .join('');

  const exclReasons = Object.entries(elig.exclusionReasonCounts || {})
    .map(([k, v]) => `${esc(k)} (${v})`)
    .join(' · ');
  document.getElementById('consortSummary').innerHTML = `<strong>CONSORT Screening:</strong> Screened <strong>${elig.totalPatientsInput}</strong> candidate patients (${elig.totalRecordsInput} temporal bones) &rarr; Included <strong>${elig.includedPatientsCount}</strong> (${elig.includedRecordsCount} temporal bones), Excluded <strong>${elig.excludedPatientsCount}</strong>.${exclReasons ? `<br><span class="muted-sm">Exclusion breakdown: ${exclReasons}</span>` : ''}`;

  document.getElementById('qaGrid').innerHTML = data.qaChecks
    .map(
      (c) => `<div class="qa-item"><span class="badge badge-${c.severity.toLowerCase()}">${esc(c.severity)}</span><div><strong>${esc(c.name)}</strong><p>${esc(c.detail)}</p></div></div>`
    )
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

// Auto-run the calibrated sample cohort on first load so visitors immediately see live AI results
runAnalysis('/api/analyze-sample');
