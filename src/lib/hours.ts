export function hoursFromTimes(arrival: string, departure: string): string {
  const start = parseTime(arrival);
  const end = parseTime(departure);
  if (start == null || end == null || end <= start) return "";
  const hours = (end - start) / 60;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(2).replace(/0$/, "");
}

function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function studentCountForDate(
  attendance: { date: string; present: string[] }[],
  date: string,
): number {
  const present = new Set<string>();
  for (const record of attendance) {
    if (record.date === date) {
      for (const studentNo of record.present) present.add(studentNo);
    }
  }
  return present.size;
}

export function parseStudentLines(raw: string) {
  const students = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = (trimmed.includes("\t") ? trimmed.split("\t") : trimmed.split(",")).map(
      (part) => part.trim(),
    );
    if (parts.length >= 4) {
      students.push({
        studentNo: parts[0],
        cls: parts[1],
        classNo: parts[2],
        name: parts.slice(3).join(" "),
      });
    }
  }
  return students;
}
