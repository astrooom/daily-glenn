import type { TopicKey } from "../../lib/types";
import { useApp } from "../../state/AppContext";
import type { Pref } from "../../state/settings";
import { SegmentedControl } from "../SegmentedControl/SegmentedControl";
import styles from "./TopicPreferenceRow.module.css";

// Figma: topic rows 275:431…275:542 (mobile list) and the preference grid cells (538:289)
export function TopicPreferenceRow({ topic, name, value, onChange, layout }: {
  topic: TopicKey; name: string; value?: Pref; onChange: (p: Pref) => void; layout: "grid" | "list";
}) {
  const { t } = useApp();
  return (
    <div className={`${styles.row} ${styles[layout]}`}>
      <div className={styles.text}>
        <h2 className={styles.name}>{name}</h2>
        <p className={styles.desc}>{t(`topic.${topic}.desc`)}</p>
      </div>
      <SegmentedControl
        name={`pref-${topic}`}
        label={t("prefs.groupLabel", { topic: name })}
        value={value}
        size={layout === "list" ? "sm" : "md"}
        options={[{ value: "less", label: t("prefs.less") }, { value: "more", label: t("prefs.more") }]}
        onChange={onChange}
      />
    </div>
  );
}
