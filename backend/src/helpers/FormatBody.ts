import { format } from "date-fns";
import Ticket from "../models/Ticket.js";
import Contact from "../models/Contact.js";

export const greeting = (date = new Date()): string => {
  const h = date.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
};

// Variáveis do messageVariablesPicker: {{firstName}} {{name}} {{user}} {{greeting}}
// {{protocol}} {{date}} {{hour}} {{ticket_id}} {{queue}} {{connection}}
export const formatBody = (
  body: string | null | undefined,
  ticket?: Ticket | null,
  contactOverride?: Contact | null,
  extra: Record<string, string | number> = {}
): string => {
  if (!body) return "";
  const contact = contactOverride ?? ticket?.contact;
  const now = new Date();
  const name = contact?.name ?? "";
  const vars: Record<string, string> = {
    firstName: name.split(" ")[0] ?? "",
    name,
    user: ticket?.user?.name ?? "",
    greeting: greeting(now),
    ms: greeting(now),
    protocol: ticket ? `${format(now, "yyyyMMddHHmmss")}${ticket.id}` : format(now, "yyyyMMddHHmmss"),
    date: format(now, "dd/MM/yyyy"),
    hour: format(now, "HH:mm:ss"),
    ticket_id: ticket ? String(ticket.id) : "",
    queue: ticket?.queue?.name ?? "",
    connection: ticket?.whatsapp?.name ?? "",
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)]))
  };
  return body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, key: string) => (key in vars ? vars[key] : match));
};
