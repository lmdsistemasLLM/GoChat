import { format, isToday, isYesterday, parseISO } from "date-fns";

export const toDate = d => (typeof d === "string" ? parseISO(d) : new Date(d));

// "HH:mm" hoje, "Ontem", ou "dd/MM/yyyy"
export const shortDate = d => {
  if (!d) return "";
  const date = toDate(d);
  if (isToday(date)) return format(date, "HH:mm");
  if (isYesterday(date)) return "Ontem";
  return format(date, "dd/MM/yyyy");
};

export const dateTime = d => (d ? format(toDate(d), "dd/MM/yyyy HH:mm") : "");

export const dayLabel = d => {
  const date = toDate(d);
  if (isToday(date)) return "Hoje";
  if (isYesterday(date)) return "Ontem";
  return format(date, "dd/MM/yyyy");
};

// Formata número BR: 5511999999999 -> +55 (11) 99999-9999
export const formatPhone = number => {
  const n = String(number ?? "").replace(/\D/g, "");
  if (n.length === 13 && n.startsWith("55")) return `+55 (${n.slice(2, 4)}) ${n.slice(4, 9)}-${n.slice(9)}`;
  if (n.length === 12 && n.startsWith("55")) return `+55 (${n.slice(2, 4)}) ${n.slice(4, 8)}-${n.slice(8)}`;
  return n ? `+${n}` : "";
};

export const minutesToText = minutes => {
  const m = Math.round(Number(minutes) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}min`;
};

export const money = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
