import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./MenuPanel.module.css";

// Figma: Website / Menu panel 275:752 in the drawer frame 178:1490 (backdrop + panel).
// Closes on backdrop tap, Esc, the close button or navigation; traps focus; returns focus to the trigger.
export function MenuPanel({ open, onClose, returnFocus, title, subtitle, closeLabel, children, footer }: {
  open: boolean; onClose: () => void; returnFocus: RefObject<HTMLElement | null>; title: string; subtitle: string;
  closeLabel: string; children: ReactNode; footer: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const el = panel.current!;
    const focusables = () => [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')];
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const trigger = returnFocus.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      trigger?.focus();
    };
  }, [open, onClose, returnFocus]);

  if (!open) return null;
  return (
    <div className={styles.root}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div ref={panel} id="menu-panel" className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="menu-title">
        <button type="button" className={styles.close} onClick={onClose} aria-label={closeLabel}>
          <Icon name="close" size={20} />
        </button>
        <p id="menu-title" className={styles.title}>{title}</p>
        <p className={styles.subtitle}>{subtitle}</p>
        <nav className={styles.nav}>{children}</nav>
        <div className={styles.footer}>{footer}</div>
      </div>
    </div>
  );
}
