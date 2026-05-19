import { useState, useEffect } from 'react';
import { User, auth, onAuthStateChanged, dbProxy, setCachedAccessToken } from './lib/firebase';
import { ColorGradeParams, InputType } from './types';
import UserConsole from './components/UserConsole';
import LUTVisualizer from './components/LUTVisualizer';
import CreateGrade from './components/CreateGrade';
import { Sliders, History, Info, Sparkles, HelpCircle, Film, Laptop, Palette, BookOpen, Download } from 'lucide-react';

const DEFAULT_PARAMS: ColorGradeParams = {
  exposure: 0.0,
  contrast: 0.0,
  saturation: 0.0,
  temperature: 0.0,
  tint: 0.0,
  highlightsColor: [0.5, 0.5, 0.5],
  shadowsColor: [0.5, 0.5, 0.5],
  highlightsPivot: 0.75,
  shadowsPivot: 0.25,
  gamma: [1.0, 1.0, 1.0],
  vibeDescription: "Load a cinematic movie name or clip keyframes to analyze color grading vectors instantly."
};

export default function App() {
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [credits, setCredits] = useState<number>(1);
  const [totalGenerated, setTotalGenerated] = useState<number>(0);
  const [userLuts, setUserLuts] = useState<any[]>([]);
  
  // Real-time workstation parameters
  const [currentParams, setCurrentParams] = useState<ColorGradeParams>(DEFAULT_PARAMS);

  // Sync user profile state
  const refreshUserProfile = async (uid: string, email: string) => {
    try {
      const stats = await dbProxy.getUserProfile(uid, email);
      setCredits(stats.credits);
      setTotalGenerated(stats.totalGenerated);

      // Load previous generations history
      const list = await dbProxy.getUserLuts(uid);
      setUserLuts(list);
    } catch (e) {
      console.error('Failed to sync profile', e);
    }
  };

  // Listen to Auth State changes
  useEffect(() => {
    if (!auth || !onAuthStateChanged) {
      // Offline fallback profile default init
      refreshUserProfile('demo_user_123', 'demo.lutist@gmail.com');
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user: any) => {
      if (user) {
        setActiveUser(user);
        refreshUserProfile(user.uid, user.email || '');
      } else {
        setActiveUser(null);
        setCachedAccessToken(null);
        // Default anonymous local profile init
        refreshUserProfile('demo_user_123', 'demo.lutist@gmail.com');
      }
    });

    return () => unsubscribe();
  }, []);

  // Set fake login profile (used for offline dev sandbox mode)
  const handleSetFakeUser = (fakeUser: any) => {
    if (fakeUser) {
      setActiveUser(fakeUser);
      refreshUserProfile(fakeUser.uid, fakeUser.email);
    } else {
      setActiveUser(null);
      refreshUserProfile('demo_user_123', 'demo.lutist@gmail.com');
    }
  };

  // Recount balances after generating
  const handleUpdateBalances = () => {
    const activeUid = activeUser ? activeUser.uid : 'demo_user_123';
    const activeEmail = activeUser ? activeUser.email || '' : 'demo.lutist@gmail.com';
    refreshUserProfile(activeUid, activeEmail);
  };

  // Quick action: load historic LUT back onto Workbench sliders to fine tune further
  const handleLoadPresetoWorkstation = (lut: any) => {
    setCurrentParams(lut.parameters);
    const scopesEl = document.getElementById('scopes-section');
    if (scopesEl) {
      scopesEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Download directly from history
  const handleQuickDownloadFromHistory = (lut: any) => {
    const blob = new Blob([lut.cubeContent], { type: 'text/plain;charset=utf-8' });
    const dlLink = document.createElement('a');
    dlLink.href = URL.createObjectURL(blob);
    dlLink.download = `${lut.title.toLowerCase().replace(/\s+/g, '_')}.cube`;
    document.body.appendChild(dlLink);
    dlLink.click();
    document.body.removeChild(dlLink);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0C] font-sans pb-16 flex flex-col justify-between">
      <div>
        {/* Visual Navigation Header */}
        <nav className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0F0F12] sticky top-0 z-40">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-tr from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Palette className="h-4.5 w-4.5 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight text-white uppercase font-sans">Luminai</span>
            </div>
            <div className="hidden md:flex gap-6 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <a href="#" className="text-cyan-400">Workspace</a>
              <a href="#scopes-section" className="hover:text-white transition-colors">Scopes</a>
              <a href="#creative-workstation" className="hover:text-white transition-colors">LUT Builder</a>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="bg-white/5 px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full animate-pulse ${credits > 0 ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-xs font-mono uppercase tracking-widest text-slate-300">{credits} Free Gen Left</span>
            </div>
            <a href="#user-system" className="bg-white text-black text-xs font-bold px-4 py-2 rounded-md hover:bg-cyan-400 transition-colors uppercase tracking-tight">
              Upgrade Plan
            </a>
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 border border-white/20 shadow-md flex items-center justify-center text-xs text-white font-mono uppercase font-bold">
              AI
            </div>
          </div>
        </nav>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 space-y-8">
          
          {/* Intro Banner */}
          <section className="bg-gradient-to-br from-indigo-500/10 to-cyan-500/10 p-6 rounded-2xl border border-cyan-500/20 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/5 rounded-full blur-3xl -z-10" />
            <div className="flex flex-col md:flex-row gap-6 items-center">
              <div className="space-y-3 flex-1">
                <div className="flex items-center gap-1.5 text-cyan-400 font-mono text-xs font-bold tracking-wider uppercase">
                  <Sparkles className="h-4 w-4 animate-pulse" /> Replicate Any Cinema Look Instantly
                </div>
                <h2 className="text-2xl md:text-3.5xl font-sans font-bold tracking-tight text-white leading-tight">
                  Hollywood Looks, Packaged into Plug & Play LUTs
                </h2>
                <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
                  Provide a famous movie name, link, or drag-and-drop video footage. Gemini analyzes the visual coordinates, exposures, and shadow curves to render a custom cinema .cube color lookup table. Direct import support for 
                  <span className="text-white font-medium"> Adobe Premiere, DaVinci Resolve, and Final Cut Pro</span>.
                </p>
              </div>
              <div className="bg-[#15151A] border border-white/5 rounded-xl p-4 flex gap-4 w-full md:w-auto self-stretch md:self-center shadow-lg">
                <div className="p-2 rounded bg-cyan-500/10 self-start">
                  <Info className="h-5 w-5 text-cyan-400" />
                </div>
                <div className="space-y-1">
                  <span className="text-white text-xs font-bold font-sans block">Colorist's First Generation Free</span>
                  <p className="text-slate-500 text-[11px] leading-relaxed max-w-xs">Connecting an account auto-credits 1 completely free generation. Paid packs top up your ledger for expanded grading iterations.</p>
                </div>
              </div>
            </div>
          </section>

        {/* Console Membership controls */}
        <UserConsole
          user={activeUser}
          credits={credits}
          totalGenerated={totalGenerated}
          onRefreshUser={handleUpdateBalances}
          onSetFakeUser={handleSetFakeUser}
        />

        {/* Real-time scopes visual representations */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
            <h3 className="text-xs font-bold font-mono tracking-widest text-[#cbd5e1] uppercase">LIVE CINEMA SCOPES & COLOR COORDINATES</h3>
          </div>
          <LUTVisualizer params={currentParams} />
        </div>

        {/* Generation & sliders Workstation module */}
        <CreateGrade
          userId={activeUser ? activeUser.uid : 'demo_user_123'}
          credits={credits}
          totalGenerated={totalGenerated}
          onRefreshUser={handleUpdateBalances}
          onUpdateParams={setCurrentParams}
          onSaveLutToHistory={(newItem) => {
            setUserLuts(prev => [newItem, ...prev]);
          }}
          currentParams={currentParams}
        />

        {/* Historic LUT preset history ledger */}
        <section className="border border-white/10 bg-[#0F0F12] p-6 rounded-xl space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-lg font-sans font-bold text-white flex items-center gap-2">
                <History className="h-5 w-5 text-cyan-400" /> Exported LUT Ledger History
              </h3>
              <p className="text-slate-500 text-[10px] tracking-widest uppercase font-bold mt-1">HISTORIC COPIED LOOKS RECORDED BY THIS PROFILE</p>
            </div>
            <span className="text-slate-400 font-mono text-xs">{userLuts.length} saved luts</span>
          </div>

          {userLuts.length === 0 ? (
            <div className="py-12 border border-dashed border-white/10 rounded-xl text-center bg-[#0A0A0C]">
              <History className="h-8 w-8 text-slate-600 mx-auto mb-2" />
              <p className="text-slate-400 text-xs font-sans">No LUT presets generated yet.</p>
              <p className="text-slate-500 text-[10px] font-mono mt-1">Ready your cinema look reference above to trigger your ledger!</p>
            </div>
          ) : (
            <div id="lut-history-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userLuts.map((lut) => (
                <div
                  key={lut.id}
                  className="border border-white/5 bg-[#15151A] rounded-xl p-4 flex flex-col justify-between hover:border-cyan-500/30 transition-all duration-200 group shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-white text-xs font-bold font-sans leading-tight truncate mr-2 block">
                        {lut.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[8px] font-mono uppercase shrink-0 ${
                        lut.inputType === InputType.MOVIE ? 'bg-cyan-950/45 border border-cyan-500/20 text-cyan-400' :
                        lut.inputType === InputType.LINK ? 'bg-blue-950/45 border border-blue-500/20 text-blue-400' :
                        'bg-white/5 border border-white/10 text-slate-300'
                      }`}>
                        {lut.inputType}
                      </span>
                    </div>

                    <div className="border border-white/5 bg-[#0A0A0C] p-2.5 rounded-lg text-[10px] font-mono leading-tight text-slate-400">
                      <div className="truncate">Source: <span className="text-white">{lut.inputValue}</span></div>
                      {lut.baseLutName && <div className="truncate text-cyan-400 mt-1 uppercase font-semibold">Base LUT Overlaid</div>}
                    </div>

                    <p className="text-slate-400 text-[10px] italic line-clamp-2 h-7 font-sans">
                      {lut.parameters.vibeDescription}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/5 pt-2.5 mt-3">
                    <button
                      id={`load-lut-${lut.id}`}
                      onClick={() => handleLoadPresetoWorkstation(lut)}
                      className="text-cyan-400 text-[10px] font-bold hover:text-cyan-300 font-mono flex items-center gap-1 cursor-pointer uppercase tracking-tight"
                    >
                      <Sliders className="h-3 w-3" /> Tune Sliders
                    </button>
                    <button
                      id={`dl-lut-${lut.id}`}
                      onClick={() => handleQuickDownloadFromHistory(lut)}
                      className="text-white hover:text-cyan-400 text-[10px] font-bold font-mono flex items-center gap-1 cursor-pointer uppercase tracking-tight"
                    >
                      <Download className="h-3 w-3" /> Quick Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* NLE Application Import Tutorials */}
        <section className="border border-white/10 bg-[#0F0F12] p-6 rounded-xl space-y-4 shadow-xl mb-16">
          <div>
            <h3 className="text-lg font-sans font-bold text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-cyan-400" /> NLE Integration Tutorials
            </h3>
            <p className="text-slate-500 text-[10px] tracking-widest uppercase font-bold mt-1">HOW TO LOAD GENERATED .CUBE PRESETS INTO VIDEO EDITORS</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-3 p-5 rounded-xl bg-[#15151A] border border-white/5">
              <span className="text-white text-xs font-bold font-sans flex items-center gap-1.5"><Sliders className="h-3.5 w-3.5 text-cyan-400" /> ADOBE PREMIERE PRO</span>
              <p className="text-slate-400 text-[11px] leading-relaxed font-sans">
                Open the <span className="text-white font-medium">Lumetri Color</span> panel. Expand the 'Basic Correction' or 'Creative' select blocks. Click 'Input LUT' dropdown list and choose <span className="text-white">Browse...</span>. Load your downloaded AI-copied .cube file.
              </p>
            </div>
            
            <div className="space-y-3 p-5 rounded-xl bg-[#15151A] border border-white/5">
              <span className="text-white text-xs font-bold font-sans flex items-center gap-1.5"><Sliders className="h-3.5 w-3.5 text-cyan-400" /> DAVINCI RESOLVE</span>
              <p className="text-slate-400 text-[11px] leading-relaxed font-sans">
                Right-click the Color nodes view, select <span className="text-white">LUTs</span> menu, click 'Update Lists'. In your project files directory, open application Settings &gt; Color Management, pick 'Open LUT Folder', copy-paste your custom .cube, and apply to any timeline node.
              </p>
            </div>

            <div className="space-y-3 p-5 rounded-xl bg-[#15151A] border border-white/5">
              <span className="text-white text-xs font-bold font-sans flex items-center gap-1.5"><Sliders className="h-3.5 w-3.5 text-cyan-400" /> FINAL CUT PRO</span>
              <p className="text-slate-400 text-[11px] leading-relaxed font-sans">
                Drag the <span className="text-white">Custom LUT</span> effect from your Effects Browser utility lists onto your active video tracks. Go to the Inspector window, click the 'LUT' dropdown, choose <span className="text-white">Choose Custom LUT...</span>, and pick your calculated file.
              </p>
            </div>
          </div>
        </section>

      </main>
      </div>

      {/* Bottom Status Bar */}
      <footer className="bg-[#0F0F12] border-t border-white/10 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 mt-12">
        <div className="flex gap-6">
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500">Status: Ready</span>
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500">Model: Gemini-Color-v4.2</span>
        </div>
        <div className="text-[10px] text-slate-600 font-mono tracking-wider uppercase">
          © 2026 LUMINAI ANALYTICS — SECURE CLOUD SANDBOX
        </div>
      </footer>
    </div>
  );
}
