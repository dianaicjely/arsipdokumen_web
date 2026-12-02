/**
 * Scanner Engine for Document Archiving:
 * 1. Automatic Document Boundary & Corner Detection
 * 2. True 3x3 Projective Homography Warp (Perspective Deskewing)
 * 3. Document Enhancement Filters (Magic Color, B&W, Enhanced Color, Unsharp Sharpening)
 */

export interface Point {
  x: number;
  y: number;
}

export interface DocumentCorners {
  tl: Point; // Top-Left
  tr: Point; // Top-Right
  br: Point; // Bottom-Right
  bl: Point; // Bottom-Left
}

export type ScannerPreset = "magic" | "bw" | "color" | "original";

export interface ScannerFilterOptions {
  preset: ScannerPreset;
  brightness: number; // -50 to 50, default 0
  contrast: number; // 80 to 200, default 110
  sharpness: number; // 0 to 100, default 30
}

/**
 * Calculates Euclidean distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Detects document corners from an HTMLCanvasElement or HTMLImageElement.
 * Uses adaptive thresholding, Sobel edge gradients, and contour boundary search.
 */
export function detectDocumentCorners(
  imageSource: HTMLImageElement | HTMLCanvasElement
): DocumentCorners {
  const width =
    imageSource instanceof HTMLImageElement
      ? imageSource.naturalWidth
      : imageSource.width;
  const height =
    imageSource instanceof HTMLImageElement
      ? imageSource.naturalHeight
      : imageSource.height;

  // Safe fallback: 5% inset from borders
  const marginX = Math.round(width * 0.05);
  const marginY = Math.round(height * 0.05);
  const fallbackCorners: DocumentCorners = {
    tl: { x: marginX, y: marginY },
    tr: { x: width - marginX, y: marginY },
    br: { x: width - marginX, y: height - marginY },
    bl: { x: marginX, y: height - marginY },
  };

  try {
    // Process on a small downscaled canvas for fast processing (<25ms)
    const maxDim = 400;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const sw = Math.round(width * scale);
    const sh = Math.round(height * scale);

    const smallCanvas = document.createElement("canvas");
    smallCanvas.width = sw;
    smallCanvas.height = sh;
    const ctx = smallCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallbackCorners;

    ctx.drawImage(imageSource, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    const { data } = imgData;

    // Convert to grayscale and calculate average luminance
    const gray = new Uint8Array(sw * sh);
    let sumLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const g = Math.round(
        0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      );
      gray[i / 4] = g;
      sumLum += g;
    }
    const avgLum = sumLum / (sw * sh);

    // Sobel edge gradients
    const edges = new Uint8Array(sw * sh);
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const idx = y * sw + x;
        const gx =
          -gray[idx - sw - 1] +
          gray[idx - sw + 1] -
          2 * gray[idx - 1] +
          2 * gray[idx + 1] -
          gray[idx + sw - 1] +
          gray[idx + sw + 1];
        const gy =
          -gray[idx - sw - 1] -
          2 * gray[idx - sw] -
          gray[idx - sw + 1] +
          gray[idx + sw - 1] +
          2 * gray[idx + sw] +
          gray[idx + sw + 1];
        edges[idx] = Math.min(255, Math.hypot(gx, gy));
      }
    }

    // Adaptive threshold to find paper region (paper is typically lighter than table background)
    const paperThreshold = Math.max(80, Math.min(220, avgLum * 0.95));
    const isPaper = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      if (gray[i] >= paperThreshold || edges[i] > 60) {
        isPaper[i] = 1;
      }
    }

    // Scan inward from borders to find document edges
    let minX = sw, maxX = 0, minY = sh, maxY = 0;
    let paperCount = 0;

    for (let y = Math.round(sh * 0.03); y < sh - Math.round(sh * 0.03); y++) {
      for (let x = Math.round(sw * 0.03); x < sw - Math.round(sw * 0.03); x++) {
        const idx = y * sw + x;
        if (isPaper[idx]) {
          paperCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    // Find 4 corners with weighted quadrant search
    let bestTL = { x: sw * 0.05, y: sh * 0.05, score: -Infinity };
    let bestTR = { x: sw * 0.95, y: sh * 0.05, score: -Infinity };
    let bestBR = { x: sw * 0.95, y: sh * 0.95, score: -Infinity };
    let bestBL = { x: sw * 0.05, y: sh * 0.95, score: -Infinity };

    const searchMarginX = Math.round(sw * 0.02);
    const searchMarginY = Math.round(sh * 0.02);

    for (let y = searchMarginY; y < sh - searchMarginY; y++) {
      for (let x = searchMarginX; x < sw - searchMarginX; x++) {
        const idx = y * sw + x;
        const edgeVal = edges[idx];
        const isP = isPaper[idx];

        if (edgeVal > 50 || isP) {
          const weight = edgeVal * 1.8 + (isP ? 40 : 0);

          // Top-Left: minimize x + 1.2*y
          const scoreTL = weight - (x + y * 1.2) * 2;
          if (scoreTL > bestTL.score) bestTL = { x, y, score: scoreTL };

          // Top-Right: maximize x - 1.2*y
          const scoreTR = weight + (x - y * 1.2) * 2;
          if (scoreTR > bestTR.score) bestTR = { x, y, score: scoreTR };

          // Bottom-Right: maximize x + 1.2*y
          const scoreBR = weight + (x + y * 1.2) * 2;
          if (scoreBR > bestBR.score) bestBR = { x, y, score: scoreBR };

          // Bottom-Left: minimize x - 1.2*y
          const scoreBL = weight - (x - y * 1.2) * 2;
          if (scoreBL > bestBL.score) bestBL = { x, y, score: scoreBL };
        }
      }
    }

    const invScale = 1 / scale;
    const detected: DocumentCorners = {
      tl: {
        x: Math.round(Math.max(0, Math.min(width, bestTL.x * invScale))),
        y: Math.round(Math.max(0, Math.min(height, bestTL.y * invScale))),
      },
      tr: {
        x: Math.round(Math.max(0, Math.min(width, bestTR.x * invScale))),
        y: Math.round(Math.max(0, Math.min(height, bestTR.y * invScale))),
      },
      br: {
        x: Math.round(Math.max(0, Math.min(width, bestBR.x * invScale))),
        y: Math.round(Math.max(0, Math.min(height, bestBR.y * invScale))),
      },
      bl: {
        x: Math.round(Math.max(0, Math.min(width, bestBL.x * invScale))),
        y: Math.round(Math.max(0, Math.min(height, bestBL.y * invScale))),
      },
    };

    // Validate geometry
    const topW = distance(detected.tl, detected.tr);
    const bottomW = distance(detected.bl, detected.br);
    const leftH = distance(detected.tl, detected.bl);
    const rightH = distance(detected.tr, detected.br);

    if (
      topW >= width * 0.35 &&
      bottomW >= width * 0.35 &&
      leftH >= height * 0.35 &&
      rightH >= height * 0.35 &&
      paperCount > sw * sh * 0.15
    ) {
      return detected;
    }

    return fallbackCorners;
  } catch (err) {
    console.warn("Corner detection error, fallback to margin:", err);
    return fallbackCorners;
  }
}

/**
 * True 3x3 Projective Homography Perspective Transformation:
 * Maps destination rectangle to source quad with mathematical perspective projection
 * and subpixel bilinear interpolation.
 */
export function warpPerspective(
  source: HTMLImageElement | HTMLCanvasElement,
  corners: DocumentCorners
): HTMLCanvasElement {
  const { tl, tr, br, bl } = corners;

  // Determine true output dimensions based on corner lengths
  const topW = distance(tl, tr);
  const bottomW = distance(bl, br);
  const leftH = distance(tl, bl);
  const rightH = distance(tr, br);

  const outWidth = Math.max(200, Math.round(Math.max(topW, bottomW)));
  const outHeight = Math.max(200, Math.round(Math.max(leftH, rightH)));

  const srcWidth =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcHeight =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = srcWidth;
  srcCanvas.height = srcHeight;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true })!;
  srcCtx.drawImage(source, 0, 0);

  const srcData = srcCtx.getImageData(0, 0, srcWidth, srcHeight);
  const srcPixels = srcData.data;

  const dstCanvas = document.createElement("canvas");
  dstCanvas.width = outWidth;
  dstCanvas.height = outHeight;
  const dstCtx = dstCanvas.getContext("2d")!;
  const dstData = dstCtx.createImageData(outWidth, outHeight);
  const dstPixels = dstData.data;

  // Solve projective transformation matrix mapping unit square (s, t) in [0, 1]x[0, 1]
  // to quadrilateral (tl, tr, br, bl):
  // Points: (x0, y0)=tl, (x1, y1)=tr, (x2, y2)=br, (x3, y3)=bl
  const x0 = tl.x, y0 = tl.y;
  const x1 = tr.x, y1 = tr.y;
  const x2 = br.x, y2 = br.y;
  const x3 = bl.x, y3 = bl.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dy1 * dx2;

  let g = 0, h = 0;
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;

  if (Math.abs(det) > 1e-7) {
    // Projective transformation coefficients
    g = (dx3 * dy2 - dy3 * dx2) / det;
    h = (dx1 * dy3 - dy1 * dx3) / det;
    a = x1 - x0 + g * x1;
    b = x3 - x0 + h * x3;
    c = x0;
    d = y1 - y0 + g * y1;
    e = y3 - y0 + h * y3;
    f = y0;
  } else {
    // Affine fallback
    a = x1 - x0;
    b = x3 - x0;
    c = x0;
    d = y1 - y0;
    e = y3 - y0;
    f = y0;
    g = 0;
    h = 0;
  }

  const invW = 1 / (outWidth - 1 || 1);
  const invH = 1 / (outHeight - 1 || 1);

  for (let y = 0; y < outHeight; y++) {
    const t = y * invH;
    const dstRowOffset = y * outWidth * 4;

    for (let x = 0; x < outWidth; x++) {
      const s = x * invW;

      const denom = g * s + h * t + 1;
      const srcX = (a * s + b * t + c) / denom;
      const srcY = (d * s + e * t + f) / denom;

      const xFloor = Math.floor(srcX);
      const yFloor = Math.floor(srcY);

      const dstIdx = dstRowOffset + x * 4;

      if (xFloor >= 0 && xFloor < srcWidth - 1 && yFloor >= 0 && yFloor < srcHeight - 1) {
        const fx = srcX - xFloor;
        const fy = srcY - yFloor;
        const fx1 = 1 - fx;
        const fy1 = 1 - fy;

        const idx00 = (yFloor * srcWidth + xFloor) * 4;
        const idx10 = idx00 + 4;
        const idx01 = ((yFloor + 1) * srcWidth + xFloor) * 4;
        const idx11 = idx01 + 4;

        // Bilinear interpolation for R, G, B
        for (let ch = 0; ch < 3; ch++) {
          const val =
            fy1 * (fx1 * srcPixels[idx00 + ch] + fx * srcPixels[idx10 + ch]) +
            fy * (fx1 * srcPixels[idx01 + ch] + fx * srcPixels[idx11 + ch]);
          dstPixels[dstIdx + ch] = val;
        }
        dstPixels[dstIdx + 3] = 255;
      } else if (xFloor >= 0 && xFloor < srcWidth && yFloor >= 0 && yFloor < srcHeight) {
        // Nearest neighbor for single edge pixel
        const idx = (yFloor * srcWidth + xFloor) * 4;
        dstPixels[dstIdx] = srcPixels[idx];
        dstPixels[dstIdx + 1] = srcPixels[idx + 1];
        dstPixels[dstIdx + 2] = srcPixels[idx + 2];
        dstPixels[dstIdx + 3] = 255;
      } else {
        // Clean paper white for outside regions
        dstPixels[dstIdx] = 255;
        dstPixels[dstIdx + 1] = 255;
        dstPixels[dstIdx + 2] = 255;
        dstPixels[dstIdx + 3] = 255;
      }
    }
  }

  dstCtx.putImageData(dstData, 0, 0);
  return dstCanvas;
}

