import { Navigate } from "react-router-dom";
import { editionPath, useEditionRoute } from "./useEditionRoute";

// "You're all caught up" is now the last card of the reader's stack (D-016). Old /done links land there.
export function DonePage() {
  const { stories, activeDate, defaultDate } = useEditionRoute();
  return <Navigate replace to={`${editionPath(activeDate, defaultDate)}?card=${stories.length}`} />;
}
