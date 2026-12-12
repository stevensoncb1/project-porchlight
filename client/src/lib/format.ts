export function greetingForNow(now: Date = new Date()): string {
  const hr = now.getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export function clock(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function remainingLabel(endsAtIso: string, nowMs: number = Date.now()): string {
  const diffMin = Math.max(1, Math.round((new Date(endsAtIso).getTime() - nowMs) / 60_000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h === 0) return `${m}m left`;
  if (m === 0) return `${h}h left`;
  return `${h}h ${m}m left`;
}

export function dayGroupLabel(startsAtIso: string, nowMs: number = Date.now()): string {
  const d = new Date(startsAtIso);
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);

  if (target.getTime() === today.getTime()) return "Today";
  if (target.getTime() === tomorrow.getTime()) return "Tomorrow";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

export function shortDayLabel(date: Date, idx: number): string {
  if (idx === 0) return "Today";
  if (idx === 1) return "Tomorrow";
  return date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
}

export function formatKidNames(kids: Array<{ firstName: string }>): string {
  if (kids.length === 0) return "The kids";
  if (kids.length === 1) return kids[0].firstName;
  if (kids.length === 2) return `${kids[0].firstName} & ${kids[1].firstName}`;
  return `${kids.slice(0, -1).map((k) => k.firstName).join(", ")} & ${kids[kids.length - 1].firstName}`;
}

export function initialsFromName(name: string): string {
  const cleaned = name
    .replace(/^the\s+/i, "")
    .replace(/\s+family$/i, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function hoursSince(iso: string, nowMs: number = Date.now()): number {
  return Math.max(0, Math.round(((nowMs - new Date(iso).getTime()) / 3600_000) * 10) / 10);
}
