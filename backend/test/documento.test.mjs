// Testes de CPF/CNPJ (numérico e alfanumérico). Rodar: npm test (compila e usa o node:test do Node).
import { test } from "node:test";
import assert from "node:assert/strict";
import { documentoValido, normalizarDocumento, tipoDocumento, formatarDocumento } from "../dist/utils/documento.js";

test("normaliza: tira pontuação e põe em maiúsculas", () => {
  assert.equal(normalizarDocumento("12.abc.345/01de-35"), "12ABC34501DE35");
  assert.equal(normalizarDocumento("529.982.247-25"), "52998224725");
  assert.equal(normalizarDocumento(null), "");
});

test("CPF válido e inválido", () => {
  assert.equal(documentoValido("529.982.247-25"), true);
  assert.equal(documentoValido("52998224725"), true);
  assert.equal(documentoValido("529.982.247-24"), false);
  assert.equal(documentoValido("111.111.111-11"), false);
  assert.equal(tipoDocumento("529.982.247-25"), "cpf");
});

test("CNPJ numérico (clientes antigos continuam valendo)", () => {
  assert.equal(documentoValido("11.222.333/0001-81"), true);
  assert.equal(documentoValido("11222333000181"), true);
  assert.equal(documentoValido("11.222.333/0001-80"), false);
  assert.equal(documentoValido("00000000000000"), false);
  assert.equal(tipoDocumento("11222333000181"), "cnpj");
});

test("CNPJ alfanumérico, com pontuação e minúsculas", () => {
  assert.equal(documentoValido("12.ABC.345/01DE-35"), true);
  assert.equal(documentoValido("12.abc.345/01de-35"), true);
  assert.equal(documentoValido("12.ABC.345/01DE-36"), false);
  assert.equal(documentoValido("12ABC34501DEA5"), false); // dígitos verificadores precisam ser números
});

test("tamanhos errados são recusados", () => {
  assert.equal(documentoValido(""), false);
  assert.equal(documentoValido("1234567890"), false);
  assert.equal(tipoDocumento("123"), null);
});

test("formata com a máscara certa", () => {
  assert.equal(formatarDocumento("52998224725"), "529.982.247-25");
  assert.equal(formatarDocumento("12abc34501de35"), "12.ABC.345/01DE-35");
});
