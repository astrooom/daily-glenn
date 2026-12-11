import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./ControlButton.module.css";

// Figma: Control / Button 538:52 (State=Default|Selected|Hover|Disabled); mobile Website / Button 275:353
export interface ControlButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  state?: "default" | "selected";
  variant?: "control" | "chip" | "primary" | "outline";
  children: ReactNode;
}

export function ControlButton({ state = "default", variant = "control", className, children, ...rest }: ControlButtonProps) {
  return (
    <button
      type="button"
      className={`${styles.button} ${styles[variant]} ${state === "selected" ? styles.selected : ""} ${className ?? ""}`}
      {...rest}
    >
      {children}
    </button>
  );
}
