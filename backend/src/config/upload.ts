import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const publicFolder = path.resolve(__dirname, "..", "..", "public");

// Arquivos ficam em public/company{id}/ — mesmo layout do Whaticket SaaS.
export const companyFolder = (companyId: number): string => {
  const folder = path.join(publicFolder, `company${companyId}`);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  return folder;
};

const safeName = (original: string): string => {
  const ext = path.extname(original);
  const base = path
    .basename(original, ext)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 60);
  return `${Date.now()}_${base}${ext}`;
};

export default {
  directory: publicFolder,
  storage: multer.diskStorage({
    destination(req, _file, cb) {
      const companyId = (req as any).user?.companyId ?? 0;
      cb(null, companyFolder(companyId));
    },
    filename(_req, file, cb) {
      cb(null, safeName(file.originalname));
    }
  }),
  limits: { fileSize: 64 * 1024 * 1024 }
};
