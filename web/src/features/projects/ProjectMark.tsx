import { Folder, FlaskConical, Braces, FileText } from "lucide-react";

export function ProjectMark({ id }: { id: number }) {
  const Icon = [Folder, FileText, FlaskConical, Braces][id % 4];
  return (
    <span className={"mark c" + (id % 6)}>
      <Icon />
    </span>
  );
}
