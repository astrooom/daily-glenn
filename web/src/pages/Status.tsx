import { EDITION_TIME } from "../lib/dates";
import { useApp } from "../state/AppContext";
import styles from "./pages.module.css";

/** Loading / error / empty states: never an empty screen (SPEC 3.3). */
export function Status() {
  const { t, status } = useApp();
  const msg = status === "error" ? t("edition.error") : status === "empty" ? t("edition.none", { time: EDITION_TIME }) : t("edition.loading");
  return <p className={styles.status} role="status">{msg}</p>;
}
