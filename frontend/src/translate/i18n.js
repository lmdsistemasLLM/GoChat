import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import ptBase from "./languages/pt.json";
import ptExtra from "./languages/ptExtra.js";

// Mescla profunda: pt.json (extraído do bundle original) + textos extras
const merge = (target, source) => {
  Object.entries(source).forEach(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      target[key] = merge(target[key] && typeof target[key] === "object" ? target[key] : {}, value);
    } else {
      target[key] = value;
    }
  });
  return target;
};

const pt = { translations: merge(structuredClone(ptBase.translations), ptExtra) };

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    debug: false,
    defaultNS: "translations",
    fallbackLng: "pt-BR",
    supportedLngs: ["pt-BR", "pt", "en", "es", "ar"],
    resources: { "pt-BR": pt, pt, en: pt, es: pt, ar: pt },
    interpolation: { escapeValue: false },
    detection: { order: ["localStorage", "navigator"], lookupLocalStorage: "language" }
  });

export { i18n };
export const i18nT = (key, options) => i18n.t(key, options);
