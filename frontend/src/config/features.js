// Recursos escondidos só na interface (rotas e backend continuam existindo).
// Troque para true para voltar a mostrar.
export const SHOW_BILLING = false; // Financeiro, planos, vencimento/recorrência das empresas e bloqueio por vencimento
export const SHOW_API_MENU = false; // Menu "API" (documentação de /api/messages/send)
export const SHOW_WHATSAPP_OFICIAL = false; // Opção "WhatsApp API Oficial" em Nova Conexão
export const SHOW_LANGUAGE = false; // Seletor de idioma (topo e tela de login)
export const SHOW_CONNECTION_INTEGRATIONS = false; // Aba "Integrações" no cadastro da conexão (token da API externa)

// Vencimento usado ao criar empresas enquanto a cobrança está escondida
export const NO_BILLING_DUE_DATE = "2099-12-31";
