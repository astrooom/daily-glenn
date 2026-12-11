import { ControlButton } from "../ControlButton/ControlButton";
import { Icon } from "../Icon/Icon";
import styles from "./EditionComplete.module.css";

// Figma: Edition complete 275:978 in 178:1241. No "mark as read" anywhere (change note 473:577).
export function EditionComplete({ title, next, count, again, onAgain }: {
  title: string; next: string; count: string; again: string; onAgain: () => void;
}) {
  return (
    <section className={styles.card} aria-labelledby="done-title">
      <Icon name="check" size={36} />
      <h1 id="done-title" className={styles.title}>{title}</h1>
      <p>{next}</p>
      <p>{count}</p>
      <ControlButton variant="outline" onClick={onAgain}>{again}</ControlButton>
    </section>
  );
}
