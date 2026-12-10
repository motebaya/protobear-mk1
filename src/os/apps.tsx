import type { ReactNode } from "react";
import type { AppId } from "./osStore";
import { MissionControl } from "@/components/sections/MissionControl";
import { ThreatIntelligence } from "@/components/sections/ThreatIntelligence";
import { CharacterProfile } from "@/components/sections/CharacterProfile";
import { Arcade } from "@/components/arcade/Arcade";
import { SentinelArchive } from "@/components/sections/SentinelArchive";
import { FieldManual } from "@/components/sections/FieldManual";
import { FinalSection } from "@/components/sections/FinalSection";
import { Footer } from "@/components/sections/Footer";
import { Terminal } from "@/components/ui/Terminal";
import { SettingsApp } from "@/components/ui/SettingsApp";

/**
 * PROTOBEAR OS app registry — the existing page sections become desktop
 * apps. The scroll page and the desktop share the exact same components;
 * only the shell around them differs.
 */

export interface AppDef {
  id: AppId;
  title: string;
  glyph: string;
  hint: string;
  render: () => ReactNode;
}

export const APPS: AppDef[] = [
  {
    id: "mission",
    title: "COMMAND DECK",
    glyph: "◈",
    hint: "operative status & missions",
    render: () => <MissionControl />,
  },
  {
    id: "intel",
    title: "THREAT INTEL",
    glyph: "⚠",
    hint: "live threat tracking",
    render: () => <ThreatIntelligence />,
  },
  {
    id: "profile",
    title: "MK1 PROFILE",
    glyph: "🐻",
    hint: "the guardian's dossier",
    render: () => <CharacterProfile />,
  },
  {
    id: "arcade",
    title: "TRAINING SIMS",
    glyph: "▶",
    hint: "nine offline sims",
    render: () => <Arcade />,
  },
  {
    id: "archive",
    title: "SENTINEL ARCHIVE",
    glyph: "▣",
    hint: "variants & bestiary",
    render: () => <SentinelArchive />,
  },
  {
    id: "manual",
    title: "FIELD MANUAL",
    glyph: "▤",
    hint: "twelve dossiers on the Grid",
    render: () => <FieldManual />,
  },
  {
    id: "terminal",
    title: "TERMINAL",
    glyph: ">_",
    hint: "grid commands",
    render: () => (
      <div className="flex h-full flex-col p-4 [&>div]:flex-1">
        <Terminal />
      </div>
    ),
  },
  {
    id: "uplink",
    title: "UPLINK",
    glyph: "✦",
    hint: "join the grid",
    render: () => (
      <>
        <FinalSection />
        <Footer />
      </>
    ),
  },
  {
    id: "settings",
    title: "SETTINGS",
    glyph: "⚙",
    hint: "audio buses & preferences",
    render: () => <SettingsApp />,
  },
];

export const appById = (id: AppId): AppDef => APPS.find((a) => a.id === id)!;
