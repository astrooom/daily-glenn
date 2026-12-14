import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { PrintEdition } from "./components/PrintEdition/PrintEdition";
import { KEYS, useStored } from "./lib/storage";
import { DonePage } from "./pages/DonePage";
import { EditionPage } from "./pages/EditionPage";
import { HowWeChoosePage } from "./pages/HowWeChoosePage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { PreferencesPage } from "./pages/PreferencesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StoryPage } from "./pages/StoryPage";
import { Shell } from "./shells/Shell";
import { AppProvider } from "./state/AppContext";

/** Onboarding shows once (SPEC 2.3 / 8); Settings → Advanced settings can restart it (for testing). */
function FirstVisit() {
  const [onboarded] = useStored<boolean>(KEYS.onboarded, false);
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    if (!onboarded && loc.pathname === "/") nav("/onboarding", { replace: true });
  }, [onboarded, loc.pathname, nav]);
  return null;
}

/** Move focus to <main> on route change so screen readers announce the new page. */
function FocusOnNavigate() {
  const loc = useLocation();
  useEffect(() => {
    if (loc.pathname === "/" && !loc.search) return;
    document.getElementById("main")?.focus({ preventScroll: false });
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return null;
}

export function App() {
  return (
    <HashRouter useTransitions={false} /* route changes must render synchronously inside view transitions (lib/viewTransition.ts) */>
      <AppProvider>
        <FirstVisit />
        <FocusOnNavigate />
        <Routes>
          <Route path="/" element={<Shell><EditionPage /></Shell>} />
          <Route path="/edition/:date" element={<Shell><EditionPage /></Shell>} />
          <Route path="/story/:id" element={<Shell><StoryPage /></Shell>} />
          <Route path="/done" element={<Shell><DonePage /></Shell>} />
          <Route path="/preferences" element={<Shell><PreferencesPage /></Shell>} />
          <Route path="/settings" element={<Shell><SettingsPage /></Shell>} />
          <Route path="/how-we-choose" element={<Shell><HowWeChoosePage /></Shell>} />
          <Route path="/onboarding" element={<Shell bare><OnboardingPage /></Shell>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <PrintEdition />
      </AppProvider>
    </HashRouter>
  );
}
