import editorial from "../../assets/figma/icon-editorial.svg?raw";
import external from "../../assets/figma/icon-external.svg?raw";
import next from "../../assets/figma/icon-next.svg?raw";
import prev from "../../assets/figma/icon-prev.svg?raw";
import print from "../../assets/figma/icon-print.svg?raw";
import settings from "../../assets/figma/icon-settings.svg?raw";
import sliders from "../../assets/figma/icon-sliders.svg?raw";
import styles from "./Icon.module.css";

// Figma: Icon / Prev 538:56 … Icon / Editorial 538:74 (strokes use currentColor)
const ICONS = { prev, next, print, external, sliders, settings, editorial } as const;
export type IconName = keyof typeof ICONS | "menu" | "close" | "calendar" | "check" | "arrowRight";

const EXTRA: Record<string, string> = {
  menu: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  close: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  calendar: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="5" width="16" height="15" rx="1.5" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="8" y="13" width="3" height="3" fill="currentColor"/></svg>',
  check: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrowRight: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 12h13M13 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  const svg = (ICONS as Record<string, string>)[name] ?? EXTRA[name];
  return (
    <span
      className={`${styles.icon} ${className ?? ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
