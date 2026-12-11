import { useRef, useState, type ReactNode } from "react";
import { EditionSelector } from "../components/EditionSelector/EditionSelector";
import { Icon } from "../components/Icon/Icon";
import { LanguageToggle } from "../components/LanguageToggle/LanguageToggle";
import { Masthead } from "../components/Masthead/Masthead";
import { MenuPanel } from "../components/MenuPanel/MenuPanel";
import { PageHeader } from "../components/PageHeader/PageHeader";
import { SidebarItem } from "../components/SidebarItem/SidebarItem";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { longDate } from "../lib/dates";
import { useApp } from "../state/AppContext";
import styles from "./Shell.module.css";

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useApp();
  return (
    <>
      <SidebarItem to="/" end icon="calendar" label={t("nav.today")} onNavigate={onNavigate} />
      <SidebarItem to="/how-we-choose" icon="editorial" label={t("nav.how")} onNavigate={onNavigate} />
      <SidebarItem to="/preferences" icon="sliders" label={t("nav.preferences")} onNavigate={onNavigate} />
      <SidebarItem to="/settings" icon="settings" label={t("nav.settings")} onNavigate={onNavigate} />
    </>
  );
}

/** ≥1024px: persistent rail + publication stage (538:123). <1024px: header + drawer (178:1490). */
export function Shell({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  const desktop = useIsDesktop();
  const { t, lang, activeDate } = useApp();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const skip = <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("app.skip")}</a>;

  if (bare) return <>{skip}<main id="main" tabIndex={-1} className={styles.bare}>{children}</main></>;

  if (desktop) {
    return (
      <div className={styles.desktop}>
        {skip}
        <aside className={styles.rail} style={{ viewTransitionName: "dg-rail" }}>
          <Masthead />
          <nav aria-label={t("nav.label")} className={styles.nav}><NavItems /></nav>
          <EditionSelector />
        </aside>
        <div className={styles.stage}>
          <div className={styles.utility} style={{ viewTransitionName: "dg-utility" }}>
            <button type="button" className={styles.print} onClick={() => window.print()}>
              <Icon name="print" size={22} /> {t("util.print")}
            </button>
            <span className={styles.divider} aria-hidden="true" />
            <LanguageToggle />
          </div>
          <main id="main" tabIndex={-1} className={styles.main}>{children}</main>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.mobile}>
      {skip}
      <PageHeader
        ref={trigger}
        wordmark={t("app.wordmark")}
        subtitle={t("drawer.subtitle")}
        date={activeDate ? longDate(activeDate, lang) : undefined}
        menuLabel={t("nav.open")}
        expanded={open}
        onMenu={() => setOpen(true)}
      />
      <MenuPanel
        open={open}
        onClose={() => setOpen(false)}
        returnFocus={trigger}
        title={t("app.wordmark")}
        subtitle={t("drawer.subtitle")}
        closeLabel={t("nav.close")}
        footer={<><div className={styles.drawerLang}><LanguageToggle /></div><EditionSelector onNavigate={() => setOpen(false)} /></>}
      >
        <NavItems onNavigate={() => setOpen(false)} />
      </MenuPanel>
      <main id="main" tabIndex={-1} className={styles.mobileMain}>{children}</main>
    </div>
  );
}
