import { FormEvent, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { registerOrLoadStudentProfile } from '../services/deenService';
import { LIMITS, sanitizeName, StudentProfile } from '../types';

interface StudentOnboardingViewProps {
  onSuccess: (profile: StudentProfile) => void;
  onBackToInvitation: () => void;
}

export function StudentOnboardingView({
  onSuccess,
  onBackToInvitation,
}: StudentOnboardingViewProps) {
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = sanitizeName(fullName);
    if (!clean) {
      setErrorMsg('እባክዎ ሙሉ ስምዎን ያስገቡ።');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const profile = await registerOrLoadStudentProfile(clean);
      onSuccess(profile);
    } catch {
      setErrorMsg('መጀመር አልተቻለም። እባክዎ እንደገና ይሞክሩ።');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-3 text-center">
        <img
          src="/media/al-fewz-logo.png"
          alt="አልፈውዝ የቁርአን ማዕከል ሎጎ"
          width={80}
          height={80}
          referrerPolicy="no-referrer"
          className="mx-auto size-20 rounded-xl border border-stone-200 bg-white object-contain p-1.5 dark:border-emerald-950 dark:bg-[#13201B]"
        />
        <p className="text-xs font-medium text-[#1D6B53] dark:text-emerald-400">
          አልፈውዝ የቁርአን ማዕከል · የማን ይተካኝ
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
          የተማሪዎች ዕለታዊ ቻሌንጅ
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-300">
          ያለ ኢሜይል እና ያለ የይለፍ ቃል ስምዎን ብቻ አስገብተው ዕለታዊ የኢባዳ ክትትልዎን ይጀምሩ።
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]"
      >
        <div>
          <label
            htmlFor="student-full-name"
            className="block text-sm font-semibold text-stone-800 dark:text-stone-200"
          >
            ሙሉ ስምዎን ያስገቡ
          </label>
          <input
            id="student-full-name"
            type="text"
            required
            autoFocus
            maxLength={LIMITS.FULL_NAME_MAX}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="ለምሳሌ፦ አብዱላሂ መሐመድ"
            className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-3 text-sm text-stone-900 outline-none focus:border-[#1D6B53] focus:bg-white dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100 dark:focus:border-emerald-500"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !fullName.trim()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D6B53] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165441] disabled:opacity-60"
        >
          <span>{loading ? 'በመጀመር ላይ…' : 'ቻሌንጁን ጀምር'}</span>
          <ArrowRight className="size-4" />
        </button>
      </form>

      <button
        type="button"
        onClick={onBackToInvitation}
        className="mx-auto inline-flex items-center gap-2 text-sm font-medium text-[#1D6B53] underline underline-offset-4 hover:text-[#165441] dark:text-emerald-400"
      >
        <ArrowLeft className="size-4" />
        <span>ወደ የግብዣ ድምፅ ተመለስ</span>
      </button>
    </main>
  );
}
