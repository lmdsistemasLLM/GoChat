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
    ERR_INVALID_BODY: "Digite uma mensagem.",
    ERR_NO_CAMPAIGN_FOUND: "Campanha não encontrada.",
    ERR_CAMPAIGN_INVALID_NAME: "Informe o nome da campanha.",
    ERR_CAMPAIGN_NO_MESSAGE: "Preencha ao menos uma mensagem.",
    ERR_CAMPAIGN_NO_AUDIENCE: "Selecione uma lista de contatos ou uma tag.",
    ERR_CAMPAIGN_RECURRENCE_INVALID: "Escolha o intervalo da recorrência.",
    ERR_CAMPAIGN_READONLY: "Campanha em andamento ou finalizada: cancele os disparos antes de editar.",
    ERR_CAMPAIGN_SETTINGS_INVALID: "Valores de configuração inválidos.",
    ERR_NO_CONTACTLIST_FOUND: "Lista de contatos não encontrada.",
    ERR_CONTACTLIST_INVALID_NAME: "Informe o nome da lista.",
    ERR_NO_CONTACTLISTITEM_FOUND: "Contato não encontrado na lista.",
    ERR_DUPLICATED_CONTACT: "Já existe um contato com este número.",
    ERR_COMPANY_PENDING_APPROVAL: "Seu cadastro foi recebido e está aguardando aprovação da administração. Tente novamente após a liberação.",
    ERR_COMPANY_REJECTED: "O acesso desta empresa não foi aprovado. Entre em contato com o suporte.",
    ERR_WEAK_PASSWORD:"A senha precisa ter pelo menos 8 caracteres, com letras e números.",
    ERR_TOO_MANY_LOGIN_ATTEMPTS: "Muitas tentativas de login sem sucesso. Por segurança, aguarde 15 minutos e tente novamente.",
    ERR_PRIVACY_NOT_ACCEPTED: "É preciso aceitar a Política de Privacidade.",
    ERR_PAYLOAD_TOO_LARGE: "Os dados enviados são grandes demais.",
    ERR_VALIDATION: "Dados inválidos. Confira os campos e tente novamente."
  },
  // Textos de telas de campanha que não aparecem no dicionário extraído
  campaigns: {
    table: { recurrence: "Recorrência", nextExecution: "Próxima Execução" },
    filters: { allStatus: "Todos os status", allRecurrence: "Todas", recurring: "Recorrentes", single: "Envio único" },
    buttons: { report: "Relatório", stopRecurrence: "Parar recorrência", settings: "Configurações" },
    dialog: {
      tabs: { messages: "Mensagens", confirmations: "Confirmações" },
      form: { queue: "Fila", recurring: "Envio recorrente", endDate: "Repetir até", noAudience: "Nenhuma", removeMedia: "Remover arquivo" }
    },
    toasts: { stopRecurrence: "Recorrência encerrada" },
    confirmationModal: { cancelTitle: "Cancelar disparos?", cancelMessage: "Os envios pendentes serão interrompidos." }
  },
  campaignReport: {
    failed: "Falhas",
    pending: "Pendentes",
    progress: "Progresso",
    execution: "Execução",
    shipping: "Envios",
    number: "Número",
    contact: "Contato",
    message: "Mensagem",
    status: "Status",
    deliveredAt: "Entregue em",
    error: "Erro"
  },
  campaignsConfig: {
    help: "Os intervalos valem para todas as campanhas da empresa. Variáveis personalizadas podem ser usadas nas mensagens como {atalho}.",
    seconds: "segundos",
    variables: "Variáveis"
  },
  contactLists: {
    searchPlaceholder: "Pesquisar",
    buttons: { savedContacts: "Contatos salvos" },
    savedContacts: {
      title: "Criar lista a partir dos contatos salvos",
      help: "Todos os contatos ativos (sem grupos) entram na lista. Filtre por tags para restringir.",
      tags: "Tags (opcional)"
    }
  },
  contactListItems: {
    importHelp: "A planilha (xlsx, xls ou csv) deve ter as colunas nome, numero e email.",
    toasts: { imported: "{{created}} contato(s) importado(s) de {{total}} linha(s)", saved: "Contato salvo" },
    invalid: "Inválido",
    valid: "Válido"
  },
  settings: {
    settings: {
      options: {
        acceptCallWhatsapp: "Rejeitar ligações e informar que não aceita ligação",
        callBusyEnabled: "Ligações liberadas: ao recusar uma ligação no celular, enviar a mensagem de ligação em andamento",
        leaveQueueEnabled: "Permitir que o cliente saia da fila antes de ser atendido"
      },
      customMessages: {
        AcceptCallWhatsappMessage: "Mensagem ao rejeitar ligações",
        callBusyMessage: "Mensagem de ligação em andamento (enviada quando você recusa a ligação no celular)",
        leaveQueueMessage: "Mensagem ao sair da fila",
        leaveQueueKeyword: "Palavra para sair da fila (ex.: #sair)"
      }
    }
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
