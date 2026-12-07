import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { BarChart3, CalendarCheck2, Headphones, ShieldCheck } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { DailyTrackerView } from './components/DailyTrackerView';
import { EmailAuthView } from './components/EmailAuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InvitationGate } from './components/InvitationGate';
import { ProgressHistoryView } from './components/ProgressHistoryView';
import { StudentOnboardingView } from './components/StudentOnboardingView';
import { auth } from './firebase';
import {
  checkIsAdmin,
  clearSavedStudentProfile,
  completeEmailLinkSignIn,
  fetchStudentRecentLogs,
  fetchStudentReferrals,
  getSavedStudentProfile,
  getStoredPendingEmail,
  isIncomingEmailLink,
  signOutAdmin,
} from './services/deenService';
import { DailyLog, Referral, StudentProfile } from './types';

type AppPage = 'invitation' | 'tracker' | 'history' | 'admin';

function AppShell() {
  // Student state (no email required)
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(() =>
    getSavedStudentProfile(),
  );
  const [studentLogs, setStudentLogs] = useState<DailyLog[]>([]);
  const [studentReferrals, setStudentReferrals] = useState<Referral[]>([]);
  const [studentLoading, setStudentLoading] = useState(false);

  // Admin state (strictly email-only auth)
  const [adminAuthReady, setAdminAuthReady] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [page, setPage] = useState<AppPage>(() => {
    if (window.location.pathname === '/admin') return 'admin';
    if (getSavedStudentProfile()) return 'tracker';
    return 'invitation';
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return window.localStorage.getItem('alfewz_theme') === 'dark';
  });

  const [emailLinkPrompt, setEmailLinkPrompt] = useState(false);
  const [emailLinkInput, setEmailLinkInput] = useState('');
  const [emailLinkError, setEmailLinkError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('alfewz_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('alfewz_theme', 'light');
    }
  }, [darkMode]);

  // Handle incoming admin passwordless email sign-in link
  useEffect(() => {
    if (!isIncomingEmailLink()) return;
    const stored = getStoredPendingEmail();
    if (!stored) {
      setEmailLinkPrompt(true);
      return;
    }
    completeEmailLinkSignIn(stored).catch(() => {
      setEmailLinkPrompt(true);
    });
  }, []);

  const [adminError, setAdminError] = useState<string | null>(null);

  const hydrateAdmin = useCallback(async (firebaseUser: User | null) => {
    setAdminError(null);
    if (!firebaseUser) {
      setAdminUser(null);
      setIsAdmin(false);
      setAdminAuthReady(true);
      return;
    }

    // Verify the cached token is valid; if stale/revoked (auth/permission-denied-on-the-service),
    // sign out so it never poisons Firestore requests on student routes.
    try {
      await firebaseUser.getIdToken(false);
    } catch {
      await signOutAdmin().catch(() => {});
      setAdminUser(null);
      setIsAdmin(false);
      setAdminAuthReady(true);
      setAdminError('የመግቢያ ክፍለ-ጊዜው ጊዜው አልፏል ወይም ተቋርጧል። እባክዎ እንደገና ይግቡ።');
      return;
    }

    setAdminUser(firebaseUser);
    if (!firebaseUser.emailVerified) {
      setIsAdmin(false);
      setAdminAuthReady(true);
      return;
    }

    try {
      const flag = await checkIsAdmin(firebaseUser);
      setIsAdmin(flag);
    } catch (err) {
      console.error('Admin check warning:', err);
      setIsAdmin(false);
      setAdminError('ከአገልጋዩ ጋር መገናኘት አልተቻለም። እባክዎ ኢንተርኔትዎን አረጋግጠው እንደገና ይሞክሩ።');
    } finally {
      setAdminAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      void hydrateAdmin(u);
    });
    return unsub;
  }, [hydrateAdmin]);

  // Load student's own 30-day logs & referrals directly from Firestore without email
  useEffect(() => {
    const uid = studentProfile?.uid;
    if (!uid) {
      setStudentLogs([]);
      setStudentReferrals([]);
      return;
    }
    let active = true;
    setStudentLoading(true);
    Promise.all([fetchStudentRecentLogs(uid, 30), fetchStudentReferrals(uid)])
      .then(([logsData, refData]) => {
        if (!active) return;
        setStudentLogs(logsData);
        setStudentReferrals(refData);
      })
      .catch((err) => {
        console.warn('Student background sync failed:', err);
      })
      .finally(() => {
        if (active) setStudentLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studentProfile?.uid]);

  function navigate(nextPage: AppPage) {
    setPage(nextPage);
    const targetPath = nextPage === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, document.title, targetPath);
    }
  }

  function handleLogSaved(saved: DailyLog) {
    setStudentLogs((prev) => {
      const filtered = prev.filter((item) => item.day !== saved.day);
      return [saved, ...filtered].sort((a, b) => b.day.localeCompare(a.day));
    });
  }

  if (emailLinkPrompt) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setEmailLinkError(null);
            try {
              await completeEmailLinkSignIn(emailLinkInput);
              setEmailLinkPrompt(false);
            } catch {
              setEmailLinkError('ሊንኩ ልክ አይደለም ወይም ጊዜው አልፏል። በአዲስ ኢሜይል ሊንክ ይሞክሩ።');
            }
          }}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]"
        >
          <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
            የአድሚን ኢሜይል ያረጋግጡ
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            መግባትዎን ለማጠናቀቅ የመግቢያ ሊንኩ የተላከበትን ኢሜይል ያስገቡ።
          </p>
          <input
            type="email"
            required
            value={emailLinkInput}
            onChange={(e) => setEmailLinkInput(e.target.value)}
            placeholder="alfewz18@gmail.com"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
          />
          {emailLinkError && <p className="text-xs text-red-600">{emailLinkError}</p>}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-white"
          >
            መግባት አጠናቅቅ
          </button>
        </form>
      </main>
    );
  }

  const isVerifiedAdmin = Boolean(adminUser && adminUser.emailVerified && isAdmin);

  return (
    <div className="min-h-screen bg-[#FAF8F2] text-[#111C18] dark:bg-[#0D1512] dark:text-[#EEF3F0]">
      {/* Top Bar Contract: [Brand title] — [nav links] — [1 primary action] */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-[#FAF8F2]/90 backdrop-blur-md dark:border-emerald-950 dark:bg-[#0D1512]/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 lg:px-8">
          <button
            type="button"
            onClick={() => navigate(studentProfile ? 'tracker' : 'invitation')}
            className="text-lg font-bold tracking-tight text-[#1D6B53] whitespace-nowrap shrink-0 dark:text-emerald-400"
          >
            የማን ይተካኝ
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex dark:text-stone-300">
            <button
              type="button"
              onClick={() => navigate('tracker')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-stone-900 dark:hover:text-white ${
                page === 'tracker' ? 'font-semibold text-[#1D6B53] underline underline-offset-8 dark:text-emerald-400' : ''
              }`}
            >
              ዕለታዊ ቻሌንጅ
            </button>
            <button
              type="button"
              onClick={() => navigate('history')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-stone-900 dark:hover:text-white ${
                page === 'history' ? 'font-semibold text-[#1D6B53] underline underline-offset-8 dark:text-emerald-400' : ''
              }`}
            >
              ታሪክ እና እድገት
            </button>
            <button
              type="button"
              onClick={() => navigate('invitation')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-stone-900 dark:hover:text-white ${
                page === 'invitation' ? 'font-semibold text-[#1D6B53] underline underline-offset-8 dark:text-emerald-400' : ''
              }`}
            >
              የግብዣ ድምፅ
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                page === 'admin'
                  ? 'border-[#1D6B53] bg-[#1D6B53] text-white'
                  : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-100'
              }`}
            >
              አድሚን
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {page === 'admin' ? (
        !adminAuthReady ? (
          <main className="mx-auto max-w-md p-10 text-center text-sm text-stone-500" role="status">
            በማረጋገጥ ላይ…
          </main>
        ) : !adminUser || !adminUser.emailVerified ? (
          <EmailAuthView
            currentUser={adminUser}
            onVerificationSuccess={async () => {
              await hydrateAdmin(auth.currentUser);
            }}
            onBackToStudent={() => navigate('tracker')}
          />
        ) : isVerifiedAdmin ? (
          <AdminDashboardView adminEmail={adminUser.email || 'አድሚን'} />
        ) : (
          <main className="mx-auto max-w-lg px-4 py-12">
            <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-center dark:border-emerald-950 dark:bg-[#13201B]">
              <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
                {adminError ? 'የግንኙነት ችግር አጋጥሟል' : 'ይህ ሂሳብ አድሚን አይደለም'}
              </h1>
              <p className="text-sm text-stone-600 dark:text-stone-300">
                {adminError || (
                  <>
                    አሁን የገቡት በ <span className="font-semibold">{adminUser.email}</span> ነው። የአድሚን
                    ሪፖርትን ለማየት በአድሚን ኢሜይል (alfewz18@gmail.com) ይግቡ።
                  </>
                )}
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('tracker')}
                  className="rounded-xl bg-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  ወደ ተማሪ ገጽ
                </button>
                <button
                  type="button"
                  onClick={() => void signOutAdmin()}
                  className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium dark:border-emerald-950"
                >
                  ውጣና በአድሚን ግባ
                </button>
              </div>
            </div>
          </main>
        )
      ) : page === 'invitation' ? (
        <InvitationGate
          isSignedIn={Boolean(studentProfile)}
          onContinue={() => navigate('tracker')}
        />
      ) : !studentProfile ? (
        <StudentOnboardingView
          onSuccess={(prof) => {
            setStudentProfile(prof);
            navigate('tracker');
          }}
          onBackToInvitation={() => navigate('invitation')}
        />
      ) : studentLoading && studentLogs.length === 0 ? (
        <main className="mx-auto max-w-md p-10 text-center text-sm text-stone-500" role="status">
          በመጫን ላይ…
        </main>
      ) : page === 'history' ? (
        <ProgressHistoryView
          profile={studentProfile}
          logs={studentLogs}
          referrals={studentReferrals}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onProfileUpdated={(updated) => setStudentProfile(updated)}
          onSwitchStudentName={() => {
            clearSavedStudentProfile();
            setStudentProfile(null);
            setStudentLogs([]);
            setStudentReferrals([]);
            navigate('tracker');
          }}
        />
      ) : (
        <DailyTrackerView
          profile={studentProfile}
          logs={studentLogs}
          referrals={studentReferrals}
          onLogSaved={handleLogSaved}
          onReferralsChanged={(updated) => setStudentReferrals(updated)}
          onOpenHistory={() => navigate('history')}
        />
      )}

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="የሞባይል ዳሰሳ"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-stone-200 bg-[#FAF8F2]/95 backdrop-blur-md md:hidden dark:border-emerald-950 dark:bg-[#0D1512]/95"
      >
        <div className="grid h-15 grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => navigate('tracker')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              page === 'tracker' ? 'text-[#1D6B53] dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <CalendarCheck2 className="size-5" />
            <span>ዕለታዊ</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('history')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              page === 'history' ? 'text-[#1D6B53] dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <BarChart3 className="size-5" />
            <span>ታሪክ</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('invitation')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              page === 'invitation' ? 'text-[#1D6B53] dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <Headphones className="size-5" />
            <span>ግብዣ</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              page === 'admin' ? 'text-[#1D6B53] dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <ShieldCheck className="size-5" />
            <span>አድሚን</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
