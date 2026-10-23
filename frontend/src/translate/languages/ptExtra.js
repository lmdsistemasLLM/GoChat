// Textos observados nas telas (§11 do mapeamento) e erros extras do backend
// que não aparecem no dicionário i18n extraído do bundle.
const ptExtra = {
  backendErrors: {
    ERR_REQUIRED_TAG: "Você deve atribuir uma tag antes de fechar o ticket.",
    ERR_DUPLICATED_EMAIL: "Já existe um usuário com este email.",
    ERR_TICKET_CLOSED: "Reabra ou aceite esse ticket para enviar uma mensagem.",
    ERR_CONNECTION_LIMIT: "Limite de conexões do plano atingido.",
    ERR_USER_LIMIT: "Limite de usuários do plano atingido.",
    ERR_QUEUE_LIMIT: "Limite de filas do plano atingido.",
    ERR_SEND_QUEUE_REQUIRED: "Foi informado tempo para redirecionar fila, porém não foi selecionada fila para redirecionar. Os dois campos precisam estar preenchidos",
    ERR_WAPP_HAS_OPEN_TICKETS: "Esta conexão possui atendimentos abertos. Transfira ou finalize-os antes de excluir.",
    ERR_TOO_MANY_REQUESTS: "Muitas requisições. Tente novamente em instantes.",
    ERR_USER_HAS_NO_QUEUES: "Usuário não possui filas associadas",
    ERR_INVALID_DOCUMENT: "CNPJ/CPF inválido.",
    ERR_CHECK_NUMBER: "Informe um número de WhatsApp válido.",
    ERR_INTERNAL_SERVER_ERROR: "Erro interno no servidor. Tente novamente.",
    ERR_NO_TAG_FOUND: "Tag não encontrada.",
    ERR_COMPANY_INVALID: "Preencha nome, email e uma senha com pelo menos 6 caracteres.",
    ERR_NO_FILE: "Selecione um arquivo.",
    ERR_INVALID_BODY: "Digite uma mensagem."
  },
  pages: {
    dashboard: {
      subtitle: "Visão geral do desempenho e atividades do sistema",
      exportReport: "Exportar Relatório",
      detailedAnalysis: "Ver análise detalhada",
      activeTickets: "Atendimentos Ativos",
      waiting: "Aguardando",
      finalized: "Finalizados",
      newContacts: "Novos Contatos",
      vsLastWeek: "vs. semana anterior",
      volumeTitle: "Volume de Conversas – últimos 7 dias",
      queueTitle: "Tickets por Fila",
      attendantsTitle: "Atendentes",
      npsTitle: "NPS"
    },
    connections: {
      subtitle: "Gerencie suas conexões WhatsApp, Facebook, Instagram e Telegram",
      sent: "Enviadas",
      received: "Recebidas",
      healthScore: "Health Score",
      latency: "Latência",
      lastSync: "Última Sinc.",
      transferTickets: "Transferir Tickets",
      from: "Da conexão",
      to: "Para a conexão",
      pairingCode: "Código de pareamento",
      pairingHelp: "No WhatsApp do celular: Dispositivos conectados › Conectar dispositivo › Conectar com número de telefone, e digite o código abaixo.",
      usePairing: "Conectar com número",
      useQr: "Conectar com QR Code",
      phoneForPairing: "Número do WhatsApp (DDI + DDD + número)",
      requestCode: "Gerar código",
      oficialWebhook: "URL do Webhook (configure no Meta for Developers)",
      verifyToken: "Token de verificação"
    },
    common: {
      search: "Pesquisar...",
      itemsPerPage: "Itens por página",
      noRecords: "Nenhum registro",
      loading: "Carregando...",
      save: "Salvar",
      cancel: "Cancelar",
      edit: "Editar",
      delete: "Excluir",
      add: "Adicionar",
      close: "Fechar",
      yes: "Sim",
      no: "Não",
      enabled: "Habilitado",
      disabled: "Desabilitado",
      actions: "Ações"
    }
  }
};

export default ptExtra;
