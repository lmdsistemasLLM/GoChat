// CPF / CNPJ (numérico e alfanumérico) — mesmas regras do backend (backend/src/utils/documento.ts)
// e do License Control. Gravado sem pontuação e em MAIÚSCULAS.

// Remove tudo que não for letra ou número e converte para maiúsculas
// (replace(/\D/g, "") apagaria as letras do CNPJ alfanumérico).
export const normalizarDocumento = valor => String(valor ?? "").replace(/[^0-9a-zA-Z]/g, "").toUpperCase();

// Máscara enquanto digita: até 11 números = 000.000.000-00; acima disso ou com letra = XX.XXX.XXX/XXXX-00.
// Limite de 18 caracteres com a pontuação.
export const mascaraDocumento = valor => {
  const doc = normalizarDocumento(valor).slice(0, 14);
  const ehCpf = doc.length <= 11 && /^\d*$/.test(doc);
  const partes = ehCpf ? [3, 3, 3, 2] : [2, 3, 3, 4, 2];
  const separadores = ehCpf ? [".", ".", "-"] : [".", ".", "/", "-"];
  let saida = "";
  let pos = 0;
  partes.forEach((tamanho, i) => {
    const pedaco = doc.slice(pos, pos + tamanho);
    if (!pedaco) return;
    if (i > 0) saida += separadores[i - 1];
    saida += pedaco;
    pos += tamanho;
  });
  return saida;
};

// Formata um documento já gravado (11 = CPF, 14 = CNPJ); outros tamanhos voltam como estão.
export const formatarDocumento = valor => {
  const doc = normalizarDocumento(valor);
  return doc.length === 11 || doc.length === 14 ? mascaraDocumento(doc) : String(valor ?? "");
};

// Rótulo conforme o que foi digitado: "CPF", "CNPJ" ou "CPF/CNPJ" (vazio/incompleto).
export const rotuloDocumento = valor => {
  const doc = normalizarDocumento(valor);
  if (doc.length === 11 && /^\d+$/.test(doc)) return "CPF";
  if (doc.length > 11 || /[A-Z]/.test(doc)) return "CNPJ";
  return "CPF/CNPJ";
};
