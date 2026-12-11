import { useNavigate } from "react-router-dom";
import { EditionComplete } from "../components/EditionComplete/EditionComplete";
import { useReadState } from "../hooks/useReadState";
import styles from "./pages.module.css";
import { editionPath, useEditionRoute } from "./useEditionRoute";

export function DonePage() {
  const { t, stories, activeDate, defaultDate } = useEditionRoute();
  const { read } = useReadState(activeDate);
  const navigate = useNavigate();
  const count = stories.filter((s) => read.has(s.id)).length;
  return (
    <div className={styles.donePage}>
      <EditionComplete
        title={t("done.title")}
        next={t("done.next")}
        count={t("done.count", { count })}
        again={t("done.again")}
        onAgain={() => navigate(`${editionPath(activeDate, defaultDate)}?card=0`)}
      />
    </div>
  );
}
