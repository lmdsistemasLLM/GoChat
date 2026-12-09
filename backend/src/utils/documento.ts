// CPF / CNPJ (numérico e alfanumérico) — mesmas regras do License Control da LMD Sistemas.
// CPF: 11 dígitos. CNPJ: 14 caracteres, os 12 primeiros podem ter letras A-Z (CNPJ alfanumérico
// da Receita, desde jul/2026) e os 2 últimos são dígitos. Sempre guardado sem pontuação e em MAIÚSCULAS.

export type TipoDocumento = "cpf" | "cnpj";

// Remove tudo que não for letra ou número e converte para maiúsculas.
// Use no lugar de replace(/\D/g, ""), que apagaria as letras do CNPJ alfanumérico.
export const normalizarDocumento = (valor: unknown): string =>
  String(valor ?? "").replace(/[^0-9a-zA-Z]/g, "").toUpperCase();

// Pelo tamanho do valor normalizado: 11 = CPF, 14 = CNPJ. Outro tamanho = null.
export const tipoDocumento = (valor: unknown): TipoDocumento | null => {
  const doc = normalizarDocumento(valor);
  if (doc.length === 11) return "cpf";
  if (doc.length === 14) return "cnpj";
  return null;
};

const cpfValido = (doc: string): boolean => {
  if (!/^\d{11}$/.test(doc) || /^(\d)\1+$/.test(doc)) return false;
  const digito = (base: string): number => {
    const peso = base.length + 1;
    const soma = base.split("").reduce((acc, d, i) => acc + Number(d) * (peso - i), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(doc.slice(0, 9));
  const d2 = digito(doc.slice(0, 10));
  return doc.endsWith(`${d1}${d2}`);
};

// Cálculo oficial (vale para o numérico e o alfanumérico): cada caractere vale código ASCII - 48;
// pesos de 2 a 9 da direita para a esquerda, recomeçando em 2.
const cnpjValido = (doc: string): boolean => {
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(doc) || /^(.)\1+$/.test(doc)) return false;
  const digito = (base: string): number => {
    let soma = 0;
    for (let i = base.length - 1, peso = 2; i >= 0; i--, peso = peso === 9 ? 2 : peso + 1) {
      soma += (base.charCodeAt(i) - 48) * peso;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(doc.slice(0, 12));
  const d2 = digito(doc.slice(0, 13));
  return doc.endsWith(`${d1}${d2}`);
};

// Aceita com ou sem pontuação, maiúsculas ou minúsculas.
// Valide só o que o usuário digita ou altera: registros antigos no banco não são recusados.
export const documentoValido = (valor: unknown): boolean => {
  const doc = normalizarDocumento(valor);
  if (doc.length === 11) return cpfValido(doc);
  if (doc.length === 14) return cnpjValido(doc);
  return false;
};

// 000.000.000-00 (CPF) ou XX.XXX.XXX/XXXX-00 (CNPJ). Outros tamanhos voltam só normalizados.
export const formatarDocumento = (valor: unknown): string => {
  const doc = normalizarDocumento(valor);
  if (doc.length === 11) return doc.replace(/^(.{3})(.{3})(.{3})(.{2})$/, "$1.$2.$3-$4");
  if (doc.length === 14) return doc.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
  return doc;
};
