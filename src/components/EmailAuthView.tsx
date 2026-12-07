import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import {
  getAdminAuthStatus,
  loginAdminAccount,
  setupAdminAccount,
} from '../services/deenService';
import { ADMIN_EMAIL, isValidEmailFormat, LIMITS, sanitizeEmail } from '../types';

interface EmailAuthViewProps {
  onAuthSuccess: (email: string) => void;
  onBackToStudent: () => void;
}

export function EmailAuthView({ onAuthSuccess, onBackToStudent }: EmailAuthViewProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [hasPassword, setHasPassword] = useState(true);
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAdminAuthStatus()
      .then((res) => {
        if (!active) return;
        setHasPassword(res.hasPassword);
        if (res.adminEmail) setEmail(res.adminEmail);
        if (res.authenticated && res.email) {
          onAuthSuccess(res.email);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('የአድሚን ሁኔታን ማረጋገጥ አልተቻለም።');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onAuthSuccess]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = sanitizeEmail(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setErrorMsg('እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ።');
      return;
    }

    if (!hasPassword) {
      if (password.length < 6) {
        setErrorMsg('የይለፍ ቃሉ ቢያንስ 6 ፊደላት መሆን አለበት።');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('ሁለቱ የይለፍ ቃሎች አይመሳሰሉም።');
        return;
      }
    } else if (!password) {
      setErrorMsg('እባክዎ የይለፍ ቃል ያስገቡ።');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = hasPassword
        ? await loginAdminAccount(cleanEmail, password)
        : await setupAdminAccount(cleanEmail, password);
      onAuthSuccess(result.email);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'መግባት አልተቻለም።');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-stone-200 bg-white text-[#1D6B53] dark:border-emerald-950 dark:bg-[#13201B] dark:text-emerald-400">
          <ShieldCheck className="size-7" />
        </div>
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          {hasPassword ? 'አድሚን መግቢያ (በኢሜይል ብቻ)' : 'የአድሚን መለያ ማዋቀር'}
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-300">
          {hasPassword
            ? 'ይህ ገጽ ለአድሚን ብቻ ነው። ተማሪዎች ኢሜይል ሳያስፈልጋቸው በቀጥታ ስማቸውን አስገብተው መሙላት ይችላሉ።'
            : 'ለመጀመሪያ ጊዜ የአድሚን የይለፍ ቃል ያዘጋጁ። ከዚያ በኋላ በኢሜይልና በዚህ የይለፍ ቃል መግባት ይችላሉ።'}
        </p>
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]">
        {statusLoading ? (
          <div className="space-y-3 py-4" role="status">
            <div className="h-10 animate-pulse rounded-xl bg-stone-100 dark:bg-[#0D1512]" />
            <div className="h-10 animate-pulse rounded-xl bg-stone-100 dark:bg-[#0D1512]" />
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                የአድሚን ኢሜይል
              </label>
              <input
                id="admin-email"
                type="email"
                required
                maxLength={LIMITS.EMAIL_MAX}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={ADMIN_EMAIL}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
            </div>

            <div>
              <label htmlFor="admin-pw" className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                {hasPassword ? 'የይለፍ ቃል' : 'አዲስ የይለፍ ቃል (ቢያንስ 6 ፊደላት)'}
              </label>
              <input
                id="admin-pw"
                type="password"
                required
                minLength={hasPassword ? 1 : 6}
                autoComplete={hasPassword ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
            </div>

            {!hasPassword && (
              <div>
                <label htmlFor="admin-pw-confirm" className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  የይለፍ ቃሉን በድጋሚ ያስገቡ
                </label>
                <input
                  id="admin-pw-confirm"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
                />
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !email.trim() || !password}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D6B53] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165441] disabled:opacity-60"
            >
              <KeyRound className="size-4 shrink-0" />
              <span>
                {submitting
                  ? 'በመግባት ላይ…'
                  : hasPassword
                    ? 'ወደ አድሚን ገጽ ግባ'
                    : 'የይለፍ ቃል አዘጋጅና ግባ'}
              </span>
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
