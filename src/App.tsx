import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarCheck2, Headphones, ShieldCheck } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { DailyTrackerView } from './components/DailyTrackerView';
import { EmailAuthView } from './components/EmailAuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InvitationGate } from './components/InvitationGate';
import { ProgressHistoryView } from './components/ProgressHistoryView';
import { StudentOnboardingView } from './components/StudentOnboardingView';
import {
  clearAdminToken,
  clearSavedStudentProfile,
  fetchStudentData,
  getAdminAuthStatus,
  getSavedStudentProfile,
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

  // Admin state (email-only auth for alfewz18@gmail.com)
  const [adminStatusReady, setAdminStatusReady] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [page, setPage] = useState<AppPage>(() => {
    if (window.location.pathname === '/admin') return 'admin';
    if (getSavedStudentProfile()) return 'tracker';
    return 'invitation';
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('alfewz_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('alfewz_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage restrictions
    }
  }, [darkMode]);

  const refreshAdminStatus = useCallback(async () => {
    try {
      const status = await getAdminAuthStatus();
      setAdminEmail(status.authenticated && status.email ? status.email : null);
    } catch {
      setAdminEmail(null);
    } finally {
      setAdminStatusReady(true);
    }
  }, []);

  useEffect(() => {
    if (page === 'admin' && !adminStatusReady) {
      void refreshAdminStatus();
    }
  }, [page, adminStatusReady, refreshAdminStatus]);

  // Load student's 30-day logs & referrals from backend without email
  useEffect(() => {
    const uid = studentProfile?.uid;
    if (!uid) {
      setStudentLogs([]);
      setStudentReferrals([]);
      return;
    }
    let active = true;
    setStudentLoading(true);
    fetchStudentData(uid)
      .then(({ profile: serverProfile, logs, referrals }) => {
        if (!active) return;
        setStudentLogs(logs);
        setStudentReferrals(referrals);
        if (serverProfile && serverProfile.monthlyGoal !== studentProfile?.monthlyGoal) {
          setStudentProfile((prev) =>
            prev ? { ...prev, monthlyGoal: serverProfile.monthlyGoal } : prev,
          );
        }
      })
      .catch((err) => {
        console.warn('Student background sync warning:', err);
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
        !adminStatusReady ? (
          <main className="mx-auto max-w-md p-10 text-center text-sm text-stone-500" role="status">
            በማረጋገጥ ላይ…
          </main>
        ) : !adminEmail ? (
          <EmailAuthView
            onAuthSuccess={(email) => setAdminEmail(email)}
            onBackToStudent={() => navigate('tracker')}
          />
        ) : (
          <AdminDashboardView
            adminEmail={adminEmail}
            onSignOut={() => {
              clearAdminToken();
              setAdminEmail(null);
            }}
          />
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
