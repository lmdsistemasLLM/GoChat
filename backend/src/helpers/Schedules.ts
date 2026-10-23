// Horário de expediente. Cada item: { weekday, weekdayEn, startTimeA, endTimeA, startTimeB, endTimeB }
export interface ScheduleItem {
  weekday: string;
  weekdayEn: string;
  startTimeA?: string;
  endTimeA?: string;
  startTimeB?: string;
  endTimeB?: string;
}

const WEEKDAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export const DEFAULT_SCHEDULES: ScheduleItem[] = [
  { weekday: "Segunda-feira", weekdayEn: "monday", startTimeA: "08:00", endTimeA: "12:00", startTimeB: "13:00", endTimeB: "18:00" },
  { weekday: "Terça-feira", weekdayEn: "tuesday", startTimeA: "08:00", endTimeA: "12:00", startTimeB: "13:00", endTimeB: "18:00" },
  { weekday: "Quarta-feira", weekdayEn: "wednesday", startTimeA: "08:00", endTimeA: "12:00", startTimeB: "13:00", endTimeB: "18:00" },
  { weekday: "Quinta-feira", weekdayEn: "thursday", startTimeA: "08:00", endTimeA: "12:00", startTimeB: "13:00", endTimeB: "18:00" },
  { weekday: "Sexta-feira", weekdayEn: "friday", startTimeA: "08:00", endTimeA: "12:00", startTimeB: "13:00", endTimeB: "18:00" },
  { weekday: "Sábado", weekdayEn: "saturday", startTimeA: "", endTimeA: "", startTimeB: "", endTimeB: "" },
  { weekday: "Domingo", weekdayEn: "sunday", startTimeA: "", endTimeA: "", startTimeB: "", endTimeB: "" }
];

const toMinutes = (hhmm?: string): number | null => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const inRange = (now: number, start?: string, end?: string): boolean => {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return false;
  return now >= s && now <= e;
};

// Sem horários configurados = sempre dentro do expediente
export const isWithinSchedule = (schedules: ScheduleItem[] | null | undefined, date = new Date()): boolean => {
  if (!schedules || schedules.length === 0) return true;
  const today = schedules.find(s => s.weekdayEn === WEEKDAYS_EN[date.getDay()]);
  if (!today) return true;
  const now = date.getHours() * 60 + date.getMinutes();
  return inRange(now, today.startTimeA, today.endTimeA) || inRange(now, today.startTimeB, today.endTimeB);
};

export const isInCollectiveVacation = (start?: string | null, end?: string | null, date = new Date()): boolean => {
  if (!start || !end) return false;
  const today = date.toISOString().slice(0, 10);
  return today >= start && today <= end;
};
