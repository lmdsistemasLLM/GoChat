import Setting from "../models/Setting.js";

// Opções da empresa (§6.7). Valores padrão = valores observados no ConnexaChat.
export const DEFAULT_SETTINGS: Record<string, string> = {
  userRating: "enabled", // Avaliações
  scheduleType: "connection", // Agendamento de Expediente: disabled | company | queue | connection
  sendGreetingAccepted: "enabled",
  userRandom: "disabled",
  sendMsgTransfTicket: "disabled",
  chatBotType: "text",
  acceptCallWhatsapp: "enabled", // Informar que não aceita ligação
  sendSignMessage: "enabled", // Atendente escolhe enviar assinatura
  sendGreetingMessageOneQueues: "enabled",
  sendQueuePosition: "enabled",
  sendFarewellWaitingTicket: "disabled",
  acceptAudioMessageContact: "enabled",
  enableLGPD: "disabled",
  requiredTag: "disabled",
  closeTicketOnTransfer: "disabled",
  transferredTicketStatus: "open", // Status do ticket ao transferir com usuário
  DirectTicketsToWallets: "disabled",
  showNotificationPending: "enabled",
  leaveQueueEnabled: "disabled", // Cliente pode sair da fila antes de ser atendido
  leaveQueueKeyword: "#sair",
  callBusyEnabled: "disabled", // Com ligações liberadas: recusar nova ligação se já houver uma em andamento
  CheckMsgIsGroup: "enabled", // Ignorar Mensagens de Grupos
  copyContactPrefix: "",
  userCreation: "enabled",
  // Mensagens
  transferMessage: "Você foi transferido para o setor *${queue.name}*. Aguarde, em breve você será atendido.",
  greetingAcceptedMessage: "{{greeting}} {{name}}, meu nome é {{user}} e darei continuidade em seu atendimento.",
  AcceptCallWhatsappMessage: "*Mensagem automática:*\n\nAs chamadas de voz e vídeo estão desabilitadas para esse WhatsApp, favor enviar uma mensagem de texto. Obrigado.",
  leaveQueueMessage: "*Mensagem automática:*\n\nVocê saiu da fila de atendimento. Se precisar, é só mandar uma nova mensagem.",
  callBusyMessage: "*Mensagem automática:*\n\nNo momento estou em outra ligação. Assim que terminar, retorno o seu contato.",
  sendQueuePositionMessage: "*Mensagem automática:*\n\nVocê está na posição {{position}} da fila. Aguarde, em breve você será atendido.",
  // LGPD
  lgpdMessage: "",
  lgpdLink: "",
  lgpdDeleteMessage: "disabled",
  lgpdConsent: "disabled",
  lgpdHideNumber: "disabled"
};

export const ensureCompanySettings = async (companyId: number): Promise<void> => {
  const existing = await Setting.findAll({ where: { companyId }, attributes: ["key"] });
  const keys = new Set(existing.map(s => s.key));
  const missing = Object.entries(DEFAULT_SETTINGS)
    .filter(([key]) => !keys.has(key))
    .map(([key, value]) => ({ key, value, companyId }));
  if (missing.length) await Setting.bulkCreate(missing);
};

export const getSetting = async (companyId: number, key: string): Promise<string> => {
  const setting = await Setting.findOne({ where: { companyId, key } });
  return setting?.value ?? DEFAULT_SETTINGS[key] ?? "";
};

export const getSettings = async (companyId: number): Promise<Record<string, string>> => {
  const rows = await Setting.findAll({ where: { companyId } });
  const result: Record<string, string> = { ...DEFAULT_SETTINGS };
  rows.forEach(r => { result[r.key] = r.value; });
  return result;
};
