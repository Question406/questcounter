import type { CSSProperties } from "react";
import {
  Database,
  Dna,
  Clapperboard,
  Blocks,
  AudioLines,
  Gamepad2,
  ShieldCheck,
  CodeXml,
  BrainCircuit,
  Bot,
  Cpu,
  Network,
  FlaskConical,
  ChartColumn,
  FileText,
  BookOpen,
  GraduationCap,
  PenTool,
  Palette,
  Rocket,
  Globe,
  Folder,
  Briefcase,
  Star,
  type LucideIcon,
} from "lucide-react";
import { resolveMark, type IconKey, type ProjectLabel } from "./appearance";
import "./projectMark.css";

export const icons: Record<IconKey, LucideIcon> = {
  database: Database,
  dna: Dna,
  clapperboard: Clapperboard,
  blocks: Blocks,
  "audio-lines": AudioLines,
  "gamepad-2": Gamepad2,
  "shield-check": ShieldCheck,
  "code-xml": CodeXml,
  "brain-circuit": BrainCircuit,
  bot: Bot,
  cpu: Cpu,
  network: Network,
  "flask-conical": FlaskConical,
  "chart-column": ChartColumn,
  "file-text": FileText,
  "book-open": BookOpen,
  "graduation-cap": GraduationCap,
  "pen-tool": PenTool,
  palette: Palette,
  rocket: Rocket,
  globe: Globe,
  folder: Folder,
  briefcase: Briefcase,
  star: Star,
};

export function ProjectName({ project }: { project?: ProjectLabel }) {
  if (!project) return null;
  return (
    <>
      <ProjectMark project={project} compact />
      {project.name}
    </>
  );
}

export function ProjectMark({
  project,
  compact = false,
}: {
  project?: ProjectLabel;
  compact?: boolean;
}) {
  if (!project) return null;
  const { icon, color } = resolveMark(project);
  const Icon = icons[icon];
  return (
    <span
      className={compact ? "mark compactMark" : "mark"}
      aria-hidden="true"
      data-icon={icon}
      style={{ "--project-color": color } as CSSProperties}
    >
      <Icon />
    </span>
  );
}
