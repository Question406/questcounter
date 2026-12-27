export function match(text: string, q: string) {
  return text
    .toLowerCase()
    .replaceAll("_", " ")
    .includes(q.toLowerCase().trim().replaceAll("_", " "));
}
