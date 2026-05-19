import { useEffect, useRef } from 'react';
import { ColorGradeParams } from '../types';
import { transformColor } from '../lib/lutEngine';

interface LUTVisualizerProps {
  params: ColorGradeParams;
}

export default function LUTVisualizer({ params }: LUTVisualizerProps) {
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const histogramCanvasRef = useRef<HTMLCanvasElement>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement>(null);

  // Redraw the Waveform scope
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, width, height);

    // Render scale grid lines
    ctx.strokeStyle = '#1e1e24';
    ctx.lineWidth = 1;
    // 0%, 25%, 50%, 75%, 100% scale lines
    for (const pct of [0.0, 0.25, 0.5, 0.75, 1.0]) {
      const y = height - pct * (height - 10) - 5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      // Label
      ctx.fillStyle = '#4a4a5a';
      ctx.font = '9px monospace';
      ctx.fillText(`${Math.round(pct * 100)}IRE`, 5, y - 2);
    }

    // Capture synthetic profile points to build a cinema waveform
    // Generate waves using transformed horizontal gradient bars
    const samplesCount = width;
    for (let x = 0; x < samplesCount; x += 2) {
      const r_input = x / samplesCount; // Ramp left to right
      // Generate multiple sample points vertically to form a cloud
      for (let s = 0; s < 7; s++) {
        // Add random scatter or vertical sine ramps typical of video scenes
        const noise = (s - 3) * 0.12;
        const g_input = clampValue(r_input + noise);
        const b_input = clampValue(r_input - noise * 0.5);

        const [r_out, g_out, b_out] = transformColor(r_input, g_input, b_input, params);
        const luma = 0.2126 * r_out + 0.7152 * g_out + 0.0722 * b_out;

        // Draw RGB coordinates as faint color particles
        const yc = height - luma * (height - 10) - 5;

        // Draw Composite brightness point
        ctx.fillStyle = `rgba(180, 240, 210, 0.35)`;
        ctx.fillRect(x, yc, 1.5, 1.5);

        // Draw red trace
        ctx.fillStyle = `rgba(239, 68, 68, 0.15)`;
        ctx.fillRect(x, height - r_out * (height - 10) - 5, 1.2, 1.2);

        // Draw green trace
        ctx.fillStyle = `rgba(34, 197, 94, 0.15)`;
        ctx.fillRect(x, height - g_out * (height - 10) - 5, 1.2, 1.2);

        // Draw blue trace
        ctx.fillStyle = `rgba(59, 130, 246, 0.15)`;
        ctx.fillRect(x, height - b_out * (height - 10) - 5, 1.2, 1.2);
      }
    }
  }, [params]);

  // Redraw the Histograms
  useEffect(() => {
    const canvas = histogramCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, width, height);

    // Build synthetic RGB histograms
    const binsCount = 64;
    const redBins = new Array(binsCount).fill(0);
    const greenBins = new Array(binsCount).fill(0);
    const blueBins = new Array(binsCount).fill(0);

    // Sample coordinates across the color sphere
    const size = 16;
    for (let b = 0; b < size; b++) {
      for (let g = 0; g < size; g++) {
        for (let r = 0; r < size; r++) {
          const [or, og, ob] = transformColor(r / (size - 1), g / (size - 1), b / (size - 1), params);

          const r_idx = clampToBin(or, binsCount);
          const g_idx = clampToBin(og, binsCount);
          const b_idx = clampToBin(ob, binsCount);

          redBins[r_idx]++;
          greenBins[g_idx]++;
          blueBins[b_idx]++;
        }
      }
    }

    // Draw bins
    const maxVal = Math.max(...redBins, ...greenBins, ...blueBins) || 1;
    const binWidth = width / binsCount;

    for (let i = 0; i < binsCount; i++) {
      const bx = i * binWidth;
      
      // Draw Red Hist
      const rh = (redBins[i] / maxVal) * (height - 10);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
      ctx.fillRect(bx, height - rh, binWidth, rh);

      // Draw Green Hist
      const gh = (greenBins[i] / maxVal) * (height - 10);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
      ctx.fillRect(bx, height - gh, binWidth, gh);

      // Draw Blue Hist
      const bh = (blueBins[i] / maxVal) * (height - 10);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
      ctx.fillRect(bx, height - bh, binWidth, bh);
    }

    // Add labels
    ctx.fillStyle = '#8a8a9a';
    ctx.font = '10px monospace';
    ctx.fillText('HISTOGRAM (RGB)', 10, 15);

  }, [params]);

  // Curve profile rendering
  useEffect(() => {
    const canvas = curveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, width, height);

    // Draw Identity diagonal line
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(15, height - 15);
    ctx.lineTo(width - 15, 15);
    ctx.stroke();
    ctx.setLineDash([]);

    // Curve axis lines
    ctx.strokeStyle = '#3e3e4a';
    ctx.lineWidth = 1;
    ctx.strokeRect(15, 15, width - 30, height - 30);

    const plotWidth = width - 30;
    const plotHeight = height - 30;

    // Plot color response curves
    const steps = 60;
    const channels = [
      { color: '#ef4444', idx: 0 }, // Red
      { color: '#22c55e', idx: 1 }, // Green
      { color: '#3b82f6', idx: 2 }  // Blue
    ];

    for (const chan of channels) {
      ctx.strokeStyle = chan.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();

      for (let s = 0; s <= steps; s++) {
        const input = s / steps;
        
        // Pass input gradient into the custom transformation channel
        let rgb_in: [number, number, number] = [0, 0, 0];
        rgb_in[chan.idx] = input;
        
        const output = transformColor(rgb_in[0], rgb_in[1], rgb_in[2], params)[chan.idx];

        const cx = 15 + input * plotWidth;
        const cy = 15 + (1.0 - output) * plotHeight;

        if (s === 0) {
          ctx.moveTo(cx, cy);
        } else {
          ctx.lineTo(cx, cy);
        }
      }
      ctx.stroke();
    }

    // Label pivots
    ctx.fillStyle = 'rgba(234, 179, 8, 0.45)';
    const shadowX = 15 + params.shadowsPivot * plotWidth;
    ctx.beginPath();
    ctx.arc(shadowX, height - 15, 4, 0, Math.PI * 2);
    ctx.fill();

    const highlightX = 15 + params.highlightsPivot * plotWidth;
    ctx.beginPath();
    ctx.arc(highlightX, 15, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8a8a9a';
    ctx.font = '10px monospace';
    ctx.fillText('CURVE RESPONSE', 20, 28);
  }, [params]);

  function clampValue(v: number): number {
    return Math.max(0.0, Math.min(1.0, v));
  }

  function clampToBin(val: number, bins: number): number {
    const idx = Math.floor(val * bins);
    return Math.max(0, Math.min(bins - 1, idx));
  }

  return (
    <div id="scopes-section" className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-white/10 bg-[#0F0F12] p-4 rounded-xl shadow-xl">
      <div className="flex flex-col items-center">
        <span className="text-slate-400 font-mono text-[10px] tracking-widest uppercase mb-2 font-bold">CINEMA WAVEFORM SCOPE</span>
        <canvas
          id="waveform-canvas"
          ref={waveformCanvasRef}
          width={280}
          height={180}
          className="rounded-lg border border-white/10 bg-[#0A0A0C] shadow-inner"
        />
      </div>
      <div className="flex flex-col items-center">
        <span className="text-slate-400 font-mono text-[10px] tracking-widest uppercase mb-2 font-bold">RGB LEVEL HISTOGRAM</span>
        <canvas
          id="histogram-canvas"
          ref={histogramCanvasRef}
          width={280}
          height={180}
          className="rounded-lg border border-white/10 bg-[#0A0A0C] shadow-inner"
        />
      </div>
      <div className="flex flex-col items-center">
        <span className="text-slate-400 font-mono text-[10px] tracking-widest uppercase mb-2 font-bold">DYNAMIC GRADING CURVES</span>
        <canvas
          id="curve-canvas"
          ref={curveCanvasRef}
          width={280}
          height={180}
          className="rounded-lg border border-white/10 bg-[#0A0A0C] shadow-inner"
        />
      </div>
    </div>
  );
}
