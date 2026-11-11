// Textos do tour de boas-vindas e da ajuda "Como funciona" (botão ? no topo de todas as telas).
// Para mudar uma explicação, edite só este arquivo.
//
// HELP: uma entrada por tela. `match` é testado contra o endereço da tela (ex.: /tickets/123).
//   summary: o que é a tela; steps: como usar; tips: dicas (opcional).
// TOUR: passos do tour, na ordem. `target` é o item do menu (o mesmo endereço do link) ou "help";
//   passos cujo item não aparece para o usuário (sem permissão) são pulados sozinhos.

export const HELP = [
  {
    match: /^\/$/,
    title: "Dashboard",
    summary: "Visão geral do atendimento: números do período e o que precisa da sua atenção primeiro.",
    steps: [
      "Escolha a data inicial e final no topo para mudar o período dos números.",
      "Os cartões mostram atendimentos ativos, aguardando, finalizados e novos contatos.",
      "Nas abas Indicadores, NPS e Atendentes você vê o volume de conversas, as avaliações dos clientes e o desempenho de cada atendente.",
      "Use Exportar Relatório para baixar os números em planilha."
    ],
    tips: ["O Dashboard só aparece para administradores e para quem tem a permissão \"Ver Dashboard\"."]
  },
  {
    match: /^\/tickets/,
    title: "Atendimentos",
    summary: "Onde as conversas do WhatsApp chegam e são respondidas.",
    steps: [
      "À esquerda ficam as conversas: Atendendo (suas), Aguardando (na fila, esperando alguém aceitar) e Resolvidos.",
      "Clique em uma conversa em Aguardando e em Aceitar para começar a atender.",
      "Escreva no campo de baixo e aperte Enter. Digite / para usar uma resposta rápida.",
      "Use o clipe para anexar arquivos (ou arraste o arquivo para a conversa) e o microfone para gravar áudio.",
      "No topo da conversa: devolver à fila, transferir para outro setor/atendente, adicionar tags e Resolver para encerrar."
    ],
    tips: [
      "O cadeado ativa a mensagem privada: uma anotação que só a equipe vê, o cliente não recebe.",
      "Use a busca e os filtros (filas, tags, conexões, não lidas) para achar conversas rapidamente.",
      "Clique na imagem para abrir em tela grande; dá para baixar e girar."
    ]
  },
  {
    match: /^\/quick-messages/,
    title: "Respostas rápidas",
    summary: "Mensagens prontas para responder mais rápido o que se repete (saudações, horários, formas de pagamento).",
    steps: [
      "Clique em Adicionar, defina um atalho (ex.: horario) e o texto da mensagem. Pode anexar uma mídia.",
      "No atendimento, digite / no campo de mensagem e escolha a resposta na lista.",
      "Marque como global para que todos da empresa possam usar."
    ]
  },
  {
    match: /^\/kanban/i,
    title: "Kanban",
    summary: "Funil de atendimento: veja as conversas em colunas (etapas) e mova de uma para outra.",
    steps: [
      "Cada coluna é uma lane (etapa do funil). As lanes são criadas em Tags › Lanes.",
      "Arraste um atendimento de uma coluna para outra para mudar a etapa.",
      "Use Novo Lead para iniciar um atendimento já dentro do funil."
    ]
  },
  {
    match: /^\/tagskanban/i,
    title: "Lanes do Kanban",
    summary: "Cadastro das etapas (colunas) do Kanban.",
    steps: ["Crie uma lane para cada etapa do seu funil e defina a cor.", "Volte ao Kanban para ver as colunas."]
  },
  {
    match: /^\/contacts/,
    title: "Contatos",
    summary: "Agenda de todos os contatos que conversaram com a empresa.",
    steps: [
      "Busque por nome, telefone ou e-mail. Use Filtros para ver só contatos de uma tag.",
      "Novo Contato cadastra manualmente; Importar traz uma planilha (CSV/Excel) e Exportar baixa a lista.",
      "Abrir conversa inicia um atendimento com o contato.",
      "No lápis você edita dados, campos extras, tags e a carteira (atendente fixo do contato)."
    ]
  },
  {
    match: /^\/schedules/,
    title: "Agendamentos",
    summary: "Mensagens programadas para sair sozinhas numa data e hora.",
    steps: [
      "Clique em Novo Agendamento, escolha o contato, a mensagem, a data e a hora.",
      "Para repetir (lembretes mensais, por exemplo), preencha a Recorrência.",
      "O calendário mostra tudo o que está agendado; mude entre mês, semana, dia e agenda."
    ]
  },
  {
    match: /^\/(campaigns|campaign\/|contact-lists)/,
    title: "Campanhas",
    summary: "Envio de mensagens em massa para uma lista de contatos.",
    steps: [
      "Em Lista de contatos, crie uma lista e adicione contatos (um a um, por planilha ou a partir dos contatos salvos).",
      "Em Listagem, clique em Nova Campanha: escolha a lista, a conexão, escreva até 5 variações da mensagem e agende.",
      "Use {nome} na mensagem para personalizar com o nome do contato.",
      "Acompanhe envios, entregas e falhas no Relatório da campanha. Dá para cancelar e reiniciar."
    ],
    tips: ["Em Configurações ajuste o intervalo entre envios. Intervalos maiores reduzem o risco de bloqueio do número."]
  },
  {
    match: /^\/tags/,
    title: "Tags",
    summary: "Etiquetas para organizar conversas e contatos (ex.: Cliente VIP, Orçamento, Pós-venda).",
    steps: [
      "Clique em Nova Tag, dê um nome e uma cor.",
      "Aplique as tags dentro do atendimento ou no cadastro do contato.",
      "Use as tags como filtro nos Atendimentos, Contatos e Campanhas."
    ]
  },
  {
    match: /^\/chats/,
    title: "Chat Interno",
    summary: "Conversa entre a equipe, dentro do sistema (não vai para o WhatsApp).",
    steps: [
      "Crie uma conversa com um colega ou um grupo.",
      "Envie textos e arquivos; o contador no menu mostra mensagens não lidas."
    ]
  },
  {
    match: /^\/helps/,
    title: "Ajuda",
    summary: "Vídeos, guias e PDFs de ajuda cadastrados para a equipe.",
    steps: ["Use a busca ou as abas (Vídeos, Guia, PDFs) para achar o conteúdo."]
  },
  {
    match: /^\/moments/,
    title: "Painel de atendimentos",
    summary: "Acompanhamento em tempo real: o que cada atendente está atendendo agora e o que está na fila.",
    steps: [
      "Cada coluna mostra um atendente e os atendimentos abertos com ele.",
      "A coluna de pendentes mostra quem está esperando, para redistribuir a fila se precisar."
    ]
  },
  {
    match: /^\/reports/,
    title: "Relatórios",
    summary: "Histórico dos atendimentos com filtros e exportação.",
    steps: [
      "Filtre por contato, conexão, status, usuário, fila, nota do cliente e período, e clique em Aplicar.",
      "Exportar para Excel baixa o resultado.",
      "Ver ticket abre a conversa completa."
    ]
  },
  {
    match: /^\/connections/,
    title: "Conexões",
    summary: "Os números de WhatsApp ligados ao sistema.",
    steps: [
      "Clique em Nova Conexão, dê um nome, escolha as filas e salve. O QR Code abre em seguida.",
      "No celular: WhatsApp › Dispositivos conectados › Conectar dispositivo, e leia o QR Code.",
      "O cartão mostra se está Conectado, as mensagens enviadas/recebidas e a saúde da conexão.",
      "Se desconectar, use Tentar novamente ou leia um novo QR Code."
    ],
    tips: ["Não remova o aparelho em \"Dispositivos conectados\" no celular, ou a conexão cai."]
  },
  {
    match: /^\/queues/,
    title: "Filas & Chatbot",
    summary: "Setores do atendimento (Comercial, Suporte, Financeiro...) e o menu automático que o cliente recebe.",
    steps: [
      "Crie uma fila para cada setor, com cor e mensagem de saudação.",
      "Em opções do chatbot monte o menu (ex.: 1 - Segunda via, 2 - Falar com atendente).",
      "Defina o horário de expediente e a mensagem para fora do horário.",
      "Vincule as filas às conexões e aos usuários que atendem cada setor."
    ]
  },
  {
    match: /^\/users/,
    title: "Usuários",
    summary: "A equipe que usa o sistema e o que cada um pode fazer.",
    steps: [
      "Clique em Adicionar usuário, informe nome, e-mail e senha.",
      "Escolha o perfil (Administrador, Supervisor ou Usuário) e as filas que a pessoa atende.",
      "Nas permissões, libere ou bloqueie recursos (ver Dashboard, campanhas, conexões, conversas de outras filas...)."
    ]
  },
  {
    match: /^\/announcements/,
    title: "Informativos",
    summary: "Avisos que aparecem no sino de informativos (ícone de megafone no topo).",
    steps: [
      "Clique em Novo Informativo, escreva o título, o texto e a prioridade.",
      "Informativos da empresa aparecem só para a sua equipe; os do super admin aparecem para todas as empresas."
    ]
  },
  {
    match: /^\/wallets/,
    title: "Carteiras",
    summary: "Ligam um contato a um atendente fixo: quando ele chamar, a conversa vai direto para essa pessoa.",
    steps: ["Escolha o usuário e a fila de cada contato da carteira.", "A opção precisa estar ligada em Configurações (direcionar para carteiras)."]
  },
  {
    match: /^\/settings/,
    title: "Configurações",
    summary: "Regras de funcionamento do atendimento da empresa.",
    steps: [
      "Opções: avaliação (NPS), expediente, ligações, saída da fila, tag obrigatória, transferências e mais.",
      "Mensagens: textos automáticos (transferência, saudação ao aceitar, ligações, posição na fila).",
      "Motivos: motivos de finalização escolhidos ao resolver um atendimento.",
      "LGPD: consentimento e privacidade dos dados dos clientes."
    ]
  },
  {
    match: /^\/companies/,
    title: "Empresas",
    summary: "Empresas clientes da plataforma (área do super admin).",
    steps: [
      "Novos cadastros feitos pela tela pública aparecem como \"Novo cadastro\": aprove ou recuse o acesso.",
      "Use Adicionar empresa para criar uma empresa já aprovada, com o usuário administrador."
    ]
  },
  {
    match: /^\/allConnections/i,
    title: "Gerenciar conexões",
    summary: "Todas as conexões de todas as empresas (área do super admin), para acompanhar o status."
  },
  {
    match: /^\/privacidade/,
    title: "Política de Privacidade",
    summary: "Como os dados pessoais são tratados no sistema, conforme a LGPD."
  }
];

