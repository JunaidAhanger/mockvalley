import { Suspense, lazy, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { BottomNav, type NavTab } from "./components/BottomNav";
import { LegalLinksRow, type LegalDocKey } from "./components/LegalLinksRow";
import { WelcomeModal, hasSeenWelcome, markWelcomeSeen } from "./components/WelcomeModal";
import {
  checkIsPaid,
  ensureUserProfile,
  getCurrentSession,
  onAuthStateChange,
} from "./lib/practiceApi";
import { isSupabaseConfigured } from "./lib/supabase";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";

const PracticePage = lazy(() =>
  import("./pages/PracticePage").then((m) => ({ default: m.PracticePage }))
);
const CurrentAffairsPage = lazy(() =>
  import("./pages/CurrentAffairsPage").then((m) => ({ default: m.CurrentAffairsPage }))
);
const ExamPage = lazy(() =>
  import("./pages/ExamPage").then((m) => ({ default: m.ExamPage }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);
const UpgradePage = lazy(() =>
  import("./pages/UpgradePage").then((m) => ({ default: m.UpgradePage }))
);
const MyPlanPage = lazy(() =>
  import("./pages/MyPlanPage").then((m) => ({ default: m.MyPlanPage }))
);
const TermsPage = lazy(() =>
  import("./pages/TermsPage").then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage }))
);
const RefundPage = lazy(() =>
  import("./pages/RefundPage").then((m) => ({ default: m.RefundPage }))
);
const ContactPage = lazy(() =>
  import("./pages/ContactPage").then((m) => ({ default: m.ContactPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

type ScreenMode = "nav" | "upgrade" | "plan" | "legal" | "not-found";

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [tabReloadKey, setTabReloadKey] = useState(0);
  const [screenMode, setScreenMode] = useState<ScreenMode>("nav");
  const [legalDoc, setLegalDoc] = useState<LegalDocKey>("terms");
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !hasSeenWelcome());

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isPaid, setIsPaid] = useState(false);

  useEffect(() => {
    let active = true;

    getCurrentSession()
      .then(async (session) => {
        if (!active) return;
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          await ensureUserProfile().catch(() => {});
          const paid = await checkIsPaid().catch(() => false);
          if (active) setIsPaid(paid);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const unsubscribe = onAuthStateChange(async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        await ensureUserProfile().catch(() => {});
        const paid = await checkIsPaid().catch(() => false);
        if (active) setIsPaid(paid);
      } else {
        setIsPaid(false);
        setScreenMode("nav");
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleSelectNavTab = (tab: NavTab) => {
    setScreenMode("nav");
    setActiveTab(tab);
    setTabReloadKey((k) => k + 1);
  };

  const handleOpenLegal = (doc: LegalDocKey) => {
    setLegalDoc(doc);
    setScreenMode("legal");
  };

  const handleDismissWelcome = () => {
    markWelcomeSeen();
    setShowWelcome(false);
  };

  const renderScreen = () => {
    if (authLoading) {
      return (
        <main className="page-container">
          <div className="state-card" role="status">
            Checking your session...
          </div>
        </main>
      );
    }

    if (screenMode === "not-found") {
      return (
        <NotFoundPage
          onGoHome={() => {
            setScreenMode("nav");
            setActiveTab("home");
          }}
        />
      );
    }

    if (screenMode === "legal") {
      const backHandler = () => {
        setScreenMode("nav");
      };
      if (legalDoc === "privacy") return <PrivacyPage onBack={backHandler} />;
      if (legalDoc === "refund") return <RefundPage onBack={backHandler} />;
      if (legalDoc === "contact") return <ContactPage onBack={backHandler} />;
      return <TermsPage onBack={backHandler} />;
    }

    if (screenMode === "plan") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google to view or buy a pass."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <MyPlanPage
          isPaid={isPaid}
          onPassStateChanged={setIsPaid}
          onBackToPractice={() => {
            setScreenMode("nav");
            setActiveTab("practice");
          }}
          onOpenLegal={handleOpenLegal}
        />
      );
    }

    if (screenMode === "upgrade") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google before viewing pass options."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <UpgradePage
          onBackToPractice={() => {
            setScreenMode("nav");
            setActiveTab("practice");
          }}
          onOpenProfile={() => {
            setScreenMode("nav");
            setActiveTab("profile");
          }}
          onOpenMyPlan={() => setScreenMode("plan")}
        />
      );
    }

    if (activeTab === "current-affairs") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google to view Current Affairs."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <CurrentAffairsPage
          key={`current-affairs-${tabReloadKey}`}
          onOpenUpgrade={() => setScreenMode("upgrade")}
        />
      );
    }

    if (activeTab === "practice") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google to start practicing by topic."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <PracticePage
          key={`practice-${tabReloadKey}`}
          onOpenUpgrade={() => setScreenMode("upgrade")}
        />
      );
    }

    if (activeTab === "exam") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google to take timed exams."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <ExamPage
          key={`exam-${tabReloadKey}`}
          onOpenUpgrade={() => setScreenMode("upgrade")}
        />
      );
    }

    if (activeTab === "profile") {
      if (!user) {
        return (
          <LoginPage
            reasonMessage="Sign in with Google to view your profile."
            onOpenLegal={handleOpenLegal}
          />
        );
      }
      return (
        <ProfilePage
          email={user.email ?? null}
          isPaid={isPaid}
          onOpenUpgrade={() => setScreenMode("plan")}
          onOpenLegal={handleOpenLegal}
        />
      );
    }

    return (
      <HomePage
        onOpenSection={(tab) => {
          setScreenMode("nav");
          setActiveTab(tab);
        }}
        statusMessage={null}
      />
    );
  };

  return (
    <div className="app-shell">
      {!isSupabaseConfigured && (
        <div className="page-container" style={{ paddingBottom: 0 }}>
          <div className="notice-banner" role="status">
            Supabase keys are not set yet. Copy <strong>.env.example</strong> to{" "}
            <strong>.env</strong> and add your project URL and anon key.
          </div>
        </div>
      )}

      <Suspense
        fallback={
          <main className="page-container">
            <div className="state-card" role="status">
              Loading screen...
            </div>
          </main>
        }
      >
        {renderScreen()}
      </Suspense>

      <footer className="app-footer">
        <LegalLinksRow onOpenDoc={handleOpenLegal} />
      </footer>

      <WelcomeModal isOpen={showWelcome} onDismiss={handleDismissWelcome} />

      <BottomNav
        activeTab={screenMode === "nav" ? activeTab : "profile"}
        onSelectTab={handleSelectNavTab}
      />
    </div>
  );
}

export default App;