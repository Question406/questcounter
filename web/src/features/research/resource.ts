import {
  Code2,
  FileText,
  BookOpen,
  Folder,
  HardDrive,
  Link2,
} from "lucide-react";

import { t } from "@/locales/strings";

export const kinds = {
  github: Code2,
  overleaf: FileText,
  drive: HardDrive,
  paper: BookOpen,
  directory: Folder,
  link: Link2,
};
export type Kind = keyof typeof kinds;
export type Resource = {
  id: number;
  name: string;
  url: string;
  kind: Kind;
  pinned: number;
  version: number;
};
export const label = (k: Kind) =>
  ({
    github: "GitHub",
    overleaf: "Overleaf",
    drive: "Google Drive",
    paper: t("resPaper"),
    directory: t("resDir"),
    link: t("resLink"),
  })[k];