/**
 * Applies document enhancement filters for archiving:
 * - Magic Color: Background shadow removal & text darkening (CamScanner style)
 * - B&W: High-contrast binarized document
 * - Enhanced Color: Boost contrast & normalize lighting while keeping colors
 * - Original: Keeps baseline colors
 */
export function applyDocumentFilter(
  sourceCanvas: HTMLCanvasElement,
  options: ScannerFilterOptions
): HTMLCanvasElement {
  const { preset, brightness, contrast, sharpness } = options;
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, width, height);
  const { data } = imgData;

  const cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const bOffset = (brightness / 100) * 255;

  if (preset === "bw") {
    // High-contrast clean black & white for text archiving
    for (let i = 0; i < data.length; i += 4) {
      const gray =
        0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const adjusted = cFactor * (gray - 128) + 128 + bOffset;
      const bwVal = adjusted > 135 ? 255 : 0;
      data[i] = bwVal;
      data[i + 1] = bwVal;
      data[i + 2] = bwVal;
    }
  } else if (preset === "magic") {
    // Magic Color (CamScanner style):
    // Whitens paper background, removes yellowing/shadows, darkens ink
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum > 140) {
        // Boost light background towards clean white
        const boost = (lum - 140) * 1.5;
        r = Math.min(255, r + boost);
        g = Math.min(255, g + boost);
        b = Math.min(255, b + boost);
      } else {
        // Deepen text ink
        r = Math.max(0, r * 0.82);
        g = Math.max(0, g * 0.82);
        b = Math.max(0, b * 0.82);
      }

      r = Math.min(255, Math.max(0, cFactor * (r - 128) + 128 + bOffset));
      g = Math.min(255, Math.max(0, cFactor * (g - 128) + 128 + bOffset));
      b = Math.min(255, Math.max(0, cFactor * (b - 128) + 128 + bOffset));

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  } else if (preset === "color") {
    // Enhanced Color: vibrant logos & stamps with clean illumination
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = Math.min(255, Math.max(0, lum + 1.25 * (r - lum)));
      g = Math.min(255, Math.max(0, lum + 1.25 * (g - lum)));
      b = Math.min(255, Math.max(0, lum + 1.25 * (b - lum)));

      r = Math.min(255, Math.max(0, cFactor * (r - 128) + 128 + bOffset + 10));
      g = Math.min(255, Math.max(0, cFactor * (g - 128) + 128 + bOffset + 10));
      b = Math.min(255, Math.max(0, cFactor * (b - 128) + 128 + bOffset + 10));

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  } else {
    // Original preset with custom brightness & contrast
    if (brightness !== 0 || contrast !== 100) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(
          255,
          Math.max(0, cFactor * (data[i] - 128) + 128 + bOffset)
        );
        data[i + 1] = Math.min(
          255,
          Math.max(0, cFactor * (data[i + 1] - 128) + 128 + bOffset)
        );
        data[i + 2] = Math.min(
          255,
          Math.max(0, cFactor * (data[i + 2] - 128) + 128 + bOffset)
        );
      }
    }
  }

  // Sharpness unsharp masking (enhances text edges)
  if (sharpness > 0) {
    const sStrength = (sharpness / 100) * 0.45;
    const copy = new Uint8ClampedArray(data);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const val = copy[idx + ch];
          const laplacian =
            4 * val -
            copy[((y - 1) * width + x) * 4 + ch] -
            copy[((y + 1) * width + x) * 4 + ch] -
            copy[(y * width + (x - 1)) * 4 + ch] -
            copy[(y * width + (x + 1)) * 4 + ch];

          data[idx + ch] = Math.min(
            255,
            Math.max(0, Math.round(val + sStrength * laplacian))
          );
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return outCanvas;
}

/**
 * Rotates an image or canvas by 90 degrees clockwise
 */
export function rotateCanvas90(
  source: HTMLCanvasElement | HTMLImageElement
): HTMLCanvasElement {
  const w = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const h = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const canvas = document.createElement("canvas");
  canvas.width = h;
  canvas.height = w;
  const ctx = canvas.getContext("2d")!;

  ctx.translate(h / 2, w / 2);
  ctx.rotate((90 * Math.PI) / 180);
  ctx.drawImage(source, -w / 2, -h / 2);

  return canvas;
}
