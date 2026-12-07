import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, ExternalLink, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { FIREBASE_PROVIDERS_URL } from '../firebase';
import {
  mapAuthErrorAmharic,
  refreshEmailVerification,
  registerAdminWithEmailPassword,
  requestPasswordReset,
  resendVerificationEmail,
  sendAdminEmailLink,
  signInAdminWithEmailPassword,
  signInAdminWithGoogleEmail,
  signOutAdmin,
} from '../services/deenService';
import { isValidEmailFormat, LIMITS, sanitizeEmail } from '../types';

interface EmailAuthViewProps {
  currentUser: User | null;
  onVerificationSuccess: () => Promise<void>;
  onBackToStudent: () => void;
}

type AuthTab = 'email_link' | 'password';
type PasswordMode = 'signin' | 'signup' | 'reset';

export function EmailAuthView({
  currentUser,
  onVerificationSuccess,
  onBackToStudent,
}: EmailAuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('password');
  const [pwMode, setPwMode] = useState<PasswordMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [providerDisabled, setProviderDisabled] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleGoogleEmailSignIn() {
    setLoading(true);
    setErrorMsg(null);
    setProviderDisabled(false);
    try {
      await signInAdminWithGoogleEmail();
    } catch (err) {
      setErrorMsg(mapAuthErrorAmharic(err));
    } finally {
      setLoading(false);
    }
  }

  if (currentUser && !currentUser.emailVerified) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-lg flex-col justify-center px-4 py-10">
        <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              <Mail className="size-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
                የአድሚን ኢሜይል ማረጋገጫ
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {currentUser.email}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
            ወደ አድሚን ሪፖርት ከመግባትዎ በፊት የማረጋገጫ ሊንክ ወደ ኢሜይልዎ ተልኳል። Inbox ከፍተው
            ሊንኩን ይጫኑና «አረጋግጫለሁ» የሚለውን ይንኩ።
          </p>

          {infoMsg && (
            <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {infoMsg}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setErrorMsg(null);
                setInfoMsg(null);
                try {
                  const verified = await refreshEmailVerification();
                  if (verified) {
                    await onVerificationSuccess();
                  } else {
                    setErrorMsg('ኢሜይልዎ ገና አልተረጋገጠም።');
                  }
                } catch {
                  setErrorMsg('ማረጋገጥ አልተቻለም። እንደገና ይሞክሩ።');
                } finally {
                  setLoading(false);
                }
              }}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D6B53] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165441] disabled:opacity-60"
            >
              <CheckCircle2 className="size-4" />
              <span>{loading ? 'በማረጋገጥ ላይ…' : 'አረጋግጫለሁ — ቀጥል'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setErrorMsg(null);
                try {
                  await resendVerificationEmail();
                  setInfoMsg('የማረጋገጫ ኢሜይሉ በድጋሚ ተልኳል።');
                } catch (err) {
                  setErrorMsg(mapAuthErrorAmharic(err));
                } finally {
                  setLoading(false);
                }
              }}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 dark:border-emerald-950 dark:text-stone-200 dark:hover:bg-emerald-950/40"
            >
              <RefreshCw className="size-4" />
              <span>የማረጋገጫ ኢሜይል ድጋሚ ላክ</span>
            </button>

            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="text-center text-sm text-stone-500 underline underline-offset-4 hover:text-stone-800 dark:text-stone-400"
            >
              በሌላ ኢሜይል ግባ
            </button>
          </div>
        </div>
      </main>
    );
  }

  async function handleEmailLinkSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = sanitizeEmail(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setErrorMsg('እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ።');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setProviderDisabled(false);
    try {
      await sendAdminEmailLink(cleanEmail);
      setLinkSentTo(cleanEmail);
    } catch (err) {
      const mapped = mapAuthErrorAmharic(err);
      if (mapped === 'AUTH_PROVIDER_DISABLED') {
        setProviderDisabled(true);
      } else {
        setErrorMsg(mapped);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = sanitizeEmail(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setErrorMsg('እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ።');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setProviderDisabled(false);
    try {
      if (pwMode === 'reset') {
        await requestPasswordReset(cleanEmail);
        setInfoMsg('የይለፍ ቃል መቀየሪያ ሊንክ ወደ ኢሜይልዎ ተልኳል።');
      } else if (pwMode === 'signup') {
        if (password.length < 6) {
          setErrorMsg('የይለፍ ቃሉ ቢያንስ 6 ፊደላት መሆን አለበት።');
          setLoading(false);
          return;
        }
        await registerAdminWithEmailPassword(cleanEmail, password);
      } else {
        await signInAdminWithEmailPassword(cleanEmail, password);
      }
    } catch (err) {
      const mapped = mapAuthErrorAmharic(err);
      if (mapped === 'AUTH_PROVIDER_DISABLED') {
        setProviderDisabled(true);
      } else {
        setErrorMsg(mapped);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-stone-200 bg-white text-[#1D6B53] dark:border-emerald-950 dark:bg-[#13201B] dark:text-emerald-400">
          <ShieldCheck className="size-7" />
        </div>
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          አድሚን መግቢያ (በኢሜይል ብቻ)
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-300">
          ይህ ገጽ ለአድሚን ብቻ ነው። ተማሪዎች ኢሜይል ሳያስፈልጋቸው በቀጥታ ስማቸውን አስገብተው መሙላት ይችላሉ።
        </p>
      </div>

      <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]">
        <div className="space-y-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleEmailSignIn()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#1D6B53] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165441] disabled:opacity-60"
          >
            <Mail className="size-4 shrink-0" />
            <span>{loading ? 'በመግባት ላይ…' : 'በGoogle ኢሜይል ግባ (አድሚን)'}</span>
          </button>
          <p className="text-center text-xs text-stone-500 dark:text-stone-400">
            በአድሚን ኢሜይል (alfewz18@gmail.com) በቀጥታ ይግቡ።
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-stone-200 dark:bg-emerald-950" />
          <span className="text-xs text-stone-400">ወይም በኢሜይልና የይለፍ ቃል</span>
          <div className="h-px flex-1 bg-stone-200 dark:bg-emerald-950" />
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 dark:bg-[#0D1512]">
          <button
            type="button"
            onClick={() => {
              setTab('password');
              setErrorMsg(null);
              setInfoMsg(null);
              setProviderDisabled(false);
            }}
            className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'password'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-[#1A2B24] dark:text-stone-100'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
            }`}
          >
            <KeyRound className="size-4 shrink-0" />
            <span>ኢሜይልና የይለፍ ቃል</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('email_link');
              setErrorMsg(null);
              setInfoMsg(null);
              setProviderDisabled(false);
            }}
            className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'email_link'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-[#1A2B24] dark:text-stone-100'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
            }`}
          >
            <Mail className="size-4 shrink-0" />
            <span>በኢሜይል ሊንክ</span>
          </button>
        </div>

        {providerDisabled && (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <p className="font-semibold">
              በFirebase Console ውስጥ Email/Password ገና አልበራም — ከላይ ያለውን «በGoogle ኢሜይል ግባ (አድሚን)» ይጠቀሙ።
            </p>
            <a
              href={FIREBASE_PROVIDERS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
            >
              <span>Firebase Providers ክፈት</span>
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        )}

        {tab === 'email_link' ? (
          linkSentTo ? (
            <div className="space-y-3 py-2 text-sm text-stone-600 dark:text-stone-300">
              <p className="font-semibold text-[#1D6B53] dark:text-emerald-400">
                የመግቢያ ሊንክ ወደ {linkSentTo} ተልኳል።
              </p>
              <button
                type="button"
                onClick={() => setLinkSentTo(null)}
                className="text-xs underline underline-offset-4"
              >
                ሌላ ኢሜይል ሞክር
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleEmailLinkSubmit(e)} className="space-y-3">
              <div>
                <label htmlFor="admin-link-email" className="block text-sm font-medium">
                  የአድሚን ኢሜይል
                </label>
                <input
                  id="admin-link-email"
                  type="email"
                  required
                  maxLength={LIMITS.EMAIL_MAX}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alfewz18@gmail.com"
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
                />
              </div>
              {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="min-h-[44px] w-full rounded-xl border border-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-[#1D6B53] dark:border-emerald-500 dark:text-emerald-400"
              >
                {loading ? 'በመላክ ላይ…' : 'የመግቢያ ሊንክ ላክ'}
              </button>
            </form>
          )
        ) : (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
            <div className="flex items-center gap-4 border-b border-stone-100 pb-2 text-xs dark:border-emerald-950/60">
              <button
                type="button"
                onClick={() => {
                  setPwMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={pwMode === 'signin' ? 'font-bold text-[#1D6B53] underline dark:text-emerald-400' : 'text-stone-500'}
              >
                ግባ
              </button>
              <button
                type="button"
                onClick={() => {
                  setPwMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={pwMode === 'signup' ? 'font-bold text-[#1D6B53] underline dark:text-emerald-400' : 'text-stone-500'}
              >
                መለያ ክፈት
              </button>
              <button
                type="button"
                onClick={() => {
                  setPwMode('reset');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`ml-auto ${pwMode === 'reset' ? 'font-bold text-[#1D6B53] underline dark:text-emerald-400' : 'text-stone-500'}`}
              >
                የይለፍ ቃል ረሳሁ
              </button>
            </div>

            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium">
                ኢሜይል
              </label>
              <input
                id="admin-email"
                type="email"
                required
                maxLength={LIMITS.EMAIL_MAX}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alfewz18@gmail.com"
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
            </div>

            {pwMode !== 'reset' && (
              <div>
                <label htmlFor="admin-pw" className="block text-sm font-medium">
                  የይለፍ ቃል
                </label>
                <input
                  id="admin-pw"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
                />
              </div>
            )}

            {infoMsg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{infoMsg}</p>}
            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={loading || !email.trim() || (pwMode !== 'reset' && !password)}
              className="min-h-[44px] w-full rounded-xl border border-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-[#1D6B53] dark:border-emerald-500 dark:text-emerald-400"
            >
              {loading ? 'በመግባት ላይ…' : pwMode === 'reset' ? 'መቀየሪያ ላክ' : pwMode === 'signup' ? 'ተመዝገብ' : 'ግባ'}
            </button>
          </form>
        )}
      </section>

      <button
        type="button"
        onClick={onBackToStudent}
        className="mx-auto inline-flex items-center gap-2 text-sm font-medium text-[#1D6B53] underline underline-offset-4 dark:text-emerald-400"
      >
        <ArrowLeft className="size-4" />
        <span>ወደ ተማሪ ገጽ ተመለስ</span>
      </button>
    </main>
  );
}
