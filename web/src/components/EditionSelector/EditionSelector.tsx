import { useNavigate } from "react-router-dom";
import { chipLabel, longDate, stockholmDate } from "../../lib/dates";
import { isPublished, selectorDays } from "../../lib/editions";
import { useApp } from "../../state/AppContext";
import { ControlButton } from "../ControlButton/ControlButton";
import styles from "./EditionSelector.module.css";

// Edition chips: two previous days + Today (SPEC 1, 7.1). Rail 538:123 / drawer 178:1490.
export function EditionSelector({ onNavigate }: { onNavigate?: () => void }) {
  const { t, lang, index, activeDate } = useApp();
  const navigate = useNavigate();
  const today = stockholmDate();
  return (
    <div className={styles.selector} role="group" aria-labelledby="edition-label">
      <p id="edition-label" className={styles.label}>{t("edition.label")}</p>
      <div className={styles.chips}>
        {selectorDays().map((d) => {
          const item = index.find((i) => i.date === d);
          const available = !!item && isPublished(item);
          const label = d === today ? t("edition.today") : chipLabel(d, lang);
          return (
            <ControlButton
              key={d}
              variant="chip"
              state={d === activeDate ? "selected" : "default"}
              aria-pressed={d === activeDate}
              aria-label={`${label}, ${available ? longDate(d, lang) : t("edition.notAvailable", { date: longDate(d, lang) })}`}
              disabled={!available}
              onClick={() => { navigate(d === today ? "/" : `/edition/${d}`); onNavigate?.(); }}
            >
              {label}
            </ControlButton>
          );
        })}
      </div>
    </div>
  );
}
