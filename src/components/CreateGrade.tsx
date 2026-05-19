import { useState, useRef, useEffect, ChangeEvent, FormEvent } from 'react';
import { InputType, ColorGradeParams } from '../types';
import { Film, Link, UploadCloud, Sliders, RefreshCw, FileCode, CheckCircle, AlertCircle, Download, Cloud } from 'lucide-react';
import { generateCubeLUT } from '../lib/lutEngine';
import { dbProxy } from '../lib/firebase';
import GoogleDriveBrowser from './GoogleDriveBrowser';

interface CreateGradeProps {
  userId: string;
  credits: number;
  totalGenerated: number;
  onRefreshUser: () => void;
  onUpdateParams: (params: ColorGradeParams) => void;
  onSaveLutToHistory: (newItem: any) => void;
  currentParams: ColorGradeParams;
}

export default function CreateGrade({
  userId,
  credits,
  totalGenerated,
  onRefreshUser,
  onUpdateParams,
  onSaveLutToHistory,
  currentParams
}: CreateGradeProps) {
  const [inputType, setInputType] = useState<InputType>(InputType.MOVIE);
  const [inputValue, setInputValue] = useState('');
  const [videoSource, setVideoSource] = useState<'local' | 'drive'>('local');
  
  // Video keyframe extraction states
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [extractedFrames, setExtractedFrames] = useState<string[]>([]);
  const [extractingFrames, setExtractingFrames] = useState(false);

  // Base .cube uploading
  const [baseLutText, setBaseLutText] = useState<string>('');
  const [baseLutName, setBaseLutName] = useState<string>('');

  // Execution states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [presetTitle, setPresetTitle] = useState('');

  // References
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseLutInputRef = useRef<HTMLInputElement>(null);

  // Video Drag and drop handlers
  const handleVideoFileChange = (file: File) => {
    if (file.size > 50 * 1024 * 1024) {
      setError('Video clip exceeds active platform limits of 50MB.');
      return;
    }
    setError(null);
    setVideoFile(file);
    setInputValue(file.name);
    
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setExtractedFrames([]);
  };

  // Capture frames using HTML5 video metadata parsing
  useEffect(() => {
    if (!videoUrl || !videoRef.current) return;
    setExtractingFrames(true);

    const video = videoRef.current;
    
    const handleLoadedMetadata = () => {
      const duration = video.duration;
      if (isNaN(duration) || duration === 0) {
        setExtractingFrames(false);
        return;
      }

      // Capture screenshots at 20%, 50%, and 80% marks
      const capturePoints = [duration * 0.2, duration * 0.5, duration * 0.8];
      const framesCollected: string[] = [];
      let captureIndex = 0;

      const seekAndCapture = () => {
        if (captureIndex >= capturePoints.length) {
          setExtractedFrames(framesCollected);
          setExtractingFrames(false);
          return;
        }

        video.currentTime = capturePoints[captureIndex];
      };

      const handleSeeked = () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            // Keep preview resolutions small for snappy Gemini payload boundaries
            canvas.width = 320;
            canvas.height = 180;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            const frameBase64 = canvas.toDataURL('image/jpeg', 0.8);
            framesCollected.push(frameBase64);
          }
        }
        captureIndex++;
        seekAndCapture();
      };

      video.addEventListener('seeked', handleSeeked);
      seekAndCapture();

      return () => {
        video.removeEventListener('seeked', handleSeeked);
      };
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);

  }, [videoUrl]);

  // Read local custom base .cube LUT
  const handleBaseLutUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.cube')) {
      setError('Import target must represent a standard .cube look up format.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setBaseLutText(text);
      setBaseLutName(file.name);
      setSuccess(`Loot Base imported successfully: ${file.name}`);
      setTimeout(() => setSuccess(null), 3000);
    };
    reader.readAsText(file);
  };

  // Run full grading generator pipelines
  const handleAnalyzeGradeCopy = async (e: FormEvent) => {
    e.preventDefault();
    if (credits <= 0) {
      setError('You possess insufficient creative credits. Purchase a Top-up Pack above.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      // Validate inputs
      if (inputType === InputType.MOVIE && !inputValue) {
        throw new Error('Please enter a target movie color grading film name.');
      }
      if (inputType === InputType.LINK && !inputValue) {
        throw new Error('Please paste an active reference link address.');
      }
      if (inputType === InputType.VIDEO && !videoFile) {
        throw new Error('Drag and drop an active media clip to copy grade.');
      }

      const bodyPayload = {
        inputType,
        inputValue,
        frames: inputType === InputType.VIDEO ? extractedFrames : []
      };

      // Query server-side Gemini Proxy handler
      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(bodyPayload)
      });

      const root = await res.json();
      if (!res.ok) {
        throw new Error(root.error || 'Server rejected analytical modeling processing.');
      }

      const params: ColorGradeParams = root.data;
      onUpdateParams(params);

      // Setup default placeholder preset name
      setPresetTitle(
        inputType === InputType.MOVIE
          ? `${inputValue} Cinema Grade`
          : inputType === InputType.VIDEO
          ? `${videoFile?.name.replace(/\.[^/.]+$/, '')} Clip Grade`
          : 'Custom Web Stream replica'
      );

      setSuccess('Color grade parameters calculated successfully! Adjust multipliers or download below.');

    } catch (err: any) {
      setError(err?.message || 'Connection or modeling crash occurred.');
    } finally {
      setLoading(false);
    }
  };

  // Export Compiled LUT and update Firestore records
  const handleExportLUT = async () => {
    try {
      const finalTitle = presetTitle || 'AI_Aesthetic_Replication';
      
      // Compile .cube on client using engine
      const cubeContent = generateCubeLUT(currentParams, baseLutText, finalTitle);

      const lutRecord = {
        userId,
        title: finalTitle,
        inputType,
        inputValue: inputType === InputType.VIDEO ? videoFile?.name || 'Local Footage' : inputValue,
        baseLutName: baseLutName || null,
        parameters: currentParams,
        cubeContent,
      };

      // Subtract credit & complete record
      const activeUid = userId || 'demo_user_123';
      const currentCredits = credits - 1;
      const currentTotal = totalGenerated + 1;

      // Update database balance & history proxy
      await dbProxy.updateUserBalance(activeUid, currentCredits, currentTotal);
      await dbProxy.saveLutPreset(lutRecord);

      // Direct document file downloader
      const blob = new Blob([cubeContent], { type: 'text/plain;charset=utf-8' });
      const dlLink = document.createElement('a');
      dlLink.href = URL.createObjectURL(blob);
      dlLink.download = `${finalTitle.toLowerCase().replace(/\s+/g, '_')}.cube`;
      document.body.appendChild(dlLink);
      dlLink.click();
      document.body.removeChild(dlLink);

      onRefreshUser();
      onSaveLutToHistory({
        ...lutRecord,
        id: `lut_${Date.now()}`,
        createdAt: new Date().toISOString()
      });

      setSuccess(`Exported successfully! Loaded into Adobe/DaVinci presets.`);
      setTimeout(() => setSuccess(null), 3000);

    } catch (err: any) {
      setError('LUT file compile failed.');
    }
  };

  return (
    <div id="creative-workstation" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* Parameters Input Controller - 5 Cols */}
      <div className="lg:col-span-5 border border-white/10 bg-[#0F0F12] p-6 rounded-xl space-y-6 flex flex-col justify-between shadow-xl">
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-sans font-bold text-white flex items-center gap-2">
              <UploadCloud className="h-5 w-5 text-cyan-400" /> Reference Input Target
            </h3>
            <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold mt-1">SELECT YOUR MATCH SOURCE LOOK</p>
          </div>

          {/* Toggle buttons */}
          <div className="grid grid-cols-3 gap-2 border border-white/10 bg-[#0A0A0C] p-1 rounded-lg">
            <button
              id="source-movie-tab"
              onClick={() => { setInputType(InputType.MOVIE); setInputValue(''); }}
              className={`py-1.5 rounded text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-all ${
                inputType === InputType.MOVIE ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="h-3 w-3" /> Movie Name
            </button>
            <button
              id="source-link-tab"
              onClick={() => { setInputType(InputType.LINK); setInputValue(''); }}
              className={`py-1.5 rounded text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-all ${
                inputType === InputType.LINK ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Link className="h-3 w-3" /> Video Link
            </button>
            <button
              id="source-video-tab"
              onClick={() => { setInputType(InputType.VIDEO); setInputValue(''); }}
              className={`py-1.5 rounded text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-all ${
                inputType === InputType.VIDEO ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UploadCloud className="h-3 w-3" /> Video Clip
            </button>
          </div>

          <form onSubmit={handleAnalyzeGradeCopy} className="space-y-4">
            {inputType === InputType.MOVIE && (
              <div>
                <label className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1.5 block">HOLLYWOOD FEATURE FILM TITLE</label>
                <input
                  id="movie-input"
                  type="text"
                  placeholder="e.g. Blade Runner 2049, Joker, Dune (2021)"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  className="w-full bg-[#0A0A0C] border border-white/10 rounded px-3 py-2 text-white font-sans text-sm placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            )}

            {inputType === InputType.LINK && (
              <div>
                <label className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1.5 block">REFERENCE INSTANCE URL LINK</label>
                <input
                  id="link-input"
                  type="text"
                  placeholder="e.g. https://www.youtube.com/watch?v=..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  className="w-full bg-[#0A0A0C] border border-white/10 rounded px-3 py-2 text-white font-sans text-sm placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            )}

            {inputType === InputType.VIDEO && (
              <div className="space-y-3">
                <label className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1.5 block">CHOOSE CINEMATIC FOOTAGE SOURCE (50MB MAX)</label>
                
                {/* Source Selection Sub-tabs */}
                <div className="grid grid-cols-2 gap-2 border border-white/10 bg-[#0A0A0C] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => { setVideoSource('local'); }}
                    className={`py-1.5 rounded text-[10px] font-mono flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      videoSource === 'local' ? 'bg-white/10 text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <UploadCloud className="h-3 w-3" /> Local Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => { setVideoSource('drive'); }}
                    className={`py-1.5 rounded text-[10px] font-mono flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      videoSource === 'drive' ? 'bg-cyan-500/10 text-cyan-400 font-bold border border-cyan-500/20' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Cloud className="h-3 w-3" /> Google Drive
                  </button>
                </div>

                {videoSource === 'local' ? (
                  <div
                    id="drag-drop-zone"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleVideoFileChange(file);
                    }}
                    className="border-2 border-dashed border-white/10 hover:border-cyan-500/50 bg-[#0A0A0C] p-6 rounded-xl text-center cursor-pointer transition-all duration-200 group"
                    onClick={() => {
                      const el = document.createElement('input');
                      el.type = 'file';
                      el.accept = 'video/*';
                      el.onchange = (e: any) => {
                        const file = e.target.files?.[0];
                        if (file) handleVideoFileChange(file);
                      };
                      el.click();
                    }}
                  >
                    <UploadCloud className="h-8 w-8 text-gray-500 mx-auto mb-2" />
                    <span className="text-white text-xs block font-sans">
                      {videoFile && videoSource === 'local' ? videoFile.name : 'Drag & Drop video clip or Click to browse'}
                    </span>
                    <span className="text-gray-500 text-[10px] font-mono mt-1 block">MP4, MOV, AVI up to 50MB</span>
                  </div>
                ) : (
                  <GoogleDriveBrowser
                    onSelectVideo={(file, url) => {
                      setVideoFile(file);
                      setInputValue(file.name);
                      setVideoUrl(url);
                      setExtractedFrames([]);
                      setSuccess(`Successfully imported cinematic clip from Workspace Drive: ${file.name}`);
                      setTimeout(() => setSuccess(null), 4000);
                    }}
                    onError={(msg) => setError(msg)}
                  />
                )}

                {videoFile && (
                  <div className="border border-white/5 bg-[#15151A] p-2.5 rounded-lg flex items-center justify-between">
                    <div className="min-w-0 flex-1">
                      <span className="text-slate-500 text-[9px] font-mono block">ACTIVE SELECT TARGET</span>
                      <span className="text-white text-xs font-medium font-sans truncate block">{videoFile.name}</span>
                    </div>
                    {videoSource === 'drive' ? (
                      <span className="bg-cyan-950/45 border border-cyan-500/20 text-cyan-400 text-[8px] font-mono px-2 py-0.5 rounded uppercase font-bold shrink-0">
                        DRIVE IMPORT
                      </span>
                    ) : (
                      <span className="bg-white/5 border border-white/10 text-slate-300 text-[8px] font-mono px-2 py-0.5 rounded uppercase font-bold shrink-0">
                        LOCAL CLIP
                      </span>
                    )}
                  </div>
                )}

                {/* Secret in-browser frame renderer variables */}
                {videoUrl && (
                  <div className="hidden">
                    <video ref={videoRef} src={videoUrl} muted playsInline crossOrigin="anonymous" />
                    <canvas ref={canvasRef} />
                  </div>
                )}

                {/* Keyframes thumbnail cloud indicator */}
                {extractingFrames && (
                  <p className="text-indigo-400 text-xs font-mono text-center animate-pulse">Extracting chroma keyframes in browser...</p>
                )}

                {extractedFrames.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-gray-500 text-[10px] font-mono">EXTRACTED REFERENCE THUMBNAILS</span>
                    <div className="grid grid-cols-3 gap-2">
                      {extractedFrames.map((frame, i) => (
                        <img
                          key={i}
                          src={frame}
                          referrerPolicy="no-referrer"
                          alt="preview"
                          className="rounded border border-white/10 aspect-video object-cover"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* User Provided base .cube upload */}
            <div className="pt-2 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <label className="text-slate-400 text-[10px] uppercase font-bold tracking-wider flex items-center gap-1">
                  <FileCode className="h-3.5 w-3.5 text-cyan-400" /> CHOOSE BASE .CUBE (OPTIONAL)
                </label>
                {baseLutName && (
                  <button
                    onClick={() => { setBaseLutText(''); setBaseLutName(''); }}
                    className="text-red-400 text-[10px] font-mono hover:underline cursor-pointer font-bold"
                  >
                    Clear Base
                  </button>
                )}
              </div>
              <input
                ref={baseLutInputRef}
                type="file"
                accept=".cube"
                onChange={handleBaseLutUpload}
                className="hidden"
              />
              <button
                id="base-lut-btn"
                type="button"
                onClick={() => baseLutInputRef.current?.click()}
                className="w-full py-2.5 bg-[#0A0A0C] border border-white/10 rounded-md font-sans text-xs text-left px-3 text-slate-400 hover:border-cyan-500/40 hover:text-white transition-colors cursor-pointer flex items-center justify-between"
              >
                <span>{baseLutName ? baseLutName : 'Compound look over existing LUT (.cube file)'}</span>
                <Sliders className="h-3.5 w-3.5 text-cyan-400" />
              </button>
            </div>

            <button
              id="analyze-generate-btn"
              type="submit"
              disabled={loading || credits <= 0}
              className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 active:scale-[0.98] disabled:opacity-50 text-white font-sans font-bold text-xs rounded-md uppercase tracking-wider transition-all shadow-lg shadow-cyan-950/40 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sliders className="h-3.5 w-3.5" />}
              {loading ? 'ANALYZING & REPLICATING GRADE...' : `ANALYZE WORKSTATION LOOK (Costs 1 Credit)`}
            </button>
          </form>
        </div>

        {/* Console alerts */}
        <div className="space-y-3 mt-4">
          {error && (
            <div id="error-message" className="border border-red-950 bg-red-950/20 p-3 rounded-lg flex gap-2 text-red-400 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div id="success-message" className="border border-emerald-950 bg-emerald-950/20 p-3 rounded-lg flex gap-2 text-emerald-400 text-xs">
              <CheckCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}
        </div>
      </div>

      {/* Real-time Fine Tune Parameters controls - 7 Cols */}
      <div className="lg:col-span-7 border border-white/10 bg-[#0F0F12] p-6 rounded-xl flex flex-col justify-between shadow-xl">
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-sans font-bold text-white flex items-center gap-2">
              <Sliders className="h-5 w-5 text-cyan-400" /> Fine-Tune Grading Matrix
            </h3>
            <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold mt-1">INTERACTIVE MATH COEFFICIENT ADJUSTMENTS</p>
          </div>

          <div className="bg-[#15151A] rounded-xl p-4 border border-white/5">
            <span className="text-cyan-400 text-[10px] tracking-wider uppercase font-bold block mb-1">GEMINI CO-PILOT ANALYSIS</span>
            <p className="text-slate-300 text-xs leading-relaxed font-sans">{currentParams.vibeDescription}</p>
          </div>

          {/* Master slider controllers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">EXPOSURE (GAIN)</span>
                <span className="text-white">{currentParams.exposure.toFixed(2)} EV</span>
              </div>
              <input
                id="exposure-slider"
                type="range"
                min="-2.0"
                max="2.0"
                step="0.05"
                value={currentParams.exposure}
                onChange={(e) => onUpdateParams({ ...currentParams, exposure: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">PIVOT CONTRAST</span>
                <span className="text-white">{currentParams.contrast.toFixed(2)}</span>
              </div>
              <input
                id="contrast-slider"
                type="range"
                min="-0.5"
                max="0.5"
                step="0.02"
                value={currentParams.contrast}
                onChange={(e) => onUpdateParams({ ...currentParams, contrast: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">CHROMA SATURATION</span>
                <span className="text-white">{currentParams.saturation.toFixed(2)}</span>
              </div>
              <input
                id="saturation-slider"
                type="range"
                min="-1.0"
                max="1.0"
                step="0.05"
                value={currentParams.saturation}
                onChange={(e) => onUpdateParams({ ...currentParams, saturation: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">COLOR TEMPERATURE</span>
                <span className="text-white">{currentParams.temperature.toFixed(2)} (K)</span>
              </div>
              <input
                id="temperature-slider"
                type="range"
                min="-0.5"
                max="0.5"
                step="0.02"
                value={currentParams.temperature}
                onChange={(e) => onUpdateParams({ ...currentParams, temperature: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">TINT (GM SHIFT)</span>
                <span className="text-white">{currentParams.tint.toFixed(2)}</span>
              </div>
              <input
                id="tint-slider"
                type="range"
                min="-0.5"
                max="0.5"
                step="0.02"
                value={currentParams.tint}
                onChange={(e) => onUpdateParams({ ...currentParams, tint: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">SHADOWS THRESHOLD</span>
                <span className="text-white">{currentParams.shadowsPivot.toFixed(2)}</span>
              </div>
              <input
                id="shadows-pivot-slider"
                type="range"
                min="0.1"
                max="0.5"
                step="0.02"
                value={currentParams.shadowsPivot}
                onChange={(e) => onUpdateParams({ ...currentParams, shadowsPivot: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400 bg-white/10 h-1 rounded"
              />
            </div>

          </div>
        </div>

        {/* LUT Download section */}
        <div className="pt-6 border-t border-white/10 mt-6 flex flex-col md:flex-row items-center gap-4">
          <div className="flex-1 w-full">
            <label className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1.5 block">CUSTOM PLUG & PLAY .CUBE LUT FILE NAME</label>
            <input
              id="preset-title-input"
              type="text"
              placeholder="e.g. Blade_Runner_Replica"
              value={presetTitle}
              onChange={(e) => setPresetTitle(e.target.value)}
              className="w-full bg-[#0A0A0C] border border-white/10 rounded px-3 py-2 text-white font-mono text-xs placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-colors"
            />
          </div>

          <button
            id="export-cube-btn"
            onClick={handleExportLUT}
            className="w-full md:w-auto px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 active:scale-95 text-white font-sans font-bold text-xs rounded-md transition-all shadow-lg shadow-cyan-950/20 cursor-pointer flex items-center justify-center gap-2 self-end uppercase tracking-wider"
          >
            <Download className="h-4 w-4" /> DOWNLOAD PLUG & PLAY .CUBE
          </button>
        </div>

      </div>

    </div>
  );
}
