import { NavLink } from "react-router-dom";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./SidebarItem.module.css";

// Figma: Navigation / Sidebar item 538:53 (selected → Selected fill)
export function SidebarItem({ to, icon, label, end, onNavigate }: { to: string; icon: IconName; label: string; end?: boolean; onNavigate?: () => void }) {
  return (
    <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => `${styles.item} ${isActive ? styles.selected : ""}`}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </NavLink>
  );
}
