import { useState, FormEvent } from 'react';
import { User, auth, googleProvider, signInWithPopup, dbProxy, setCachedAccessToken } from '../lib/firebase';
import { GoogleAuthProvider } from 'firebase/auth';
import { KeyRound, CreditCard, Sparkles, LogOut, CheckCircle, Smartphone, HelpCircle, History, RefreshCcw } from 'lucide-react';
import { UpgradePackage } from '../types';

interface UserConsoleProps {
  user: User | null;
  credits: number;
  totalGenerated: number;
  onRefreshUser: () => void;
  onSetFakeUser: (user: any) => void;
}

const UPGRADE_PACKAGES: UpgradePackage[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    price: 5,
    credits: 3,
    description: 'Perfect for indies, test out grades across multi-scene projects. Plug and play.'
  },
  {
    id: 'pro_colorist',
    name: 'Pro Colorist Pack',
    price: 10,
    credits: 10,
    description: 'Best deal. Complete multiple short film templates or match look templates for clients.'
  }
];

export default function UserConsole({
  user,
  credits,
  totalGenerated,
  onRefreshUser,
  onSetFakeUser
}: UserConsoleProps) {
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [selectedPack, setSelectedPack] = useState<UpgradePackage | null>(null);
  const [paymentStep, setPaymentStep] = useState<'details' | 'processing' | 'success'>('details');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  // Handle Google popup sign in
  const handleGoogleSignIn = async () => {
    setLoadingLogin(true);
    try {
      if (auth) {
        const result = await signInWithPopup(auth, googleProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          setCachedAccessToken(credential.accessToken);
        }
        if (result.user) {
          onRefreshUser();
        }
      } else {
        // Fallback local demo profile
        const sampleUser = {
          uid: 'demo_user_123',
          email: 'demo.lutist@gmail.com',
          displayName: 'DIT Demo',
          photoURL: null
        };
        onSetFakeUser(sampleUser);
      }
    } catch (e) {
      console.error('Authentications failed: ', e);
    } finally {
      setLoadingLogin(false);
    }
  };

  const handleSignOut = () => {
    if (auth) {
      auth.signOut();
    }
    // Wipe fake user as well
    onSetFakeUser(null);
  };

  // Trigger payments portal
  const triggerCheckout = (pack: UpgradePackage) => {
    setSelectedPack(pack);
    setPaymentStep('details');
  };

  const handleProcessPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPack) return;

    setPaymentStep('processing');

    // Mimic standard high-end Gateway response latencies
    setTimeout(async () => {
      const activeUid = user ? user.uid : 'demo_user_123';
      const currentCredits = credits + selectedPack.credits;

      await dbProxy.updateUserBalance(activeUid, currentCredits, totalGenerated);
      setPaymentStep('success');
      onRefreshUser();

      // Complete checkout after delay
      setTimeout(() => {
        setSelectedPack(null);
      }, 2500);

    }, 2000);
  };

  return (
    <div id="user-system" className="border border-white/10 bg-[#0F0F12] p-6 rounded-xl space-y-6 shadow-xl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl font-sans font-bold tracking-tight text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-cyan-400" /> Colorist Membership Console
          </h2>
          <p className="text-slate-500 text-xs font-mono mt-1 tracking-widest uppercase">SECURE CLOUD PLAYGROUND / MONETIZATION</p>
        </div>

        <div>
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-white text-sm font-semibold">{user.displayName || 'Cinema Colorist'}</p>
                <p className="text-slate-500 text-xs font-mono">{user.email}</p>
              </div>
              <button
                id="sign-out-btn"
                onClick={handleSignOut}
                className="p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-red-500/10 hover:border-red-500/30 text-slate-400 hover:text-red-400 transition-all text-xs flex items-center gap-1 cursor-pointer"
                title="Sign out of Console"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          ) : (
            <button
              id="sign-in-btn"
              onClick={handleGoogleSignIn}
              disabled={loadingLogin}
              className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 active:scale-95 disabled:opacity-50 text-white rounded-md font-sans text-xs flex items-center gap-2 font-bold uppercase tracking-wider shadow-lg shadow-cyan-950/40 transition-all cursor-pointer"
            >
              <KeyRound className="h-4 w-4" /> {loadingLogin ? 'AUTHENTICATING...' : 'SIGN UP / CONNECT GOOGLE'}
            </button>
          )}
        </div>
      </div>

      {/* Credit allocation meter */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-white/5 bg-[#15151A] p-4 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-slate-500 text-[10px] font-mono tracking-wider block uppercase">SIGNUP BONUS</span>
            <span className="text-cyan-400 text-xs font-bold">1st Generation Free</span>
          </div>
          <CheckCircle className="h-8 w-8 text-cyan-400 opacity-40" />
        </div>

        <div className="border border-white/5 bg-[#15151A] p-4 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-slate-500 text-[10px] font-mono tracking-wider block uppercase">REMAINING CREATIVE CREDITS</span>
            <span className={`text-xl font-sans font-bold ${credits > 0 ? 'text-cyan-400' : 'text-red-400'}`}>
              {credits} {credits === 1 ? 'LUT' : 'LUTs'}
            </span>
          </div>
          <CreditCard className="h-8 w-8 text-cyan-400 opacity-40" />
        </div>

        <div className="border border-white/5 bg-[#15151A] p-4 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-slate-500 text-[10px] font-mono tracking-wider block uppercase">TOTAL GENERATIONS</span>
            <span className="text-white text-xl font-sans font-bold">{totalGenerated} grades</span>
          </div>
          <History className="h-8 w-8 text-blue-400 opacity-40" />
        </div>
      </div>

      {/* Purchase / Monetization Panels */}
      <div>
        <h3 className="text-xs font-bold font-mono text-slate-400 mb-3 block uppercase tracking-wider">TOP-UP COLORIST CREDITS</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {UPGRADE_PACKAGES.map((pkg) => (
            <div
              key={pkg.id}
              className="border border-white/5 bg-[#15151A] p-5 rounded-xl flex flex-col justify-between hover:border-cyan-500/20 transition-all group"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-white font-sans font-bold text-base group-hover:text-cyan-400 transition-colors">
                    {pkg.name}
                  </span>
                  <span className="text-cyan-400 font-sans font-extrabold text-lg">${pkg.price}</span>
                </div>
                <p className="text-slate-400 text-xs font-normal mb-4 leading-relaxed">{pkg.description}</p>
              </div>

              <div className="flex items-center justify-between border-t border-white/5 pt-3">
                <span className="text-slate-500 text-xs font-mono">{pkg.credits} Generations (${(pkg.price / pkg.credits).toFixed(2)}/lut)</span>
                <button
                  id={`buy-pack-${pkg.id}`}
                  onClick={() => triggerCheckout(pkg)}
                  className="px-4 py-1.5 bg-white hover:bg-cyan-400 text-black font-sans font-extrabold rounded text-xs uppercase tracking-wider transition-colors duration-250 cursor-pointer"
                >
                  Buy Pack
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive payment Modal simulation */}
      {selectedPack && (
        <div id="payment-gateway-modal" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md border border-white/10 bg-[#0F0F12] rounded-xl overflow-hidden shadow-2xl animate-fade-in">
            <div className="border-b border-white/10 p-5 flex items-center justify-between bg-[#0F0F12]">
              <div>
                <h4 className="text-white font-bold font-sans">Secure Checkout Platform</h4>
                <p className="text-slate-500 text-xs font-mono">Simulated via Sandbox Gateway</p>
              </div>
              <button
                id="close-payment-btn"
                onClick={() => setSelectedPack(null)}
                className="text-slate-500 hover:text-white text-lg font-mono px-2 py-0.5 rounded hover:bg-white/5 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-6">
              {paymentStep === 'details' && (
                <form id="payment-form" onSubmit={handleProcessPayment} className="space-y-4">
                  <div className="bg-[#15151A] p-3 rounded border border-white/5 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400 text-xs font-mono block">Purchasing Pack</span>
                      <span className="text-white text-sm font-semibold">{selectedPack.name}</span>
                    </div>
                    <span className="text-cyan-400 font-sans font-bold text-lg">${selectedPack.price}.00</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="text-slate-400 text-xs font-mono mb-1 block">CARD NUMBER (SIMULATED)</label>
                      <input
                        type="text"
                        placeholder="4242 4242 4242 4242"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        required
                        className="w-full bg-[#15151A] border border-white/10 rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                        maxLength={19}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-slate-400 text-xs font-mono mb-1 block">EXPIRY DATE</label>
                        <input
                          type="text"
                          placeholder="MM/YY"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          required
                          className="w-full bg-[#15151A] border border-white/10 rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                          maxLength={5}
                        />
                      </div>
                      <div>
                        <label className="text-slate-400 text-xs font-mono mb-1 block">SECURITY CODE</label>
                        <input
                          type="password"
                          placeholder="CVC"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value)}
                          required
                          className="w-full bg-[#15151A] border border-white/10 rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                          maxLength={4}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    id="submit-payment-btn"
                    type="submit"
                    className="w-full py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-mono font-semibold text-xs rounded transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    CONFIRM & PAY ${selectedPack.price}.00
                  </button>
                </form>
              )}

              {paymentStep === 'processing' && (
                <div id="payment-processing" className="py-8 flex flex-col items-center justify-center space-y-4">
                  <RefreshCcw className="h-10 w-10 text-cyan-400 animate-spin" />
                  <div className="text-center">
                    <p className="text-white text-sm font-semibold">Contacting Bank Servers...</p>
                    <p className="text-slate-500 text-xs font-mono mt-1">Processing simulated checkout token</p>
                  </div>
                </div>
              )}

              {paymentStep === 'success' && (
                <div id="payment-success" className="py-8 flex flex-col items-center justify-center space-y-4 text-center">
                  <CheckCircle className="h-12 w-12 text-cyan-400 animate-bounce" />
                  <div>
                    <p className="text-white text-sm font-bold">MONETIZATION PAYMENT COMPLETED!</p>
                    <p className="text-cyan-400 text-xs font-mono mt-1">+{selectedPack.credits} Creative Credits Added</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
