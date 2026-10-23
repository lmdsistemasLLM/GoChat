import { toast } from "react-toastify";
import { i18n } from "../translate/i18n";

// Traduz o código ERR_* devolvido pelo backend (backendErrors.*)
const toastError = err => {
  let code = err?.response?.data?.error ?? err?.response?.data?.message ?? err?.message;
  try {
    const parsed = JSON.parse(code);
    if (parsed?.code) code = parsed.code;
  } catch {
    /* não é JSON */
  }
  if (err?.response?.status === 429) code = "ERR_TOO_MANY_REQUESTS";
  if (code && i18n.exists(`backendErrors.${code}`)) {
    toast.error(i18n.t(`backendErrors.${code}`), { toastId: code });
    return;
  }
  toast.error(code || "Ocorreu um erro.", { toastId: String(code) });
};

export default toastError;
