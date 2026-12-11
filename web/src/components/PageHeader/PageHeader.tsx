import { forwardRef } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./PageHeader.module.css";

// Figma: Website / Page header 453:925 with Menu trigger 275:352.
export const PageHeader = forwardRef<HTMLButtonElement, {
  wordmark: string; subtitle?: string; date?: string; menuLabel: string; expanded: boolean; onMenu: () => void;
}>(function PageHeader({ wordmark, subtitle, date, menuLabel, expanded, onMenu }, ref) {
  return (
    <header className={styles.header} style={{ viewTransitionName: "dg-header" }}>
      <button ref={ref} type="button" className={styles.trigger} aria-label={menuLabel} aria-expanded={expanded} aria-controls="menu-panel" onClick={onMenu}>
        <Icon name="menu" size={20} />
      </button>
      <div className={styles.brand}>
        <p className={styles.wordmark}>{wordmark}</p>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {date && <p className={styles.date}>{date}</p>}
    </header>
  );
});