export const DEFAULT_HELP = {
  title: "Como funciona",
  summary: "Use o menu à esquerda para navegar entre as telas. Em cada tela, este botão ? explica o que dá para fazer nela."
};

export const helpFor = pathname => HELP.find(h => h.match.test(pathname)) ?? DEFAULT_HELP;

export const TOUR = [
  { target: null, title: "Bem-vindo ao ConnexaChat!", text: "Vamos fazer um tour rápido pelas telas. Você pode pular quando quiser e rever depois pelo botão ? no topo." },
  { target: "/", title: "Dashboard", text: "Visão geral do atendimento: números do período e o que precisa da sua atenção primeiro." },
  { target: "/tickets", title: "Atendimentos", text: "Aqui chegam as conversas do WhatsApp. Aceite as que estão aguardando, responda, transfira e resolva." },
  { target: "/quick-messages", title: "Respostas rápidas", text: "Mensagens prontas. No atendimento, digite / para usar." },
  { target: "/Kanban", title: "Kanban", text: "Funil de atendimento em colunas: arraste as conversas entre as etapas." },
  { target: "/contacts", title: "Contatos", text: "A agenda de quem já falou com a empresa. Importe, exporte e inicie conversas." },
  { target: "/schedules", title: "Agendamentos", text: "Programe mensagens para sair sozinhas numa data e hora." },
  { target: "/campaigns", title: "Campanhas", text: "Envios em massa para listas de contatos, com relatório de entregas." },
  { target: "/tags", title: "Tags", text: "Etiquetas para organizar e filtrar conversas e contatos." },
  { target: "/chats", title: "Chat Interno", text: "Converse com a equipe sem sair do sistema." },
  { target: "/moments", title: "Painel", text: "Acompanhe em tempo real quem está atendendo o quê e quem espera na fila." },
  { target: "/reports", title: "Relatórios", text: "Histórico dos atendimentos com filtros e exportação para Excel." },
  { target: "/connections", title: "Conexões", text: "Os números de WhatsApp ligados ao sistema. Conecte lendo o QR Code no celular." },
  { target: "/queues", title: "Filas & Chatbot", text: "Setores do atendimento e o menu automático que o cliente recebe." },
  { target: "/users", title: "Usuários", text: "Cadastre a equipe e defina o que cada um pode fazer." },
  { target: "/settings", title: "Configurações", text: "Regras de funcionamento: expediente, avaliações, mensagens automáticas e mais." },
  { target: "/companies", title: "Empresas", text: "Aprove novos cadastros e gerencie as empresas da plataforma." },
  { target: "help", title: "Ajuda em cada tela", text: "Clique neste ? em qualquer tela para ver como ela funciona. Por aqui também dá para rever este tour." }
];
