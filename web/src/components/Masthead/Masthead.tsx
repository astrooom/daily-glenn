import tram from "../../assets/figma/masthead-tram-and-gulls.png";
import { useApp } from "../../state/AppContext";
import styles from "./Masthead.module.css";

// Figma: masthead in the rail + Masthead / Tram and gulls 538:77
export function Masthead() {
  const { t } = useApp();
  return (
    <div className={styles.masthead}>
      <p className={styles.title}>
        <span>THE DAILY</span>
        <span className={styles.row}>GLENN <img src={tram} alt="" width={61} height={66} className={styles.tram} /></span>
      </p>
      <p className={styles.tagline}>{t("app.tagline")}</p>
    </div>
  );
}
