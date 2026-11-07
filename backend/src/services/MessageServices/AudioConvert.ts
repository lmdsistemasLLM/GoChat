import { execFile } from "child_process";
import path from "path";
import ffmpegPath from "ffmpeg-static";
import logger from "../../utils/logger.js";

// Converte um áudio qualquer (o navegador grava em MP3) para OGG/Opus mono, o formato das mensagens de voz
// do WhatsApp. Enviado com ptt: true, aparece no celular como áudio gravado (microfone, ondas), não como
// arquivo de áudio. Devolve o caminho do .ogg criado ao lado do original, ou null se a conversão falhar.
export const toVoiceNote = (inputPath: string): Promise<string | null> => {
  const bin = ffmpegPath as unknown as string | null;
  if (!bin) return Promise.resolve(null);
  const output = path.join(path.dirname(inputPath), `${path.parse(inputPath).name}.ogg`);
  const args = ["-y", "-i", inputPath, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", output];
  return new Promise(resolve => {
    execFile(bin, args, { timeout: 60_000, windowsHide: true }, err => {
      if (err) {
        logger.warn({ err: err.message, file: path.basename(inputPath) }, "Falha ao converter áudio para mensagem de voz; enviando como arquivo");
        resolve(null);
        return;
      }
      resolve(output);
    });
  });
};
