import { useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useApp } from "../state/AppContext";

/** Select the edition named in the route (/edition/:date or ?date=), else the default one. */
export function useEditionRoute() {
  const { date } = useParams();
  const [search] = useSearchParams();
  const wanted = date ?? search.get("date") ?? undefined;
  const app = useApp();
  const { selectDate } = app;
  useEffect(() => selectDate(wanted), [wanted, selectDate]);
  return app;
}

export const editionPath = (date: string | undefined, today: string | undefined) =>
  !date || date === today ? "/" : `/edition/${date}`;
