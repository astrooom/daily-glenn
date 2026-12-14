import type { TopicKey } from "../../lib/types";
import { useApp } from "../../state/AppContext";
import { MoreToggle } from "../MoreToggle/MoreToggle";
import styles from "./TopicPreferenceRow.module.css";

// Figma: topic rows 275:431…275:542 (mobile list) and the preference grid cells (538:289)
export function TopicPreferenceRow({ topic, name, more, onChange, layout }: {
  topic: TopicKey; name: string; more: boolean; onChange: (on: boolean) => void; layout: "grid" | "list";
}) {
  const { t } = useApp();
  return (
    <div className={`${styles.row} ${styles[layout]}`}>
      <div className={styles.text}>
        <h2 className={styles.name}>{name}</h2>
        <p className={styles.desc}>{t(`topic.${topic}.desc`)}</p>
      </div>
      <MoreToggle on={more} label={t("prefs.groupLabel", { topic: name })} text={t("prefs.more")}
        size={layout === "list" ? "sm" : "md"} onChange={onChange} />
    </div>
  );
}
