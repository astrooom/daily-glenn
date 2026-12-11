import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import styles from "./PaperStack.module.css";

// Figma: Surface / Paper stack 538:79 — back sheet −3.1°, middle −2.1°, front sheet with double keyline.
interface Props extends HTMLAttributes<HTMLDivElement> { children: ReactNode; frontClassName?: string }

export const PaperStack = forwardRef<HTMLDivElement, Props>(function PaperStack({ children, className, frontClassName, ...rest }, frontRef) {
  return (
    <div className={`${styles.stack} ${className ?? ""}`}>
      <div className={`${styles.sheet} ${styles.back}`} aria-hidden="true" />
      <div className={`${styles.sheet} ${styles.middle}`} aria-hidden="true" />
      <div ref={frontRef} className={`${styles.sheet} ${styles.front} ${frontClassName ?? ""}`} {...rest}>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
});
