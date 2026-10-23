import { Request } from "express";

// Lê arrays enviados como "ids[]=1&ids[]=2", "ids=1,2" ou JSON "[1,2]"
export const numberArray = (value: unknown): number[] => {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) return value.map(Number).filter(n => !Number.isNaN(n));
  const str = String(value);
  if (str.startsWith("[")) {
    try {
      return (JSON.parse(str) as unknown[]).map(Number).filter(n => !Number.isNaN(n));
    } catch {
      return [];
    }
  }
  return str.split(",").map(Number).filter(n => !Number.isNaN(n));
};

export const queryString = (req: Request, key: string): string | undefined => {
  const value = req.query[key] ?? req.query[`${key}[]`];
  if (value === undefined) return undefined;
  return Array.isArray(value) ? String(value[0]) : String(value);
};

export const pagination = (req: Request, pageSize = 20): { limit: number; offset: number; page: number } => {
  const page = Math.max(1, Number(req.query.pageNumber ?? 1));
  return { limit: pageSize, offset: (page - 1) * pageSize, page };
};
