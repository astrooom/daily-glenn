import { forwardRef, type HTMLAttributes, type ReactNode, type Ref } from "react";
import styles from "./PaperStack.module.css";

// Figma: Surface / Paper stack 538:79 — back sheet −3.1°, middle −2.1°, front sheet with double keyline.
interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  frontClassName?: string;
  /** A transient copy of the previous front sheet, animated by the card shuffle (above or below the front). */
  ghost?: { key: string | number; content: ReactNode; above: boolean; ref: Ref<HTMLDivElement> } | null;
}

export const PaperStack = forwardRef<HTMLDivElement, Props>(function PaperStack({ children, className, frontClassName, ghost, ...rest }, frontRef) {
  return (
    <div className={`${styles.stack} ${className ?? ""}`}>
      <div className={`${styles.sheet} ${styles.back}`} aria-hidden="true" />
      <div className={`${styles.sheet} ${styles.middle}`} aria-hidden="true" />
      <div ref={frontRef} className={`${styles.sheet} ${styles.front} ${frontClassName ?? ""}`} {...rest}>
        <div className={styles.content}>{children}</div>
      </div>
      {ghost && (
        <div key={ghost.key} ref={ghost.ref} className={`${styles.sheet} ${styles.front} ${styles.ghost}`}
          style={{ zIndex: ghost.above ? 2 : 0 }} aria-hidden="true" inert>
          <div className={styles.content}>{ghost.content}</div>
        </div>
      )}
    </div>
  );
});
