export const MIN_SCHEDULE_LEAD_MINUTES = 15;
export const MAX_SCHEDULE_DAYS = 30;

export interface SchedulePreset {
  id: string;
  label: string;
  iso: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toLocalDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toLocalTimeInput(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function getDefaultScheduledIso(now = new Date()): string {
  // Default to ~1 hour ahead, rounded up to the next 15-minute interval
  const target = new Date(now.getTime() + 60 * 60 * 1000);
  target.setSeconds(0, 0);
  const mins = target.getMinutes();
  const remainder = mins % 15;
  if (remainder !== 0) {
    target.setMinutes(mins + (15 - remainder));
  }
  return target.toISOString();
}

export function getScheduleBounds(now = new Date()): { minDate: string; maxDate: string } {
  const min = new Date(now.getTime());
  const max = new Date(now.getTime() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000);
  return {
    minDate: toLocalDateInput(min),
    maxDate: toLocalDateInput(max),
  };
}

export function getSchedulePresets(now = new Date()): SchedulePreset[] {
  const presets: SchedulePreset[] = [
    {
      id: "in-1h",
      label: "In 1 hour",
      iso: getDefaultScheduledIso(now),
    },
  ];

  // Offer "Today 5:00 PM" only if it leaves comfortably > 30 mins notice
  const todayEvening = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0, 0);
  if (todayEvening.getTime() - now.getTime() >= 30 * 60 * 1000) {
    presets.push({
      id: "today-5pm",
      label: "Today 5:00 PM",
      iso: todayEvening.toISOString(),
    });
  }

  const tomorrow9am = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
  presets.push({
    id: "tomorrow-9am",
    label: "Tomorrow 9:00 AM",
    iso: tomorrow9am.toISOString(),
  });

  const tomorrow2pm = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 14, 0, 0, 0);
  presets.push({
    id: "tomorrow-2pm",
    label: "Tomorrow 2:00 PM",
    iso: tomorrow2pm.toISOString(),
  });

  return presets;
}

export function splitIsoToLocalInputs(iso?: string): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: "", time: "" };
  return {
    date: toLocalDateInput(parsed),
    time: toLocalTimeInput(parsed),
  };
}

export function combineLocalInputsToIso(dateStr: string, timeStr: string): string | null {
  if (!dateStr || !timeStr) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const localDate = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    Number.isNaN(localDate.getTime()) ||
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return null;
  }

  return localDate.toISOString();
}

export function validateScheduledAt(iso?: string, now = new Date()): string | null {
  if (!iso) {
    return "Please select both a pickup date and time for your scheduled delivery.";
  }
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) {
    return "Invalid scheduled pickup date or time.";
  }

  const diffMs = target.getTime() - now.getTime();
  // Allow 1-minute grace so selecting "+15 min" or waiting briefly stays valid cleanly
  const minMs = (MIN_SCHEDULE_LEAD_MINUTES - 1) * 60 * 1000;
  if (diffMs < minMs) {
    return `Please choose a pickup time at least ${MIN_SCHEDULE_LEAD_MINUTES} minutes from now.`;
  }

  const maxMs = MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000;
  if (diffMs > maxMs) {
    return `Scheduled pickup must be within the next ${MAX_SCHEDULE_DAYS} days.`;
  }

  return null;
}

export function formatScheduledWindow(iso?: string): string {
  if (!iso) return "Not scheduled";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  const timePart = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${datePart} · ${timePart}`;
}

export function appendScheduledNoteToInstructions(
  instructions: string,
  scheduledAt?: string
): string {
  if (!scheduledAt) return instructions;
  const label = `[Scheduled pickup: ${formatScheduledWindow(scheduledAt)}]`;
  const trimmed = instructions.trim();
  if (/\[Scheduled pickup:/i.test(trimmed)) return trimmed;
  return trimmed ? `${label} ${trimmed}` : label;
}

export function extractScheduledLabelFromInstructions(instructions?: string): string | null {
  if (!instructions) return null;
  const match = /\[Scheduled pickup:\s*([^\]]+)\]/i.exec(instructions);
  return match ? match[1].trim() : null;
}
