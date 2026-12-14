import { ChartNoAxesColumn, Fingerprint, ScanLine, Settings, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button, Text } from "../ui.tsx";
import type { screenForPhase } from "../view.ts";

type Screen = ReturnType<typeof screenForPhase> | "dashboard";
type NavigationTarget = Exclude<Screen, "pending">;
type NavigationProps = {
  screen: Screen;
  linking: boolean;
  dashboardDisabled: boolean;
  onNavigate: (target: NavigationTarget) => void;
  update: { label: string; busy: boolean; readyToInstall: boolean; error?: string | null } | null;
  onUpdate: () => void;
};

const items: readonly [target: NavigationTarget, id: string, name: string, icon: LucideIcon, shortcut: string][] = [
  ["ready", "attendance", "Attendance", ScanLine, "1"],
  ["dashboard", "dashboard", "Dashboard", ChartNoAxesColumn, "2"],
  ["prints", "prints-nav", "Fingerprints", Fingerprint, "3"],
  ["config", "settings", "Settings", Settings, "4"],
];

export function Navigation({ screen, linking, dashboardDisabled, onNavigate, update, onUpdate }: NavigationProps) {
  return <header className="sidebar">
    <div className="brand"><img src="./icon.svg" alt="" /><Text>Masjid Attendance</Text></div>
    <nav className="navigation">
      {items.map(([target, id, name, Icon, key]) => <Button key={id} id={id} variant="ghost" className="nav-link"
        disabled={(target === "config" && linking) || (target === "dashboard" && dashboardDisabled)}
        aria-current={screen === target || (screen === "pending" && target === "ready") ? "page" : undefined}
        shortcut={target === "ready" && dashboardDisabled ? undefined : key} shortcutAlias={target === "config" ? "," : undefined}
        onClick={() => onNavigate(target)}>
        <Icon aria-hidden="true" />
        <Text>{name}</Text>
      </Button>)}
    </nav>
    {update && <Button id="update" variant={update.readyToInstall ? "primary" : "ghost"}
      className={update.readyToInstall ? "update-button" : "nav-link update-button"}
      disabled={update.busy} title={update.error ?? undefined} onClick={onUpdate}>
      {!update.readyToInstall && <RefreshCw aria-hidden="true" />}
      <span>{update.label}</span>
    </Button>}
  </header>;
}
