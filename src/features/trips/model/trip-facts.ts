/**
 * Create trip stores the destination and travel styles as the first lines of the description
 * ("Điểm đến: …", "Phong cách: …"); the rest is the message for the group.
 */
export function tripFacts(description?: string | null) {
  let destination: string | undefined;
  let style: string | undefined;
  const rest: string[] = [];
  for (const line of (description ?? "").split(/\r?\n/)) {
    const place = !destination && line.match(/^\s*Điểm đến:\s*(.+?)\s*$/);
    const kind = !style && line.match(/^\s*Phong cách:\s*(.+?)\s*$/);
    if (place) destination = place[1];
    else if (kind) style = kind[1];
    else rest.push(line);
  }
  return { destination, style, note: rest.join("\n").trim() || undefined };
}
