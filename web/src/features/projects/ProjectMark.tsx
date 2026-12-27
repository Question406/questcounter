import { Folder, FlaskConical, Braces, FileText } from "lucide-react";

const marks = [Folder, FileText, FlaskConical, Braces];

export function ProjectMark({ id }: { id: number }) {
  const Icon = marks[id % marks.length] ?? Folder;
  return (
    <span className={"mark c" + (id % 6)}>
      <Icon />
    </span>
  );
}
