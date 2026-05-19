import { ColorGradeParams } from '../types';

/**
 * Procedural Color Science Engine
 * Generates and parses .cube LUT files
 */

// Clamp standard RGB floats
export function clamp(v: number, min = 0.0, max = 1.0): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Core color transformation function.
 * Matches cinema grading standards (Exposure, pivot Contrast, Lift/Gamma/Gain, Temperature, and Split-toning).
 */
export function transformColor(
  r: number,
  g: number,
  b: number,
  params: ColorGradeParams
): [number, number, number] {
  let red = r;
  let green = g;
  let blue = b;

  // 1. Color Temperature & Tint Shift
  // Temperature shift: Warm (+ temperature) increases Red/Green, decays Blue
  if (params.temperature !== 0) {
    red *= (1.0 + params.temperature * 0.16);
    blue *= (1.0 - params.temperature * 0.16);
    green *= (1.0 + params.temperature * 0.04);
  }
  // Tint shift: Magenta (+ tint) boosts Blue/Red, Green (- tint) boosts Green
  if (params.tint !== 0) {
    green *= (1.0 - params.tint * 0.12);
    red *= (1.0 + params.tint * 0.05);
    blue *= (1.0 + params.tint * 0.05);
  }

  // 2. Exposure scale
  const expScale = Math.pow(2.0, params.exposure);
  red *= expScale;
  green *= expScale;
  blue *= expScale;

  // Clamp early to represent actual hard clips during processing curve
  red = clamp(red);
  green = clamp(green);
  blue = clamp(blue);

  // 3. Contrast adjustment (0.5 Pivot)
  const contrastFactor = 1.0 + params.contrast;
  red = (red - 0.5) * contrastFactor + 0.5;
  green = (green - 0.5) * contrastFactor + 0.5;
  blue = (blue - 0.5) * contrastFactor + 0.5;

  red = clamp(red);
  green = clamp(green);
  blue = clamp(blue);

  // 4. Gamma power curve
  red = Math.pow(red, params.gamma[0]);
  green = Math.pow(green, params.gamma[1]);
  blue = Math.pow(blue, params.gamma[2]);

  // 5. Highlights & Shadows split-coloring
  // Calculate luminance under Rec. 709 standards
  const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;

  // Shadows contribution (smooth roll-off below shadowsPivot)
  if (luma < params.shadowsPivot && params.shadowsPivot > 0) {
    const shadowWeight = Math.pow((params.shadowsPivot - luma) / params.shadowsPivot, 1.8);
    // Shift RGB colors relative to their standard centering values
    red += (params.shadowsColor[0] - 0.5) * shadowWeight * 0.35;
    green += (params.shadowsColor[1] - 0.5) * shadowWeight * 0.35;
    blue += (params.shadowsColor[2] - 0.5) * shadowWeight * 0.35;
  }

  // Highlights contribution (smooth roll-off above highlightsPivot)
  if (luma > params.highlightsPivot && params.highlightsPivot < 1.0) {
    const highlightWeight = Math.pow((luma - params.highlightsPivot) / (1.0 - params.highlightsPivot), 1.8);
    red += (params.highlightsColor[0] - 0.5) * highlightWeight * 0.35;
    green += (params.highlightsColor[1] - 0.5) * highlightWeight * 0.35;
    blue += (params.highlightsColor[2] - 0.5) * highlightWeight * 0.35;
  }

  red = clamp(red);
  green = clamp(green);
  blue = clamp(blue);

  // 6. Saturation lift
  const finalLuma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const satFactor = 1.0 + params.saturation;
  red = finalLuma + (red - finalLuma) * satFactor;
  green = finalLuma + (green - finalLuma) * satFactor;
  blue = finalLuma + (blue - finalLuma) * satFactor;

  red = clamp(red);
  green = clamp(green);
  blue = clamp(blue);

  return [red, green, blue];
}

/**
 * Parses an uploaded custom base .cube file.
 * Returns the Grid size N and flat array of 3D data coordinate triples.
 */
export function parseCubeLUT(cubeText: string): {
  size: number;
  data: [number, number, number][];
} {
  const lines = cubeText.split('\n');
  let size = 32; // Default size if not specified
  const data: [number, number, number][] = [];

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      size = parseInt(parts[1], 10);
      continue;
    }

    // Capture standard data rows: "0.1132 0.0524 0.1232"
    const rgbParts = line.split(/\s+/).map(Number);
    if (rgbParts.length === 3 && !rgbParts.some(isNaN)) {
      data.push([
        clamp(rgbParts[0]),
        clamp(rgbParts[1]),
        clamp(rgbParts[2])
      ]);
    }
  }

  return { size, data };
}

/**
 * Generates complete Adobe/Davinci compliant LUT .cube file
 */
export function generateCubeLUT(
  params: ColorGradeParams,
  baseCubeText?: string,
  title = 'AI_Grade_Output'
): string {
  let size = 32; // High definition color matching
  let inputGrid: [number, number, number][] = [];

  if (baseCubeText) {
    try {
      const parsed = parseCubeLUT(baseCubeText);
      if (parsed.data.length === Math.pow(parsed.size, 3)) {
        size = parsed.size;
        inputGrid = parsed.data;
      }
    } catch (e) {
      console.error('Failed to parse uploaded base LUT. Reverting to pristine Identity grid.', e);
    }
  }

  // Generate identity grid if needed
  if (inputGrid.length === 0) {
    const maxVal = size - 1;
    for (let b = 0; b < size; b++) {
      for (let g = 0; g < size; g++) {
        for (let r = 0; r < size; r++) {
          inputGrid.push([r / maxVal, g / maxVal, b / maxVal]);
        }
      }
    }
  }

  // Construct standard header
  let output = `# TITLE: ${title.replace(/\s+/g, '_')}\n`;
  output += `# Generated by Color Grade Copy AI Platform\n`;
  output += `# Description: ${params.vibeDescription.replace(/\n/g, ' ')}\n`;
  output += `# Params: exposure=${params.exposure.toFixed(2)}, contrast=${params.contrast.toFixed(2)}, saturation=${params.saturation.toFixed(2)}, temp=${params.temperature.toFixed(2)}, tint=${params.tint.toFixed(2)}\n`;
  output += `LUT_3D_SIZE ${size}\n\n`;

  // Apply transforms onto our grid values
  for (const [r, g, b] of inputGrid) {
    const [or, og, ob] = transformColor(r, g, b, params);
    output += `${or.toFixed(6)} ${og.toFixed(6)} ${ob.toFixed(6)}\n`;
  }

  return output;
}
