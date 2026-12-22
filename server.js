'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { runAutonomousAgentOnCsv } = require('./lib/ft_engine');
const { analyzePatientCbctScan, generateSampleCbctSlice } = require('./lib/cbct_image_engine');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload exceeds 12 MB limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function sendFile(res, filePath, downloadName = null) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      sendJson(res, 404, { error: 'File not found' });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': content.length,
    };
    if (downloadName) {
      headers['Content-Disposition'] = `attachment; filename="${downloadName}"`;
    }
    res.writeHead(200, headers);
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'GET' && pathname === '/healthz') {
    return sendJson(res, 200, { status: 'ok' });
  }

  if (req.method === 'GET' && pathname === '/api/templates/blank-crf') {
    return sendFile(res, path.join(DATA_DIR, 'blank_crf_template.csv'), 'blank_crf_template.csv');
  }

  if (req.method === 'GET' && pathname === '/api/templates/sample-dataset') {
    return sendFile(res, path.join(DATA_DIR, 'sample_simulated_cohort.csv'), 'sample_simulated_cohort.csv');
  }

  if (req.method === 'GET' && (pathname === '/api/sample-cbct/positive' || pathname === '/api/sample-cbct/intact')) {
    const isPositive = pathname.endsWith('/positive');
    return sendJson(res, 200, {
      sampleCase: isPositive ? 'positive' : 'intact',
      patient: {
        patientId: isPositive ? 'FT-CBCT-101' : 'FT-CBCT-102',
        age: isPositive ? 28 : 44,
        sex: isPositive ? 'Female' : 'Male',
        side: isPositive ? 'Left' : 'Right',
        fovCm: '13x14.5',
        scanRegion: 'Full Skull',
        voxelSpacingMm: 0.2,
        symptoms: isPositive ? ['Otalgia', 'Clicking', 'Tinnitus'] : [],
      },
      planes: {
        axial: generateSampleCbctSlice({ plane: 'axial', hasDefect: isPositive, defectWidthPx: 16, defectHeightPx: 10 }),
        sagittal: generateSampleCbctSlice({ plane: 'sagittal', hasDefect: isPositive, defectWidthPx: 11, defectHeightPx: 12 }),
        coronal: generateSampleCbctSlice({ plane: 'coronal', hasDefect: isPositive, defectWidthPx: 14, defectHeightPx: 10 }),
      },
    });
  }

  if (req.method === 'POST' && pathname === '/api/analyze-cbct-scan') {
    try {
      const raw = await readRequestBody(req, 12 * 1024 * 1024);
      const parsed = JSON.parse(raw || '{}');
      const result = analyzePatientCbctScan(parsed);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Failed to analyze uploaded CBCT scan.' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/analyze-sample') {
    try {
      const sampleCsv = fs.readFileSync(path.join(DATA_DIR, 'sample_simulated_cohort.csv'), 'utf-8');
      const result = runAutonomousAgentOnCsv(sampleCsv, { isSample: true });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Failed to analyze sample dataset.' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/analyze') {
    try {
      const raw = await readRequestBody(req, 6 * 1024 * 1024);
      let csvText = raw;
      const ct = (req.headers['content-type'] || '').toLowerCase();
      if (ct.includes('application/json')) {
        const parsed = JSON.parse(raw || '{}');
        csvText = parsed.csv || '';
      }
      if (!csvText || !csvText.trim()) {
        return sendJson(res, 400, { error: 'Empty CSV input. Please upload a valid Case Record Form CSV file.' });
      }
      const result = runAutonomousAgentOnCsv(csvText, { isSample: false });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Failed to parse or analyze CSV.' });
    }
  }

  if (req.method === 'GET' && (pathname === '/blog' || pathname === '/blog/')) {
    return sendFile(res, path.join(PUBLIC_DIR, 'blog.html'));
  }

  if (req.method === 'GET') {
    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolved = path.resolve(PUBLIC_DIR, relPath);
    if (!resolved.startsWith(PUBLIC_DIR)) {
      return sendJson(res, 403, { error: 'Forbidden' });
    }
    return sendFile(res, resolved);
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
});

server.listen(PORT, HOST, () => {
  console.log(`Foramen Tympanicum Autonomous AI Workbench running at http://localhost:${PORT}`);
});
