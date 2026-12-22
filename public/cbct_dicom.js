'use strict';

/**
 * Browser-side Raw DICOM (.dcm) Part 10 & Standard Image (PNG/JPG/BMP/WebP) CBCT Decoder + Canvas Annotator.
 * Zero external dependencies. Extracts grayscale pixels, auto-detects DICOM PixelSpacing (mm/px),
 * and renders anatomical caliper overlays onto HTML5 canvases.
 */

const EXPLICIT_LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);
const ALL_VRS = new Set([
  'AE', 'AS', 'AT', 'CS', 'DA', 'DS', 'DT', 'FL', 'FD', 'IS', 'LO', 'LT',
  'OB', 'OD', 'OF', 'OL', 'OW', 'PN', 'SH', 'SL', 'SQ', 'SS', 'ST', 'TM',
  'UC', 'UI', 'UL', 'UN', 'UR', 'US', 'UT',
]);

function readAscii(view, offset, length) {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function parseDicomArrayBuffer(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 132) {
    throw new Error('File is too small to be a valid DICOM (.dcm) scan.');
  }

  let offset = 0;
  let hasDicm = readAscii(view, 128, 4) === 'DICM';
  if (hasDicm) offset = 132;

  const meta = {
    rows: null,
    cols: null,
    bitsAllocated: 16,
    pixelRepresentation: 0,
    samplesPerPixel: 1,
    rescaleSlope: 1,
    rescaleIntercept: 0,
    windowCenter: null,
    windowWidth: null,
    pixelSpacingMm: null,
    patientSex: null,
    patientAge: null,
    transferSyntax: null,
  };

  let pixelDataOffset = -1;
  let pixelDataLength = 0;
  let implicitMode = false;

  while (offset + 8 <= view.byteLength) {
    const group = view.getUint16(offset, true);
    const elem = view.getUint16(offset + 2, true);
    offset += 4;

    if (group === 0xfffe) {
      // Item / sequence delimiter
      const len = view.getUint32(offset, true);
      offset += 4;
      if (len !== 0xffffffff && elem === 0xe000) continue;
      continue;
    }

    const vrCandidate = readAscii(view, offset, 2);
    const isExplicit = !implicitMode || group === 0x0002;
    let vr = '';
    let length = 0;

    if (isExplicit && ALL_VRS.has(vrCandidate)) {
      vr = vrCandidate;
      offset += 2;
      if (EXPLICIT_LONG_VRS.has(vr)) {
        offset += 2; // reserved 2 bytes
        length = view.getUint32(offset, true);
        offset += 4;
      } else {
        length = view.getUint16(offset, true);
        offset += 2;
      }
    } else {
      length = view.getUint32(offset, true);
      offset += 4;
    }

    if (group === 0x7fe0 && elem === 0x0010) {
      if (length === 0xffffffff) {
        throw new Error(
          'Compressed/encapsulated DICOM PixelData is not supported directly in-browser. Please export uncompressed DICOM or PNG/JPEG slices from ONDEMAND 3D / Scanora.'
        );
      }
      pixelDataOffset = offset;
      pixelDataLength = length;
      break;
    }

    if (length === 0xffffffff) {
      // Undefined-length sequence: scan forward inside sequence items
      continue;
    }

    if (offset + length > view.byteLength) break;

    if (group === 0x0002 && elem === 0x0010) {
      meta.transferSyntax = readAscii(view, offset, length);
      if (meta.transferSyntax === '1.2.840.10008.1.2') implicitMode = true;
    } else if (group === 0x0028 && elem === 0x0010) {
      meta.rows = view.getUint16(offset, true);
    } else if (group === 0x0028 && elem === 0x0011) {
      meta.cols = view.getUint16(offset, true);
    } else if (group === 0x0028 && elem === 0x0100) {
      meta.bitsAllocated = view.getUint16(offset, true);
    } else if (group === 0x0028 && elem === 0x0103) {
      meta.pixelRepresentation = view.getUint16(offset, true);
    } else if (group === 0x0028 && elem === 0x0002) {
      meta.samplesPerPixel = view.getUint16(offset, true);
    } else if (group === 0x0028 && elem === 0x0030) {
      const sp = readAscii(view, offset, length).split('\\').map(Number).filter(Number.isFinite);
      if (sp.length) meta.pixelSpacingMm = sp[0];
    } else if (group === 0x0028 && elem === 0x1050) {
      const wc = Number(readAscii(view, offset, length).split('\\')[0]);
      if (Number.isFinite(wc)) meta.windowCenter = wc;
    } else if (group === 0x0028 && elem === 0x1051) {
      const ww = Number(readAscii(view, offset, length).split('\\')[0]);
      if (Number.isFinite(ww) && ww > 0) meta.windowWidth = ww;
    } else if (group === 0x0028 && elem === 0x1052) {
      const ri = Number(readAscii(view, offset, length));
      if (Number.isFinite(ri)) meta.rescaleIntercept = ri;
    } else if (group === 0x0028 && elem === 0x1053) {
      const rs = Number(readAscii(view, offset, length));
      if (Number.isFinite(rs) && rs !== 0) meta.rescaleSlope = rs;
    } else if (group === 0x0010 && elem === 0x0040) {
      const sx = readAscii(view, offset, length).toUpperCase();
      if (sx.startsWith('F')) meta.patientSex = 'Female';
      else if (sx.startsWith('M')) meta.patientSex = 'Male';
    } else if (group === 0x0010 && elem === 0x1010) {
      const ageStr = readAscii(view, offset, length);
      const m = ageStr.match(/(\d+)/);
      if (m) meta.patientAge = Number(m[1]);
    }

    offset += length;
  }

  if (pixelDataOffset < 0 || !meta.rows || !meta.cols) {
    throw new Error('Could not locate uncompressed grayscale PixelData in this DICOM file.');
  }

  const totalPx = meta.rows * meta.cols;
  const rawVals = new Float32Array(totalPx);
  let minV = Infinity;
  let maxV = -Infinity;

  if (meta.bitsAllocated === 16) {
    for (let i = 0; i < totalPx; i++) {
      const pos = pixelDataOffset + i * 2;
      if (pos + 2 > view.byteLength) break;
      const raw = meta.pixelRepresentation === 1 ? view.getInt16(pos, true) : view.getUint16(pos, true);
      const hu = raw * meta.rescaleSlope + meta.rescaleIntercept;
      rawVals[i] = hu;
      if (hu < minV) minV = hu;
      if (hu > maxV) maxV = hu;
    }
  } else {
    for (let i = 0; i < totalPx; i++) {
      const pos = pixelDataOffset + i;
      if (pos >= view.byteLength) break;
      const raw = view.getUint8(pos);
      rawVals[i] = raw;
      if (raw < minV) minV = raw;
      if (raw > maxV) maxV = raw;
    }
  }

  const low = meta.windowCenter !== null && meta.windowWidth !== null ? meta.windowCenter - meta.windowWidth / 2 : minV;
  const high = meta.windowCenter !== null && meta.windowWidth !== null ? meta.windowCenter + meta.windowWidth / 2 : maxV;
  const span = Math.max(1e-6, high - low);

  const fullGray = new Uint8Array(totalPx);
  for (let i = 0; i < totalPx; i++) {
    const norm = ((rawVals[i] - low) / span) * 255;
    fullGray[i] = Math.max(0, Math.min(255, Math.round(norm)));
  }

  // Downsample proportionally if > 320px for fast responsive analysis while preserving exact mm calibration
  const maxDim = 320;
  let outW = meta.cols;
  let outH = meta.rows;
  let scale = 1;
  if (Math.max(outW, outH) > maxDim) {
    scale = maxDim / Math.max(outW, outH);
    outW = Math.round(outW * scale);
    outH = Math.round(outH * scale);
  }

  const pixels = new Array(outW * outH);
  for (let y = 0; y < outH; y++) {
    const sy = Math.min(meta.rows - 1, Math.floor(y / scale));
    for (let x = 0; x < outW; x++) {
      const sx = Math.min(meta.cols - 1, Math.floor(x / scale));
      pixels[y * outW + x] = fullGray[sy * meta.cols + sx];
    }
  }

  const adjustedSpacing = meta.pixelSpacingMm ? Number((meta.pixelSpacingMm / scale).toFixed(4)) : null;

  return {
    format: 'DICOM',
    width: outW,
    height: outH,
    originalWidth: meta.cols,
    originalHeight: meta.rows,
    scaleFactor: scale,
    voxelSpacingMm: adjustedSpacing,
    patientAge: meta.patientAge,
    patientSex: meta.patientSex,
    pixels,
  };
}

function decodeStandardImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 320;
        let outW = img.naturalWidth;
        let outH = img.naturalHeight;
        let scale = 1;
        if (Math.max(outW, outH) > maxDim) {
          scale = maxDim / Math.max(outW, outH);
          outW = Math.round(outW * scale);
          outH = Math.round(outH * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, outW, outH);
        const imgData = ctx.getImageData(0, 0, outW, outH).data;
        const pixels = new Array(outW * outH);
        for (let i = 0; i < outW * outH; i++) {
          const r = imgData[i * 4];
          const g = imgData[i * 4 + 1];
          const b = imgData[i * 4 + 2];
          pixels[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        }
        URL.revokeObjectURL(url);
        resolve({
          format: file.type || 'Image',
          width: outW,
          height: outH,
          originalWidth: img.naturalWidth,
          originalHeight: img.naturalHeight,
          scaleFactor: scale,
          voxelSpacingMm: null,
          pixels,
        });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to decode image file "${file.name}". Please upload PNG, JPEG, BMP, WebP, or uncompressed DICOM (.dcm).`));
    };
    img.src = url;
  });
}

async function decodeCbctUploadFile(file) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.dcm') || lower.endsWith('.dicom') || file.type === 'application/dicom') {
    const buf = await file.arrayBuffer();
    return parseDicomArrayBuffer(buf);
  }
  return decodeStandardImageFile(file);
}

/**
 * Draw grayscale CBCT slice onto a canvas and optionally overlay cortical plate + dehiscence calipers.
 */
function renderCbctCanvas(canvas, sliceData, analysisResult = null) {
  const { width, height, pixels } = sliceData;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.length; i++) {
    const v = pixels[i];
    imgData.data[i * 4] = v;
    imgData.data[i * 4 + 1] = v;
    imgData.data[i * 4 + 2] = v;
    imgData.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  if (!analysisResult) return;

  // Cyan dashed box for detected cortical tympanic plate envelope
  if (analysisResult.boneBboxPx) {
    const [bx0, by0, bx1, by1] = analysisResult.boneBboxPx;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.restore();
  }

  // Red bounding box + yellow millimeter calipers for detected Foramen Tympanicum dehiscence
  if (analysisResult.defectDetected && analysisResult.defectBboxPx) {
    const [dx0, dy0, dx1, dy1] = analysisResult.defectBboxPx;
    const cx = (dx0 + dx1) / 2;
    const cy = (dy0 + dy1) / 2;

    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx0 - 2, dy0 - 2, dx1 - dx0 + 4, dy1 - dy0 + 4);

    // Crosshair calipers
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dx0, cy);
    ctx.lineTo(dx1, cy);
    ctx.moveTo(cx, dy0);
    ctx.lineTo(cx, dy1);
    ctx.stroke();

    // Label pill
    const label =
      analysisResult.plane === 'sagittal'
        ? `H: ${analysisResult.heightMm.toFixed(2)} mm`
        : `W: ${analysisResult.widthMm.toFixed(2)} mm`;
    ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif';
    const tw = ctx.measureText(label).width + 10;
    const lx = Math.max(4, Math.min(width - tw - 4, dx0));
    const ly = dy0 > 22 ? dy0 - 20 : Math.min(height - 18, dy1 + 6);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
    ctx.fillRect(lx, ly, tw, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, lx + 5, ly + 12);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(21, 128, 61, 0.88)';
    ctx.fillRect(6, 6, 126, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('INTACT CORTEX', 12, 19);
    ctx.restore();
  }
}

window.CbctDicomTools = {
  decodeCbctUploadFile,
  renderCbctCanvas,
};
