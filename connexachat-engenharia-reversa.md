# ConnexaChat — Mapeamento para Engenharia Reversa

> Gerado em 23/10/2026 a partir de https://app.connexachat.com.br (frontend v5.1, bundle `static/js/main.03bc2602.js`, ~7 MB).
> Fontes: navegação autenticada em 34 telas + análise estática do bundle JS (rotas, chamadas de API, eventos de socket, textos i18n).
> Dados pessoais de clientes foram omitidos.

## Sumário
1. Visão geral e origem
2. Stack técnica
3. Arquitetura
4. Multi-tenant, planos e permissões
5. Menu e rotas do frontend
6. Módulos funcionais (detalhe)
7. API REST (endpoints)
8. Eventos Socket.IO
9. Modelo de dados inferido
10. Roteiro sugerido para reimplementação
11. Telas observadas (estrutura real)
12. Apêndice A — Textos da interface (pt-BR, chave → valor)

## 1. Visão geral e origem

ConnexaChat é uma plataforma **SaaS multiempresa de atendimento omnichannel** (WhatsApp, WhatsApp API Oficial/WABA, Facebook, Instagram, Telegram) com tickets, filas/setores, chatbot, automação visual (Flow Builder), campanhas de disparo, CRM/Kanban, IA (OpenAI/Gemini) e cobrança de assinatura.

É claramente um **fork do Whaticket SaaS** (linhagem whaticket → "Whaticket SaaS"/"Atendechat"/"Multi100"/"Press Ticket"): mesmos nomes de rotas (`/tickets`, `/queues`, `/queueIntegration`, `/quick-messages`, `/flowbuilder`, `/campaigns`, `/contact-lists`, `/prompt`), mesmos eventos socket (`company-{id}-ticket`, `company-{id}-appMessage`) e mesmas chaves i18n (`mainDrawer.listItems.*`, `whatsappModal.form.*`). Para reimplementar, partir de um Whaticket SaaS open-source economiza a maior parte do trabalho.

Idiomas embutidos: 4 (pt-BR, en, es, ar).

## 2. Stack técnica

### Frontend (confirmado no bundle)
- **React** (Create React App — `static/js/main.<hash>.js`, `#root`)
- **react-router-dom v5** (`useHistory`, `useParams`)
- **Material-UI v4** (`makeStyles`) + **MUI v5** (`@mui`) misturados
- **axios** (cliente HTTP, `baseURL = REACT_APP_BACKEND_URL`, refresh token)
- **socket.io-client** (tempo real)
- **i18next** (pt, en, es, ar)
- **Formik + Yup** (formulários/validação)
- **React Flow** (`reactflow`) — Flow Builder
- **Recharts** e **Chart.js** — dashboard/relatórios
- **moment** e **date-fns**
- **emoji-mart**, **qrcode.react**, gravação de áudio em MP3 (**lamejs / mic-recorder**)
- **xlsx (SheetJS)** — import/export de planilhas
- **zustand** (estado global pontual), **react-toastify** (toasts)
- Web Push (`/push/vapid-public-key`, `/push/subscribe`)

### Variáveis de ambiente do frontend
`REACT_APP_BACKEND_URL`, `REACT_APP_FACEBOOK_APP_ID`, `REACT_APP_REQUIRE_BUSINESS_MANAGEMENT`, `REACT_APP_NAME_SYSTEM`, `REACT_APP_NUMBER_SUPPORT`

### Backend (inferido — padrão Whaticket SaaS)
- API em **https://api.connexachat.com.br** (Node.js + Express + TypeScript, Sequelize + PostgreSQL, Redis + Bull para filas de jobs)
- WhatsApp não oficial via **Baileys** (QR Code / pairing code), oficial via **Meta Cloud API** (`phone_number_id`, `waba_id`, `business_id`, token)
- Facebook/Instagram via Graph API (`POST /facebook`), Telegram (`POST /telegram/store`)
- IA: modelos listados no front: `gpt-4.1-mini, gpt-4o, gpt-4o-mini, gpt-4-turbo, gpt-4, gpt-3.5-turbo(-1106/-16k), gemini-2.0-flash, gemini-2.0-pro, gemini-1.5-pro, gemini-1.5-flash, gemini-pro`; transcrição de áudio (`/message/transcribeAudio`)
- Gateways de pagamento referenciados: **Asaas, Mercado Pago, GerenciaNet/Efí, Stripe, PIX**
- Rate limit agressivo (resposta "Muitas requisições. Tente novamente em instantes." com logout forçado)

## 3. Arquitetura

```
[React SPA app.connexachat.com.br] --axios(JWT Bearer)--> [API api.connexachat.com.br]
          |                                                  |-- PostgreSQL (Sequelize)
          +--socket.io (namespace por empresa)-------------->|-- Redis / Bull (filas: campanhas, agendamentos, flows)
                                                             |-- Baileys sessions (WhatsApp)
                                                             |-- Meta Cloud API / Graph API / Telegram
                                                             |-- OpenAI / Gemini / Dialogflow / n8n / Typebot / Webhook
                                                             +-- Gateways de pagamento (Asaas, MP, Efí, Stripe)
```

- **Autenticação:** `POST /auth/login` → access token (JWT, enviado em `Authorization: Bearer`) + refresh token em cookie; `POST /auth/refresh_token`; `GET /auth/me`; `DELETE /auth/logout`. Cadastro em `POST /auth/signup` com `POST /auth/validate-cnpj`.
- **Tempo real:** cliente conecta no socket com o token; emite `joinTickets`/`leaveTickets` (status), `joinNotification`, `userStatus`; recebe eventos `company-{companyId}-<entidade>` com payload `{ action: "create" | "update" | "delete", <entidade> }`.
- **Multi-tenant:** toda entidade possui `companyId`; o super admin (empresa 1) gerencia empresas, planos, informativos e todas as conexões.

## 4. Multi-tenant, planos e permissões

### Plano (campos)
`name` (Nome), `users` (Usuários), `connections` (Conexões), `campaigns` (Campanhas), `schedules` (Agendamentos), `enabled` (Habilitadas), `disabled` (Desabilitadas), `clear` (Cancelar), `delete` (Excluir), `save` (Salvar), `yes` (Sim), `no` (Não), `money` (R$), `public` (Público), `trial` (Trial), `trialDays` (Dias Trial)

Flags de recursos por plano/empresa: `useCampaigns`, `useExternalApi` (Rest API), `useFacebook`, `useInstagram`, `useWhatsapp`, `useInternalChat`, `useSchedules`, `useKanban`, `useOpenAi`, `useIntegrations`, limites `users`, `connections`, `queues`, `value`, `recurrence` (mensal, bimestral, trimestral, semestral, anual), `trial`/`trialDays`, `public`.

### Empresa (campos)
`ID` (ID), `status` (Ativo), `name` (Nome), `email` (Email), `password` (Senha), `phone` (Telefone), `plan` (Plano), `active` (Ativo), `numberAttendants` (Atendentes), `numberConections` (Conexões), `value` (Valor), `namePlan` (Nome Plano), `numberQueues` (Filas), `useCampaigns` (Campanhas), `useExternalApi` (Rest API), `useFacebook` (Facebook), `useInstagram` (Instagram), `useWhatsapp` (Whatsapp), `useInternalChat` (Chat Interno), `useSchedules` (Agendamento), `createdAt` (Criada Em), `dueDate` (Vencimento), `lastLogin` (Ult. Login), `folderSize` (Tamanho da pasta ), `totalFiles` ( Total de arquivos), `lastUpdate` (Ultimo update), `document` (CNPJ/CPF), `recurrence` (Recorrência), `monthly` (Mensal), `bimonthly` (Bimestral), `quarterly` (Trimestral), `semester` (Semestral), `yearly` (Anual), `user` (Usuário), `generateInvoice` (Gerar Fatura)

### Usuário — campos e permissões
`name` (Nome), `email` (Email), `password` (Senha), `farewellMessage` (Mensagem de despedida), `profile` (Perfil), `startWork` (Inicio de trabalho), `endWork` (Fim de trabalho), `whatsapp` (Conexão Padrão), `allTicketEnable` (Habilitado), `allTicketDisable` (Desabilitado), `allTicket` (Visualizar chamados sem fila), `allowGroup` (Permitir Grupos), `defaultMenuOpen` (Aberto), `defaultMenuClosed` (Fechado), `defaultMenu` (Menu padrão), `defaultTheme` (Tema Padrão), `defaultThemeDark` (Escuro), `defaultThemeLight` (Claro), `allHistoric` (Ver conversas de outras filas), `allHistoricEnabled` (Habilitado), `allHistoricDisabled` (Desabilitado), `allUserChat` (Ver conversas de outros usuários), `userClosePendingTicket` (Permitir fechar tickets pendentes), `allowSeeMessagesInPendingTickets` (Permitir ver tickets pendentes), `showReturnQueueButton` (Mostrar botão de devolver para fila), `showTransferTicketButton` (Mostrar botão de transferir ticket), `showDashboard` (Ver Dashboard), `allowRealTime` (Ver Painel de Atendimentos), `allowConnections` (Permitir ações nas conexões), `showContacts` (Ver contatos), `showCampaign` (Ver campanhas), `showFlow` (Ver automações)

Perfis: `admin`, `user` e `supervisor`, além do super admin (`super: true`).

## 5. Menu e rotas do frontend

### Itens do menu (mainDrawer)
- `dashboard` → Dashboard
- `connections` → Conexões
- `chatsTempoReal` → Painel
- `tickets` → Atendimentos
- `quickMessages` → Respostas rápidas
- `contacts` → Contatos
- `wallets` → Carteiras
- `queues` → Filas & Chatbot
- `tags` → Tags
- `administration` → Administração
- `companies` → Empresas
- `users` → Usuários
- `birthdaySettings` → Config. Aniversário
- `settings` → Configurações
- `files` → Lista de arquivos
- `helps` → Ajuda
- `messagesAPI` → API
- `schedules` → Agendamentos
- `campaigns` → Campanhas
- `annoucements` → Informativos
- `chats` → Chat Interno
- `financeiro` → Financeiro
- `queueIntegration` → Integrações
- `version` → Versão
- `kanban` → Kanban
- `prompts` → Talk.Ai
- `allConnections` → Gerenciar conexões
- `reports` → Relatórios
- `management` → Gerência
- `callHistorical` → Histórico de Chamadas
- `automations` → Automações

### Rotas
| Rota | Função |
|---|---|
| `/` | Dashboard (KPIs: ativos, aguardando, finalizados, novos contatos; volume 7 dias; tickets por fila; exportar relatório) |
| `/engine.io` | (rota técnica do socket.io) |
| `/login` | Login (email + senha), seletor de idioma, versão v5.1 |
| `/signup` | Cadastro de empresa (com validação de CNPJ e escolha de plano) |
| `/financeiro` | Faturas da empresa (assinatura / link de pagamento) |
| `/financeiro-aberto` | Faturas em aberto (bloqueio por inadimplência) |
| `/companies` | Super admin: CRUD de empresas (tenants), planos, faturas, pagador |
| `/birthday-settings` | Configuração de mensagens automáticas de aniversário |
| `/call-historicals` | Histórico de chamadas de voz WhatsApp |
| `/tickets/:ticketId?` | Atendimentos (inbox): abas Atendendo / Aguardando / Grupos, filtros, filas, chat |
| `/connections` | Conexões WhatsApp (Baileys/QR, API Oficial), Facebook, Instagram, Telegram; métricas de saúde |
| `/quick-messages` | Respostas rápidas (atalho, texto, mídia, áudio) |
| `/template-manager` | Gerenciador de templates da API Oficial (WABA) |
| `/todolist` | Lista de tarefas simples (local) |
| `/schedules` | Agendamento de mensagens (com recorrência) |
| `/tags` | Tags (etiquetas) — inclusive tags de Kanban |
| `/contacts` | Contatos (CRUD, importar/exportar, sincronizar, bloquear, carteira) |
| `/contacts/import` | Importação de contatos (planilha / do aparelho) |
| `/wallets` | Carteiras (contato vinculado a um atendente fixo) |
| `/company-files` | Arquivos da empresa (com cota de armazenamento) |
| `/erp-ai` | Assistente IA conectado ao ERP (chat + configuração) |
| `/helps` | Ajuda (vídeos/tutoriais) |
| `/users` | Usuários / atendentes e permissões |
| `/messages-api` | Documentação da API externa de envio de mensagens |
| `/settings` | Configurações (abas Opções, Mensagens, Motivos de finalização, Whitelabel etc.) |
| `/queues` | Filas & Chatbot (setores, saudação, opções de menu, horários) |
| `/reports` | Relatórios de atendimento |
| `/relatorio-vendas` | Relatório de vendas (CRM do ticket; exportável) |
| `/queue-integration` | Integrações de fila (Dialogflow, n8n, Webhook, Typebot, Flowbuilder, OpenAI) — dependente do plano |
| `/erp-integrations` | Integrações com ERP (instalador, criação de fluxo) |
| `/announcements` | Informativos (avisos do super admin para empresas/usuários) |
| `/chats/:id?` | Chat interno entre usuários |
| `/files` | Listas de arquivos (para envio em fluxos/filas) |
| `/moments` | Painel em tempo real (atendimentos por atendente) |
| `/Kanban` | Kanban de tickets por tag/lane |
| `/tasks` | Tarefas vinculadas a contatos |
| `/TagsKanban` | Configuração das lanes (tags) do Kanban |
| `/prompts` | Talk.Ai — prompts de IA (OpenAI/Gemini) por fila |
| `/allConnections` | Super admin: todas as conexões de todas as empresas |
| `/plugins/floup` | Plugin Floup (follow-up automático) |
| `/plugins/floup/dashboard` | Dashboard do Floup |
| `/phrase-lists` | Listas de frases para campanhas (gatilhos de flow) |
| `/flowbuilders` | Lista de fluxos (automação visual) |
| `/flowbuilder/:id?` | Editor visual de fluxo (React Flow) |
| `/contact-lists` | Listas de contatos para campanhas |
| `/contact-lists/:contactListId/contacts` | Itens de uma lista de contatos |
| `/campaigns` | Campanhas de disparo em massa |
| `/campaign/:campaignId/report` | Relatório de uma campanha |
| `/campaigns-config` | Configuração de campanhas (intervalos, variáveis) |

## 6. Módulos funcionais

### 6.1 Atendimentos (Tickets)
- Abas: **Atendendo** (`open`), **Aguardando** (`pending`), **Grupos** (`group`); também `closed`, além de NPS/LGPD como estados intermediários.
- Filtros: ocultar/mostrar, ordenação, abertos, resolvidos, enviados, por fila, por tag, por usuário, por conexão; busca por texto (atendimento e conteúdo das mensagens).
- Ações do ticket: aceitar, transferir (fila/atendente/conexão), devolver para fila, resolver (com motivo de finalização e tag obrigatória opcional), reabrir, agendar mensagem, acionar flow, editar CRM/venda (`PATCH /tickets/:id/crm`), ver log (`/tickets-log/:id`), fechar todos (`/tickets/closeAll`).
- Mensagens: texto, mídia, áudio gravado, localização, contato (vCard), encaminhar, responder, editar, apagar, reagir, assinatura do atendente, variáveis (`messageVariablesPicker`), transcrição de áudio.

### 6.2 Conexões
Canais: WhatsApp (QR / pairing code), WhatsApp Oficial (Cloud API), Facebook, Instagram, Telegram. Card exibe enviadas/recebidas, **Health Score**, **latência**, última sincronização. Botões: Transferir Tickets, Reiniciar Conexões, Chamar Suporte, Nova Conexão, desconectar/QR.

Abas do modal: Geral, Mensagens, NPS, Integrações, Horário de expediente.

Campos: `importOldMessagesEnable` (Importar mensagens do aparelho), `importOldMessages` (Data de inicio da importação), `importRecentMessages` (Data de termino da importação), `importOldMessagesGroups` (Importar mensagens de grupo), `closedTicketsPostImported` (Encerrar tickets após importação), `name` (Nome), `queueRedirection` (Redirecionamento de Fila), `queueRedirectionDesc` (Selecione uma fila para os contatos que não possuem fila serem redirecionados), `default` (Padrão), `group` (Permitir grupos), `timeSendQueue` (Tempo em minutos para redirecionar para fila), `importAlert` (ATENÇÃO: Ao salvar, sua conexão será encerrada, será necessário ler novamente o QR Code para importar as mensagens), `groupAsTicket` (Tratar grupos como ticket), `timeCreateNewTicket` (Criar novo ticket em x minutos), `maxUseBotQueues` (Enviar bot x vezes), `maxUseInactiveTime` (Enviar flow de inatividade x vezes), `timeUseBotQueues` (Enviar bot em x minutos), `timeToReturnQueue` (Tempo para retornar a fila em minutos), `timeAwaitActiveFlow` (Tempo para aguardar ativação do fluxo), `expiresTicket` (Encerrar chats abertos após x minutos), `expiresTicketNPS` (Encerrar chats aguardando avaliação após x minutos), `maxUseBotQueuesNPS` (Quantidade máxima de vezes que a avaliaçao vai ser enviada), `closeLastMessageOptions1` (Do atendente/Cliente), `closeLastMessageOptions2` (Do atendente), `outOfHoursMessage` (Mensagem de fora de expediente), `greetingMessage` (Mensagem de saudação), `complationMessage` (Mensagem de conclusão), `lgpdLinkPrivacy` (Link para política de privacidade), `lgpdMessage` (Mensagem de saudaçao LGPD), `lgpdDeletedMessages` (Ofuscar mensagem apagada pelo contato), `lgpdSendMessage` (Sempre solicitar confirmação do contato), `ratingMessage` (Mensagem de avaliaçao - Escala deve ser de 0 a 10), `token` (Token para integração externa), `sendIdQueue` (Fila), `inactiveMessage` (Mensagem de inatividade), `timeInactiveMessage` (Tempo em minutos para envio do aviso de inatividade), `flowInactiveTime` (Tempo em minutos para envio do flow de inatividade), `whenExpiresTicket` (Encerrar chats abertos quando última mensagem for), `expiresInactiveMessage` (Mensagem de encerramento por inatividade), `prompt` (Prompt), `collectiveVacationEnd` (Data final), `collectiveVacationStart` (Data inicial), `collectiveVacationMessage` (Mensagem de férias coletivas), `queueIdImportMessages` (Fila para importar as mensagens), `isOficial` (Oficial), `phone_number_id` (ID Número de telefone), `waba_id` (Waba ID), `send_token` (Token de envio), `business_id` (ID do negócio), `phone_number` (Número de telefone), `triggerIntegrationOnClose` (Disparar Integração ao Encerrar Ticket), `enableIntegration` (Habilitar Integração)

### 6.3 Filas & Chatbot
Campos: `name` (Nome), `color` (Cor), `orderQueue` (Ordem da fila (Bot)), `rotate` (Rodízio), `timeRotate` (Tempo de Rodízio), `typeRandomMode` (Tipo de rodízio), `greetingMessage` (Mensagem de saudação), `complationMessage` (Mensagem de conclusão), `outOfHoursMessage` (Mensagem de fora de expediente), `token` (Token), `integrationId` (Integração), `fileListId` (Lista de arquivos), `closeTicket` (Fechar ticket), `randomizeImmediate` (Randomizar Automaticamente (Imediato)), `queueType` (Tipo de menu), `message` (Mensagem de retorno), `queue` (Fila para transferência), `integration` (Integração), `file` (Lista de arquivos)

Opções do chatbot (árvore de opções por fila, com tipos: texto, atendente, fila, integração, arquivo). Exemplo observado: filas *Comercial*, *Financeiro* e *Suporte*, com ordenação 1–3 e saudação de assistente virtual.

### 6.4 Integrações de fila (`queueIntegration`)
Tipos: `chatbot`, `flowbuilder`, `openai`, `dialogflow`, `n8n`, `webhook`, `typebot`.

Campos: `id` (ID), `type` (Tipo), `name` (Nome), `projectName` (Nome do Projeto), `language` (Linguagem), `jsonContent` (JsonContent), `flow` (Fluxo), `urlN8N` (URL), `typebotSlug` (Typebot - Slug), `typebotExpires` (Tempo em minutos para expirar uma conversa), `typebotKeywordFinish` (Palavra para finalizar o ticket), `typebotKeywordRestart` (Palavra para reiniciar o fluxo), `typebotRestartMessage` (Mensagem ao reiniciar a conversa), `typebotUnknownMessage` (Mensagem de opção inválida), `typebotDelayMessage` (Intervalo (ms) entre mensagens)

### 6.5 Flow Builder (automação visual)
Editor React Flow. Nós identificados: `start`, `message`, `menu`, `interval`, `img`, `audio`, `video`, `randomizer`, `singleBlock` (bloco de conteúdo múltiplo), `ticket` (enviar para fila), `attendant`, `tag`, `removeTag`, `typebot`, `openai`, e também perguntas/condições/webhook.
Endpoints: criar, duplicar, importar/exportar JSON, ativar/desativar, upload de imagem/áudio/conteúdo. Gatilhos via **flowcampaign** (frase-chave) e listas de frases (`/phrase-lists`); flow de boas-vindas e flow de inatividade por conexão.

### 6.6 Campanhas
Campos: 

Recorrência (`recurrenceSection`), relatório (`campaignReport`), cancelar/reiniciar/parar recorrência, prévia (`/campaigns/:id/recurrence-preview`), estatísticas e envios. Configurações globais em `/campaign-settings` (intervalos, variáveis).

### 6.7 Configurações da empresa (`/settings`)
Abas: Opções, Mensagens, Motivos (motivos de finalização), além de Whitelabel (logo, cores, nome) e integrações de chave (OpenAI, Asaas etc.).

Opções observadas (valor atual entre parênteses): Avaliações (Habilitado); Agendamento de Expediente (Por conexão); Enviar saudação ao aceitar o ticket (Hab.); Escolher atendente aleatório (Desab.); Mensagem de transferência de setor/atendente (Desab.); Tipo do Bot (Texto); Informar que não aceita ligação (Hab.); Atendente escolhe enviar assinatura (Hab.); Saudação quando houver só 1 fila (Hab.); Mensagem com posição na fila (Hab.); Despedida no Aguardando (Desab.); Aceita áudio de todos os contatos (Hab.); Tratamento LGPD (Desab.); Tag obrigatória para fechar (Desab.); Fechar ticket ao transferir de fila (Desab.); Status do ticket ao transferir com usuário (Aberto); Notificação de pendentes (Hab.); Mover cliente automaticamente para carteira (Desab.); Sigla para cópia de contato; Mensagens: transferência (`${queue.name}`), saudação ao aceitar, recusa de ligação, posição na fila.

### 6.8 Outros módulos
- **Contatos:** `mainInfo` (Dados do contato), `extraInfo` (Informações adicionais), `name` (Nome), `number` (Número do Whatsapp), `email` (Email), `extraName` (Nome do campo), `extraValue` (Valor), `chatBotContact` (Desabilitar chatbot), `termsLGDP` (Termos LGPD aceito em:), `whatsapp` (Conexão Origem: ), `assignWallet` (Carteira de Cliente)
- **Carteiras:** contato ↔ atendente fixo (`/contacts/wallet/:id`).
- **Tags:** `name` (Nome), `color` (Cor), `timeLane` (Tempo em minutos para redirecionar para lane), `nextLaneId` (Lane), `greetingMessageLane` (Mensagem de saudação da lane), `mediaFiles` (Mídia), `rollbackLaneId` (Voltar para Lane após retomar atendimento)
- **Kanban:** lanes por tag (`/tag/kanban`, `/ticket/kanban`, ordem `company-kanban/lane-order`).
- **Agendamentos:** `body` (Mensagem), `contact` (Contato), `sendAt` (Data de Agendamento), `sentAt` (Data de Envio), `assinar` (Enviar Assinatura)
- **Respostas rápidas:** atalho + mensagem + mídia/áudio, global ou por usuário.
- **Tarefas:** `/tasks`, `/contact-tasks` (tarefas ligadas a contato).
- **Chat interno:** conversas entre usuários, upload, encaminhar, leitura.
- **Informativos:** avisos do super admin com mídia, público-alvo e confirmação de leitura.
- **Aniversários:** mensagem automática no aniversário do contato (`/birthdays/*`).
- **Histórico de chamadas:** chamadas de voz do WhatsApp (`calls:start/accept/reject/mute`).
- **Talk.Ai (Prompts):** `name` (Nome), `prompt` (Prompt), `voice` (Voz), `max_tokens` (Máximo de Tokens na resposta), `temperature` (Temperatura), `apikey` (API Key), `max_messages` (Máximo de mensagens no Histórico), `voiceKey` (Chave da API de Voz), `voiceRegion` (Região de Voz)
- **Base de conhecimento IA:** `/knowledge-source/fetch-url` e `/knowledge-source/upload-file`.
- **ERP AI / Integrações ERP:** chat IA com dados do ERP; instalador e criação automática de fluxo.
- **Plugin Floup:** follow-up automático com dashboard e duplicação.
- **API externa:** envio de texto e mídia por token da conexão (`POST /api/messages/send`): número no formato DDI+DDD+número, `body`, `userId`, `queueId`, `medias`.
- **Financeiro:** faturas, link de pagamento, marcar como paga, assinatura; super admin gera fatura e vincula pagador.
- **Métricas do servidor:** `/server-metrics`, `/version`.

## 7. API REST (endpoints extraídos do frontend)

Total: 266 chamadas distintas. Base: `https://api.connexachat.com.br`. `:param` = parâmetro dinâmico.

### /announcements
```
DELETE /announcements/:param
DELETE /announcements/:param/media-upload
GET /announcements/
GET /announcements/:param
GET /announcements/:param/views
GET /announcements/for-company
GET /announcements/target-users
POST /announcements
POST /announcements/:param/media-upload
POST /announcements/:param/view
PUT /announcements/:param
```
### /auth
```
DELETE /auth/logout
GET /auth/me
POST /auth/login
POST /auth/refresh_token
POST /auth/signup
POST /auth/validate-cnpj
```
### /birthdays
```
GET /birthdays/settings
GET /birthdays/today
POST /birthdays/send-message
POST /birthdays/test-message
PUT /birthdays/settings
```
### /call
```
GET /call/historical
GET /call/historical/user/whatsapp
```
### /campaign-settings
```
GET /campaign-settings
POST /campaign-settings
```
### /campaigns
```
DELETE /campaigns/:param
DELETE /campaigns/:param/media-upload
GET /campaigns/
GET /campaigns/:param
GET /campaigns/:param/recurrence-preview
GET /campaigns/:param/shipping
GET /campaigns/:param/stats
POST /campaigns
POST /campaigns/:param/cancel
POST /campaigns/:param/media-upload
POST /campaigns/:param/restart
POST /campaigns/:param/stop-recurrence
PUT /campaigns/:param
```
### /chatbot
```
DELETE /chatbot/:param
GET /chatbot/:param
POST /chatbot
PUT /chatbot/:param
```
### /chats
```
DELETE /chats/:param
DELETE /chats/messages/:param
GET /chats
GET /chats/
GET /chats/:param
POST /chats
POST /chats/:param/messages
POST /chats/:param/read
POST /chats/backfill
POST /chats/messages/:param/forward
POST /chats/upload
PUT /chats/:param
PUT /chats/messages/:param
```
### /companies
```
DELETE /companies/:param
GET /companies/list
GET /companies/listPlan/:param
POST /companies
POST /companies/:param/generate-invoice
POST /companies/:param/link-payer
POST /companies/:param/unlink-payer
PUT /companies/:param
```
### /companiesPlan
```
GET /companiesPlan/
```
### /company-files
```
DELETE /company-files/:param
GET /company-files
GET /company-files/:param/download-link
GET /company-files/quota
POST /company-files
PUT /company-files/:param
```
### /company-kanban
```
GET /company-kanban/lane-order
POST /company-kanban/lane-order
```
### /companySettingOne
```
GET /companySettingOne
```
### /contact-list-items
```
DELETE /contact-list-items/:param
GET /contact-list-items/:param
POST /contact-list-items
PUT /contact-list-items/:param
```
### /contact-lists
```
DELETE /contact-lists/:param
GET /contact-lists/
GET /contact-lists/:param
GET /contact-lists/list
POST /contact-lists
POST /contact-lists/from-contacts
PUT /contact-lists/:param
```
### /contact-tasks
```
DELETE /contact-tasks/:param
PUT /contact-tasks/:param
```
### /contactTags
```
GET /contactTags/:param
```
### /contacts
```
DELETE /contacts/:param
DELETE /contacts/all
DELETE /contacts/wallet/:param
GET /contacts/
GET /contacts/:param
GET /contacts/list
GET /contacts/sync-status
GET /contacts/wallets
POST /contacts
POST /contacts/bulk-delete
POST /contacts/import
POST /contacts/import/chats
POST /contacts/sync
PUT /contacts/:param
PUT /contacts/block/:param
PUT /contacts/wallet/:param
```
### /contactsImport
```
POST /contactsImport
```
### /dashboard
```
GET /dashboard/moments
GET /dashboard/ticketsDay
GET /dashboard/ticketsUsers
```
### /erp-ai
```
GET /erp-ai/config
POST /erp-ai/chat
POST /erp-ai/config
```
### /erp-integrations
```
DELETE /erp-integrations/:param
GET /erp-integrations
GET /erp-integrations/:param/installer
POST /erp-integrations
POST /erp-integrations/:param/create-flow
PUT /erp-integrations/:param
```
### /facebook
```
POST /facebook
```
### /files
```
DELETE /files/:param
GET /files/
GET /files/:param
POST /files
POST /files/uploadList/:param
PUT /files/:param
```
### /flowbuilder
```
DELETE /flowbuilder/:param
GET /flowbuilder
GET /flowbuilder/:param/export
GET /flowbuilder/flow/:param
POST /flowbuilder
POST /flowbuilder/audio
POST /flowbuilder/content
POST /flowbuilder/duplicate
POST /flowbuilder/flow
POST /flowbuilder/img
POST /flowbuilder/import
PUT /flowbuilder
PUT /flowbuilder/:param/toggle-active
```
### /flowcampaign
```
DELETE /flowcampaign/:param
GET /flowcampaign
GET /flowcampaign/:param
POST /flowcampaign
PUT /flowcampaign
```
### /invoices
```
GET /invoices/all
POST /invoices/:param/mark-paid
POST /invoices/:param/payment-link
```
### /knowledge-source
```
POST /knowledge-source/fetch-url
POST /knowledge-source/upload-file
```
### /message
```
POST /message/transcribeAudio
```
### /messages
```
POST /messages/:param
```
### /messages-template
```
POST /messages-template/:param
```
### /plugins
```
DELETE /plugins/floup/:param
DELETE /plugins/floup/upload
GET /plugins/floup
GET /plugins/floup/contact/:param/active
GET /plugins/floup/dashboard/:param
POST /plugins/floup
POST /plugins/floup/:param/duplicate
POST /plugins/floup/upload
PUT /plugins/floup/:param
```
### /preset-webhooks
```
GET /preset-webhooks
```
### /prompt
```
DELETE /prompt/:param
GET /prompt
GET /prompt/:param
POST /prompt
PUT /prompt/:param
```
### /push
```
GET /push/vapid-public-key
POST /push/subscribe
POST /push/unsubscribe
```
### /queue
```
DELETE /queue/:param
GET /queue
GET /queue/:param
POST /queue
PUT /queue/:param
```
### /queueIntegration
```
DELETE /queueIntegration/:param
GET /queueIntegration
GET /queueIntegration/
GET /queueIntegration/:param
POST /queueIntegration
POST /queueIntegration/testSession
PUT /queueIntegration/:param
```
### /quick-messages
```
DELETE /quick-messages/:param
DELETE /quick-messages/:param/media-upload
GET /quick-messages
GET /quick-messages/:param
GET /quick-messages/list
POST /quick-messages
POST /quick-messages/:param/audio-upload
POST /quick-messages/:param/media-upload
PUT /quick-messages/:param
```
### /schedules
```
DELETE /schedules/:param
DELETE /schedules/:param/media-upload
GET /schedules
GET /schedules/:param
POST /schedules
POST /schedules/:param/media-upload
PUT /schedules/:param
```
### /server-metrics
```
GET /server-metrics
```
### /settings-whitelabel
```
POST /settings-whitelabel/logo
```
### /subscription
```
POST /subscription
POST /subscription/company/:param/payment-link
```
### /tag
```
GET /tag/kanban/
```
### /tags
```
DELETE /tags/:param
GET /tags/
GET /tags/:param
GET /tags/list
POST /tags
POST /tags/import-labels/:param
POST /tags/sync
PUT /tags/:param
```
### /tags-contacts
```
DELETE /tags-contacts/:param/:param
```
### /tasks
```
GET /tasks
POST /tasks
```
### /telegram
```
POST /telegram/store
```
### /ticket
```
GET /ticket/kanban
```
### /ticket-tags
```
DELETE /ticket-tags/:param
PUT /ticket-tags/:param/:param
```
### /ticketFinalizationReasons
```
DELETE /ticketFinalizationReasons/:param
GET /ticketFinalizationReasons
POST /ticketFinalizationReasons
PUT /ticketFinalizationReasons/:param
```
### /ticketreport
```
GET /ticketreport/vendas
GET /ticketreport/vendas/export
```
### /tickets
```
GET /tickets
PATCH /tickets/:param/crm
POST /tickets
POST /tickets/closeAll
PUT /tickets/:param
```
### /tickets-log
```
GET /tickets-log/:param
```
### /transfer-tickets
```
POST /transfer-tickets
```
### /upload-template-media
```
POST /upload-template-media
```
### /users
```
DELETE /users/:param
GET /users
GET /users/
GET /users/:param
GET /users/list
POST /users
POST /users/:param/media-upload
PUT /users/:param
PUT /users/toggleChangeWidht/:param
```
### /usersMoments
```
GET /usersMoments
```
### /version
```
GET /version
```
### /whatsapp
```
DELETE /whatsapp/:param
DELETE /whatsapp/:param/delete-template/:param
DELETE /whatsapp/:param/media-upload
GET /whatsapp
GET /whatsapp/
GET /whatsapp/:param
GET /whatsapp/all/
GET /whatsapp/filter
GET /whatsapp/sync-templates/:param
POST /whatsapp
POST /whatsapp/:param/create-template
POST /whatsapp/:param/media-upload
POST /whatsapp/:param/upload-template-media
PUT /whatsapp/:param
PUT /whatsapp/:param/messages
```
### /whatsapp-restart
```
POST /whatsapp-restart/
```
### /whatsappsession
```
DELETE /whatsappsession/:param
POST /whatsappsession/:param
POST /whatsappsession/:param/import
POST /whatsappsession/:param/pairing-code
PUT /whatsappsession/:param
```

## 8. Eventos Socket.IO

| Direção | Evento |
|---|---|
| servidor → cliente | `changeSession` |
| cliente → servidor | `calls:start` |
| cliente → servidor | `calls:end` |
| cliente → servidor | `calls:accept` |
| cliente → servidor | `calls:reject` |
| cliente → servidor | `calls:mute` |
| cliente → servidor | `calls:unmute` |
| cliente → servidor | `whatsapp:qrcode` |
| cliente → servidor | `whatsapp:device_status` |
| servidor → cliente | `incoming_call` |
| cliente → servidor | `joinNotification` |
| servidor → cliente | `company-{id}-ticket` |
| servidor → cliente | `company-{id}-appMessage` |
| servidor → cliente | `company-announcement` |
| servidor → cliente | `company-{id}-chat` |
| cliente → servidor | `userStatus` |
| cliente → servidor | `joinTickets` |
| servidor → cliente | `company-{id}-contact` |
| cliente → servidor | `leaveTickets` |
| cliente → servidor | `leaveNotification` |
| servidor → cliente | `company-{id}-whatsappSession` |
| servidor → cliente | `company-{id}-settings` |
| servidor → cliente | `company-{id}-payment` |
| servidor → cliente | `company-{id}-user` |
| servidor → cliente | `company-{id}-importContacts` |
| servidor → cliente | `company-{id}-syncContacts` |
| servidor → cliente | `company-{id}-queue` |
| servidor → cliente | `company{id}-tag` |
| servidor → cliente | `company-{id}-ContactList` |
| servidor → cliente | `company-{id}-ContactListItem` |
| servidor → cliente | `company-{id}-company` |
| servidor → cliente | `company-{id}-quickemessage` |
| servidor → cliente | `company{id}-schedule` |
| servidor → cliente | `company-{id}-campaign` |
| servidor → cliente | `company-{id}-chat-user-{id}` |
| servidor → cliente | `company-{id}-chat-{id}` |
| servidor → cliente | `company-{id}-prompt` |
| servidor → cliente | `company-{id}-queueIntegration` |
| servidor → cliente | `company-{id}-file` |
| servidor → cliente | `company-{id}-call-history` |

Payload padrão dos eventos `company-*`: `{ action: "create"|"update"|"delete"|"updateUnread", <entidade>, <entidade>Id }`.

## 9. Modelo de dados inferido

| Entidade | Campos principais (inferidos) |
|---|---|
| Company | id, name, email, phone, document (CNPJ/CPF), planId, status, dueDate, recurrence, lastLogin, folderSize, settings |
| Plan | id, name, users, connections, queues, value, recurrence, trial, trialDays, isPublic, useCampaigns, useSchedules, useInternalChat, useExternalApi, useKanban, useOpenAi, useIntegrations, useFacebook, useInstagram, useWhatsapp |
| User | id, name, email, passwordHash, profile, super, companyId, whatsappId, startWork, endWork, farewellMessage, allTicket, allowGroup, allHistoric, allUserChat, userClosePendingTicket, showDashboard, allowRealTime, allowConnections, showContacts, showCampaign, showFlow, defaultTheme, defaultMenu, profileImage, online |
| Whatsapp (Conexão) | id, name, channel (whatsapp/whatsapp_oficial/facebook/instagram/telegram), status, qrcode, session, number, isDefault, greetingMessage, complationMessage, outOfHoursMessage, ratingMessage, token, promptId, integrationId, flowIdWelcome, flowIdInactiveTime, expiresTicket, expiresInactiveMessage, timeSendQueue, sendIdQueue, schedules (JSON), importOldMessages, collectiveVacation*, phone_number_id, waba_id, business_id, send_token |
| Queue (Fila) | id, name, color, orderQueue, greetingMessage, outOfHoursMessage, schedules (JSON), integrationId, promptId, fileListId, closeTicket, ativarRoteador, tempoRoteador |
| QueueOption (Chatbot) | id, queueId, parentId, title, option, message, optionType, forwardQueueId, exitChatbot |
| UserQueue / WhatsappQueue | tabelas de associação N:N |
| Ticket | id, uuid, status (open/pending/closed/group/nps/lgpd), contactId, userId, queueId, whatsappId, companyId, isGroup, unreadMessages, lastMessage, chatbot, flowWebhook, lastFlowId, dataWebhook, integrationId, typebotStatus, amountUsedBotQueues, crm/valor de venda, finalizationReasonId, createdAt, closedAt |
| TicketTraking | ticketId, startedAt, queuedAt, finishedAt, ratingAt, rated, userId (métricas de tempo) |
| TicketLog | ticketId, userId, type, createdAt |
| Message | id (wid), ticketId, contactId, body, mediaUrl, mediaType, fromMe, read, ack, quotedMsgId, isDeleted, isEdited, reactions, dataJson, remoteJid, participant |
| Contact | id, name, number, email, profilePicUrl, isGroup, birthday, acceptAudioMessage, active, disableBot, lgpdAcceptedAt, channel, extraInfo[], carteira (usuário responsável) |
| ContactCustomField | contactId, name, value |
| Tag / TicketTag / ContactTag | id, name, color, kanban (bool), timeLane, nextLaneId, greetingMessageLane, rollbackLaneId |
| QuickMessage | id, shortcode, message, mediaPath, mediaName, geral (global), userId, visao |
| Schedule | id, body, sendAt, sentAt, contactId, ticketId, userId, whatsappId, mediaPath, status, intervalo/recorrência |
| Campaign | id, name, status, message1..5, confirmationMessage1..5, confirmation, contactListId, tagListId, whatsappId, scheduledAt, completedAt, mediaPath, recurrence (tipo, intervalo, fim), fileListId |
| CampaignShipping | campaignId, contactId, number, message, deliveredAt, confirmedAt |
| CampaignSetting | key, value (messageInterval, longerIntervalAfter, greaterInterval, variables) |
| ContactList / ContactListItem | id, name; itens: name, number, email, isWhatsappValid |
| FlowBuilder | id, name, active, flow (JSON nodes/edges), companyId, userId |
| FlowCampaign | id, name, phrase, flowId, whatsappId, status |
| QueueIntegration | id, type, name, projectName, jsonContent, language, urlN8N, typebotSlug, typebotExpires, typebotKeywordFinish, typebotKeywordRestart, typebotRestartMessage, typebotUnknownMessage, typebotDelayMessage |
| Prompt (Talk.Ai) | id, name, prompt, apiKey, model, maxTokens, temperature, maxMessages, queueId, voice, voiceKey, voiceRegion |
| Files / FilesOptions | lista de arquivos: id, name, message; opções: name, path, mediaType |
| CompanyFile | arquivos da empresa com cota |
| Chat / ChatUser / ChatMessage | chat interno: título, participantes, mensagens, leitura |
| Announcement | title, text, mediaPath, priority, status, targetUsers, views |
| Setting / CompanySettings | key/value por empresa (ver §6.7) |
| TicketFinalizationReason | id, name, companyId |
| Invoice / Subscription | id, companyId, value, dueDate, status (open/paid/overdue/refunded), paymentLink, gateway |
| CallHistory | id, whatsappId, contactId, userId, direction, status, duration |
| ErpIntegration / ErpAiConfig | tipo de ERP, credenciais, fluxo gerado; config de IA do ERP |
| Floup | id, name, steps (mensagens com atraso), active, contatos ativos |
| Task / ContactTask | id, text, done, contactId, userId, dueDate |

> Os campos marcados como inferidos seguem o schema do Whaticket SaaS e o que aparece nos formulários; valide-os ao implementar.

## 10. Roteiro sugerido para reimplementação

1. **Base:** clonar um Whaticket SaaS open-source (backend Node/TS + Sequelize/Postgres + Redis/Bull; frontend React/MUI). Ele já cobre cerca de 70% das rotas acima.
2. **Multi-tenant + planos + financeiro:** Company, Plan, Invoice, integração Asaas/MercadoPago/Efí/Stripe e bloqueio por vencimento (`/financeiro-aberto`).
3. **Canais:** Baileys (QR + pairing code + importação de histórico), Cloud API oficial (templates, `/whatsapp/:id/create-template`, sync), Facebook/Instagram (Graph), Telegram.
4. **Atendimento:** tickets, filas, chatbot de opções, transferências, NPS, LGPD, horários de expediente, inatividade, motivos de finalização.
5. **Automação:** Flow Builder (React Flow), gatilhos por frase, integrações (Typebot, n8n, Dialogflow, Webhook, OpenAI/Gemini) e Floup.
6. **Marketing:** campanhas com recorrência, listas de contatos, agendamentos e aniversários.
7. **CRM:** Kanban por tags, carteiras, tarefas e relatório de vendas.
8. **IA:** Talk.Ai por fila, base de conhecimento (URL/arquivo), transcrição de áudio, ERP-AI.
9. **Extras:** chat interno, informativos, histórico de chamadas, whitelabel, Web Push, métricas de saúde da conexão.

## 11. Telas observadas (estrutura real da interface)

Levantamento feito com o usuário autenticado (perfil admin da empresa), navegando dentro do SPA. Para cada tela: título, botões, colunas de tabela e campos/filtros. Nomes de pessoas e dados de clientes foram omitidos.

| Rota | Título / abas | Botões / ações | Colunas da tabela | Campos / filtros |
|---|---|---|---|---|
| `/` | Dashboard — "Visão geral do desempenho e atividades do sistema" | Exportar Relatório, Ver análise detalhada | — | Cards: Atendimentos Ativos, Aguardando, Finalizados, Novos Contatos (cada um com % vs. semana anterior); gráfico "Volume de Conversas – últimos 7 dias"; gráfico "Tickets por Fila" |
| `/tickets` | Conversas — abas Atendendo / Aguardando / Grupos (com contador) | + (novo ticket), ocultar, ordenar, Abertos, Resolvidos, Enviados, seletor Filas | — (lista em cards) | Buscar atendimento e mensagens; toggle de busca em mensagens; filtro avançado |
| `/connections` | Conexões (contador) — "Gerencie suas conexões WhatsApp, Facebook, Instagram e Telegram" | Transferir Tickets, Reiniciar Conexões, Chamar Suporte, + Nova Conexão, desconectar | — (cards) | Card: nome, número com bandeira, status, Enviadas, Recebidas, Health Score (%), Latência (ms), Última Sinc. |
| `/queues` | Filas & Chatbot (contador) | Adicionar fila, editar, excluir | ID, Nome, Cor, Ordenação da fila (bot), Mensagem de saudação, Ações | — |
| `/settings` | Configurações — abas OPÇÕES / MENSAGENS / MOTIVOS | — (selects salvam ao alterar) | — | ver §6.7 |
| `/users` | Usuários | Adicionar usuário, Gerar Chats Existentes | ID, Status, Avatar, Nome, Email, Perfil, Início de trabalho, Fim de trabalho, Ações | Pesquisar |
| `/tags` | Tags | Importar Labels (do WhatsApp), + Nova Tag | Nome, Cor, Contatos, Ações | Pesquisar, itens/página |
| `/quick-messages` | Respostas Rápidas | + Adicionar | Shortcode, Mensagem, Mídia, Status, Ações | Pesquisar |
| `/schedules` | Agendamentos (calendário) | + Novo Agendamento, Hoje, Anterior, Próximo, visões Mês / Semana / Dia / Agenda | Dias da semana (calendário mensal) | Pesquisar |
| `/contacts` | Contatos | Exportar, Importar CSV, + Novo Contato, Filtros, Abrir conversa, paginação | ID, Contato, WhatsApp, Email, Tags, Status, Carteira, Ações | Buscar por nome, telefone ou email |
| `/Kanban` | Kanban / Funil (CRM) | Filtros, Funil, + Novo Lead, Filtros CRM, Adicionar lead, Opções | Colunas por atendente/lane, com "Valor Total R$" | Card: contato, "Atribuir valor", atendente, horário |
| `/TagsKanban` | Lanes do Kanban | Nova Lane, Voltar para o Kanban, Carregar Mais | Nome, Tickets, Ações | Pesquisar, itens/página |
| `/tasks` | Tarefas | Nova Tarefa, Pendentes | — | Status, Usuário, Buscar tarefas |
| `/campaigns` | Campanhas | Nova Campanha, paginação | Nome, Status, Recorrência, Lista de Contatos, Conexão, Agendamento, Próxima Execução, Concluída, Ações | Pesquisa, Status, Recorrência |
| `/campaigns-config` | Intervalos | Salvar | — | Intervalo randômico de disparo (ex.: 20 s), Intervalo maior após (ex.: 20 mensagens), Intervalo de disparo maior (ex.: 60 s) |
| `/contact-lists` | Listas de contatos | Contatos salvos (criar lista a partir dos contatos), Nova Lista | Nome, Contatos, Ações | Pesquisar |
| `/phrase-lists` | Campanhas de frase (gatilho de fluxo) | Nova Campanha | — | — |
| `/flowbuilders` | Fluxos de Conversa (contador) | Importar (.zip), + Novo Fluxo, + Criar Primeiro Fluxo | — (cards) | Buscar fluxos |
| `/plugins/floup` | Follow UP — Templates de Fluxo | Novo Template | — | — |
| `/reports` | Relatório de Atendimentos | Exportar, Gerar Relatório, Limpar filtros, Exportar para Excel, Aplicar Filtro | Ticket, Conexão, Cliente, Usuário, Fila, Carteira, Status, Últ. mensagem, Data abertura, Data fechamento, Tempo de atendimento, NPS, Valor da venda, Motivo da não venda, Resumo do atendimento, Finalizado com venda, Ações | Contato, Conexão, Status, Usuários, Filas, Nota (0 a 10), Data inicial, Data final, Apenas avaliados, Resultados por página |
| `/relatorio-vendas` | Relatório de Vendas | Gerar Relatório, Exportar Excel | — | Data inicial, Data final, Atendente |
| `/wallets` | Carteiras | — | Contato, Usuário, Fila, Telefone, Email, Ações | Buscar contatos, Filtrar por usuário |
| `/company-files` | Arquivos da empresa | Adicionar link, Enviar arquivo | Nome, Categoria, Tamanho, Enviado por, Ações | Buscar por nome |
| `/files` | Lista de arquivos | Adicionar | Nome, Ação | Pesquisar |
| `/birthday-settings` | Configurações de Aniversário | Salvar, Testar Mensagem | — | Mensagem de aniversário para usuários, Mensagem de aniversário para contatos, Horário de envio, Conexão WhatsApp para envio |
| `/helps` | Ajuda — abas Todos / Vídeos / PDFs | Assistir | — | Buscar ajuda |
| `/financeiro` | Financeiro (com indicador de Armazenamento) | Pagar, Sair da conta | Detalhes, Plano, Valor, Vencimento, Status, Ações | — |
| `/chats` | Chat interno — abas Chats / Grupos | Criar Grupo, Criar novo chat | — (lista de conversas por usuário) | Procurar chat |
| `/erp-integrations` | Integração ERP | Nova Integração | Nome, Empresa ERP, Agente, Status, Ações | — |
| `/erp-ai` | ERP AI | Configurar | — | — |
| `/template-manager` | Templates (API Oficial) | Sync, Criar Template | — | Conexão, Buscar |
| `/call-historicals` | Histórico de Chamadas | — | Nome, Telefone, Atendente, Data, Hora, Direção, Status, Duração, Tipo, Gravação, Ações | Pesquisar por nome ou telefone |
| `/moments` | Painel em tempo real | Atualizar | — (cards por atendente) | — |

**Rotas que redirecionaram** (bloqueadas por plano ou exclusivas do super admin nesta conta): `/messages-api`, `/announcements`, `/prompts` (Talk.Ai), `/queue-integration`, `/companies` → Dashboard; `/allConnections` → Tickets. A estrutura delas está nas seções 6 e 12 (extraída do bundle).

**Comportamento observado:** navegar rápido com recarga completa da página ativa o rate limit ("Muitas requisições. Tente novamente em instantes.") e força logout. A navegação interna do SPA não ativou o limite.

## 12. Apêndice A — Textos da interface (pt-BR)

Chaves i18n completas, úteis para replicar telas, formulários, mensagens de erro do backend (`backendErrors.*`) e toasts.

### signup
| chave | texto |
|---|---|
| `title` | Cadastre-se |
| `toasts.success` | Usuário criado com sucesso! Faça seu login!!!. |
| `toasts.disabled` | Cadastro de usuários está desabilitado no momento. Por favor, tente novamente mais tarde. |
| `toasts.fail` | Erro ao criar usuário. Verifique os dados informados. |
| `form.name` | Nome |
| `form.email` | Email |
| `form.password` | Senha |
| `form.company` | Nome da Organização |
| `form.phone` | Whatsapp (DDD + NÚMERO) |
| `buttons.submit` | Cadastrar |
| `buttons.login` | Já tem uma conta? Entre! |

### ticketInfo
| chave | texto |
|---|---|
| `copyPhone` | Copiar telefone |
| `quickMessages` | Respostas rápidas |
| `phonecopied` | Telefone copiado para área de transferência! |
| `noPhone` | Nenhum telefone disponível para copiar |
| `copyError` | Erro ao copiar telefone |

### login
| chave | texto |
|---|---|
| `title` | Login |
| `welcome` | Bem-vindo de volta |
| `loginInstruction` | Entre com seus dados para acessar sua conta |
| `form.email` | Email |
| `form.password` | Senha |
| `form.button` | Acessar |
| `buttons.submit` | Entrar |
| `buttons.register` | Não tem um conta? Cadastre-se! |

### companies
| chave | texto |
|---|---|
| `title` | Cadastrar Empresa |
| `form.name` | Nome da Empresa |
| `form.plan` | Plano |
| `form.token` | Token |
| `form.submit` | Cadastrar |
| `form.success` | Empresa criada com sucesso! |

### auth
| chave | texto |
|---|---|
| `toasts.success` | Login efetuado com sucesso! |
| `dueDate.expiration` | Sua assinatura expira em |
| `dueDate.days` | dias! |
| `dueDate.day` | dia! |
| `dueDate.expirationToday` | Sua assinatura expira hoje! |
| `token` | Token |

### dashboard
| chave | texto |
|---|---|
| `filters` | Filtros |
| `filter` | FILTRAR  |
| `tabs.indicators` | Indicadores |
| `tabs.assessments` | NPS |
| `tabs.attendants` | Atendentes |
| `charts.perDay.title` | Atendimentos hoje:  |
| `cards.inAttendance` | Em Atendimento |
| `cards.waiting` | Aguardando |
| `cards.activeAttendants` | Atendentes Ativos |
| `cards.finalized` | Finalizados |
| `cards.newContacts` | Novos Contatos |
| `cards.totalReceivedMessages` | Mensagens Recebidas |
| `cards.totalSentMessages` | Mensagens Enviadas |
| `cards.averageServiceTime` | T.M. de Atendimento |
| `cards.averageWaitingTime` | T.M. de Espera |
| `cards.status` | Status (Atual) |
| `cards.activeTickets` | Tickets Ativos |
| `cards.passiveTickets` | Tickets Passivos |
| `cards.groups` | Grupos |
| `users.name` | Nome |
| `users.numberAppointments` | Quantidade de Atendimentos |
| `users.statusNow` | Atual |
| `users.totalCallsUser` | Total de atendimentos por usuario |
| `users.totalAttendances` | Total de atendimentos |
| `date.initialDate` | Data Inicial |
| `date.finalDate` | Data Final |
| `licence.available` | Disponível até |
| `assessments.totalCalls` | Total de Atendimentos |
| `assessments.callsWaitRating` | Atendimentos aguardando avaliação |
| `assessments.callsWithoutRating` | Atendimentos sem avaliação |
| `assessments.ratedCalls` | Atendimentos avaliados |
| `assessments.evaluationIndex` | Índice de avaliação |
| `assessments.score` | Pontuação |
| `assessments.prosecutors` | Promotores |
| `assessments.neutral` | Neutros |
| `assessments.detractors` | Detratores |

### reports
| chave | texto |
|---|---|
| `title` | Relatórios de Atendimentos |
| `startDate` | Data Inicial |
| `endDate` | Data final |
| `table.id` | Ticket |
| `table.user` | Usuário |
| `table.dateOpen` | Data Abertura |
| `table.dateClose` | Data Fechamento |
| `table.NPS` | NPS |
| `table.status` | Status |
| `table.whatsapp` | Conexão |
| `table.queue` | Fila |
| `table.actions` | Ações |
| `table.lastMessage` | Últ. Mensagem |
| `table.contact` | Cliente |
| `table.supportTime` | Tempo de Atendimento |
| `table.resumoAtendimento` | Resumo do Atendimento |
| `buttons.filter` | Aplicar Filtro |
| `buttons.onlyRated` | Apenas Avaliados |
| `searchPlaceholder` | Pesquisar... |

### todo
| chave | texto |
|---|---|
| `newTask` | Nova Tarefa |
| `add` | Adicionar |
| `task` | Tarefas |

### contactImportWpModal
| chave | texto |
|---|---|
| `title` | Exportar Contatos para o Excel |
| `buttons.downloadModel` | Download modelo do excel para importação |
| `buttons.closed` | Fechar |
| `buttons.import` | Selecione o arquivo do excel para importar Contatos |

### connections
| chave | texto |
|---|---|
| `title` | Conexões |
| `waitConnection` | Aguarde... Suas conexões serão reiniciadas! |
| `newConnection` | Nova Conexão |
| `restartConnections` | Reiniciar Conexões |
| `callSupport` | Chamar Suporte |
| `connectYourServiceChannelsToReceiveMessagesAndStartConversationsWithYourCustomers` |  Conecte seus canais de atendimento para receber mensagens e iniciar conversas com seus clientes. |
| `client` | Cliente |
| `connectedConnections` |  Conexões conectadas  |
| `disconnectedConnections` | Conexões desconectadas  |
| `totalConnections` |  Total de Conexões |
| `total` | Total |
| `connections` | Conexões de: |
| `toasts.deleted` | Conexão excluída com sucesso! |
| `toasts.closedimported` | Estamos fechando os tickets importados, por favor aguarde uns instantes |
| `confirmationModal.closedImportedTitle` | Fechar tickets importados |
| `confirmationModal.closedImportedMessage` | Se você confirmar todos os tickets importados serão fechados |
| `confirmationModal.deleteTitle` | Deletar |
| `confirmationModal.deleteMessage` | Você tem certeza? Essa ação não pode ser revertida. |
| `confirmationModal.disconnectTitle` | Desconectar |
| `confirmationModal.disconnectMessage` | Tem certeza? Você precisará ler o QR Code novamente. |
| `buttons.add` | Adicionar Conexão |
| `buttons.disconnect` | desconectar |
| `buttons.tryAgain` | Tentar novamente |
| `buttons.qrcode` | QR CODE |
| `buttons.newQr` | Novo QR CODE |
| `buttons.closedImported` | Fechar todos os tickets Importados |
| `buttons.preparing` | Preparando mensagens para importação |
| `buttons.importing` | Importando Mensagens do WhatsApp |
| `buttons.processed` | Processado |
| `buttons.in` | de |
| `buttons.connecting` | Conectando |
| `typography.processed` | Processado |
| `typography.in` | de |
| `typography.date` | Data da mensagem |
| `toolTips.disconnected.title` | Falha ao iniciar sessão do WhatsApp |
| `toolTips.disconnected.content` | Certifique-se de que seu celular esteja conectado à internet e tente novamente, ou solicite um novo QR Code |
| `toolTips.qrcode.title` | Esperando leitura do QR Code |
| `toolTips.qrcode.content` | Clique no botão 'QR CODE' e leia o QR Code com o seu celular para iniciar a sessão |
| `toolTips.connected.title` | Conexão estabelecida! |
| `toolTips.timeout.title` | A conexão com o celular foi perdida |
| `toolTips.timeout.content` | Certifique-se de que seu celular esteja conectado à internet e o WhatsApp esteja aberto, ou clique no botão 'Desconectar' para obter um novo QR Code |
| `table.name` | Nome |
| `table.status` | Status |
| `table.lastUpdate` | Última atualização |
| `table.default` | Padrão |
| `table.actions` | Ações |
| `table.session` | Sessão |
| `table.number` | Número do Whatsapp |
| `table.color` | Cor |
| `table.receiveComments` | Receber Comentários |
| `receiveComments.enabled` | Recebimento de comentários habilitado |
| `receiveComments.disabled` | Recebimento de comentários desabilitado |
| `receiveComments.tooltip.enabled` | Comentários estão sendo recebidos. Clique para desabilitar. |
| `receiveComments.tooltip.disabled` | Comentários não estão sendo recebidos. Clique para habilitar. |

### showTicketOpenModal
| chave | texto |
|---|---|
| `title.header` | Atendimento Existente |
| `form.message` | Este contato já está em atendimento: |
| `form.user` | Atendente |
| `form.queue` | Fila |
| `form.messageWait` | Este contato já está aguardando atendimento. Veja na aba Aguardando! |

### showTicketLogModal
| chave | texto |
|---|---|
| `title.header` | Logs |
| `options.create` | Ticket criado. |
| `options.chatBot` | ChatBot iniciado. |
| `options.queue` |  - Fila definida. |
| `options.open` |  iniciou o atendimento. |
| `options.access` | acessou o ticket. |
| `options.transfered` | transferiu o ticket. |
| `options.receivedTransfer` | recebeu o ticket transferido. |
| `options.pending` | devolveu a fila. |
| `options.closed` | fechou o ticket |
| `options.reopen` | reabriu o ticket |
| `options.redirect` | - redirecionado |
| `options.clientClosed` | Cliente fechou o ticket |

### whatsappModal
| chave | texto |
|---|---|
| `title.add` | Adicionar Conexão |
| `title.edit` | Editar Conexão |
| `tabs.general` | Geral |
| `tabs.messages` | Mensagens |
| `tabs.assessments` | NPS |
| `tabs.integrations` | Integrações |
| `tabs.schedules` | Horário de expediente |
| `form.importOldMessagesEnable` | Importar mensagens do aparelho |
| `form.importOldMessages` | Data de inicio da importação |
| `form.importRecentMessages` | Data de termino da importação |
| `form.importOldMessagesGroups` | Importar mensagens de grupo |
| `form.closedTicketsPostImported` | Encerrar tickets após importação |
| `form.name` | Nome |
| `form.queueRedirection` | Redirecionamento de Fila |
| `form.queueRedirectionDesc` | Selecione uma fila para os contatos que não possuem fila serem redirecionados |
| `form.default` | Padrão |
| `form.group` | Permitir grupos |
| `form.timeSendQueue` | Tempo em minutos para redirecionar para fila |
| `form.importAlert` | ATENÇÃO: Ao salvar, sua conexão será encerrada, será necessário ler novamente o QR Code para importar as mensagens |
| `form.groupAsTicket` | Tratar grupos como ticket |
| `form.timeCreateNewTicket` | Criar novo ticket em x minutos |
| `form.maxUseBotQueues` | Enviar bot x vezes |
| `form.maxUseInactiveTime` | Enviar flow de inatividade x vezes |
| `form.timeUseBotQueues` | Enviar bot em x minutos |
| `form.timeToReturnQueue` | Tempo para retornar a fila em minutos |
| `form.timeAwaitActiveFlow` | Tempo para aguardar ativação do fluxo |
| `form.expiresTicket` | Encerrar chats abertos após x minutos |
| `form.expiresTicketNPS` | Encerrar chats aguardando avaliação após x minutos |
| `form.maxUseBotQueuesNPS` | Quantidade máxima de vezes que a avaliaçao vai ser enviada |
| `form.closeLastMessageOptions1` | Do atendente/Cliente |
| `form.closeLastMessageOptions2` | Do atendente |
| `form.outOfHoursMessage` | Mensagem de fora de expediente |
| `form.greetingMessage` | Mensagem de saudação |
| `form.complationMessage` | Mensagem de conclusão |
| `form.lgpdLinkPrivacy` | Link para política de privacidade |
| `form.lgpdMessage` | Mensagem de saudaçao LGPD |
| `form.lgpdDeletedMessages` | Ofuscar mensagem apagada pelo contato |
| `form.lgpdSendMessage` | Sempre solicitar confirmação do contato |
| `form.ratingMessage` | Mensagem de avaliaçao - Escala deve ser de 0 a 10 |
| `form.token` | Token para integração externa |
| `form.sendIdQueue` | Fila |
| `form.inactiveMessage` | Mensagem de inatividade |
| `form.timeInactiveMessage` | Tempo em minutos para envio do aviso de inatividade |
| `form.flowInactiveTime` | Tempo em minutos para envio do flow de inatividade |
| `form.whenExpiresTicket` | Encerrar chats abertos quando última mensagem for |
| `form.expiresInactiveMessage` | Mensagem de encerramento por inatividade |
| `form.prompt` | Prompt |
| `form.collectiveVacationEnd` | Data final |
| `form.collectiveVacationStart` | Data inicial |
| `form.collectiveVacationMessage` | Mensagem de férias coletivas |
| `form.queueIdImportMessages` | Fila para importar as mensagens |
| `form.isOficial` | Oficial |
| `form.phone_number_id` | ID Número de telefone |
| `form.waba_id` | Waba ID |
| `form.send_token` | Token de envio |
| `form.business_id` | ID do negócio |
| `form.phone_number` | Número de telefone |
| `form.triggerIntegrationOnClose` | Disparar Integração ao Encerrar Ticket |
| `form.enableIntegration` | Habilitar Integração |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `menuItem.enabled` | Habilitado |
| `menuItem.disabled` | Desabilitado |
| `menuItem.minutes` | minutos |
| `success` | Conexão salvo com sucesso. |
| `errorSendQueue` | Foi informado tempo para redirecionar fila, porém não foi selecionada fila para redirecionar. Os dois campos precisam estar preenchidos |
| `errorExpiresNPS` | É obrigado informar um tempo para avaliação quando se utiliza o NPS. |
| `errorRatingMessage` | É obrigado informar uma mensagem de avaliação quando se utiliza o NPS. |

### qrCode
| chave | texto |
|---|---|
| `message` | Leia o QrCode para iniciar a sessão |

### contacts
| chave | texto |
|---|---|
| `title` | Contatos |
| `toasts.deleted` | Contato excluído com sucesso! |
| `searchPlaceholder` | Pesquisar... |
| `conversationFlows` |  Fluxos de Conversa |
| `addFlow` | Adicionar Fluxo |
| `editFlow` | Editar Fluxo  |
| `confirmationModal.deleteTitle` | Deletar  |
| `confirmationModal.importTitlte` | Importar contatos |
| `confirmationModal.exportContact` | Exportar contatos |
| `confirmationModal.deleteMessage` | Tem certeza que deseja deletar este contato? Todos os atendimentos relacionados serão perdidos. |
| `confirmationModal.blockContact` | Tem certeza que deseja bloquear este contato? |
| `confirmationModal.unblockContact` | Tem certeza que deseja desbloquear este contato? |
| `confirmationModal.importMessage` | Deseja importar todos os contatos do telefone? |
| `confirmationModal.importChat` | Importar Conversas |
| `confirmationModal.wantImport` | Deseja importar todas as conversas do telefone? |
| `buttons.import` | Importar Contatos |
| `buttons.add` | Adicionar Contato |
| `buttons.export` | Exportar Contato |
| `loading` | Carregando... |
| `loadMore` | Carregar Mais |
| `table.name` | Nome |
| `table.whatsapp` | Conexão |
| `table.email` | Email |
| `table.actions` | Ações |
| `table.lastMessage` | Última Mensagem |
| `table.wallet` | Carteira |
| `menu.importYourPhone` | Importar do aparelho padrão |
| `menu.importToExcel` | Importar / Exportar do Excel |
| `menu.importexport` | IMPORTAR / EXPORTAR |

### forwardMessage
| chave | texto |
|---|---|
| `text` | Encaminhada |

### forwardMessageModal
| chave | texto |
|---|---|
| `title` | Encaminhar mensagem |
| `buttons.ok` | Encaminhar |

### promptModal
| chave | texto |
|---|---|
| `form.name` | Nome |
| `form.prompt` | Prompt |
| `form.voice` | Voz |
| `form.max_tokens` | Máximo de Tokens na resposta |
| `form.temperature` | Temperatura |
| `form.apikey` | API Key |
| `form.max_messages` | Máximo de mensagens no Histórico |
| `form.voiceKey` | Chave da API de Voz |
| `form.voiceRegion` | Região de Voz |
| `success` | Prompt salvo com sucesso! |
| `title.add` | Adicionar Prompt |
| `title.edit` | Editar Prompt |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |

### prompts
| chave | texto |
|---|---|
| `title` | Prompts |
| `table.name` | Nome |
| `table.queue` | Setor/Fila |
| `table.max_tokens` | Máximo Tokens Resposta |
| `table.actions` | Ações |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Você tem certeza? Essa ação não pode ser revertida! |
| `buttons.add` | Adicionar Prompt |

### contactModal
| chave | texto |
|---|---|
| `title.add` | Adicionar contato |
| `title.edit` | Editar contato |
| `form.mainInfo` | Dados do contato |
| `form.extraInfo` | Informações adicionais |
| `form.name` | Nome |
| `form.number` | Número do Whatsapp |
| `form.email` | Email |
| `form.extraName` | Nome do campo |
| `form.extraValue` | Valor |
| `form.chatBotContact` | Desabilitar chatbot |
| `form.termsLGDP` | Termos LGPD aceito em: |
| `form.whatsapp` | Conexão Origem:  |
| `form.assignWallet` | Carteira de Cliente |
| `buttons.addExtraInfo` | Adicionar informação |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `success` | Contato salvo com sucesso. |
| `walletLinked` | Contato vinculado à sua carteira com sucesso! |
| `walletError` | Usuário não possui filas associadas |
| `saveFirst` | Contato deve ser salvo primeiro |

### wallets
| chave | texto |
|---|---|
| `title` | Carteiras de Contatos |
| `searchPlaceholder` | Buscar contatos... |
| `filterByUser` | Filtrar por Usuário |
| `allUsers` | Todos os usuários |
| `contact` | Contato |
| `user` | Usuário |
| `queue` | Fila |
| `phone` | Telefone |
| `email` | Email |
| `actions` | Ações |
| `editWallet` | Editar Carteira |
| `selectUser` | Selecionar Usuário |
| `selectQueue` | Selecionar Fila |
| `selectUserAndQueue` | Selecione um usuário e uma fila |
| `cancel` | Cancelar |
| `save` | Salvar |
| `confirmDeleteTitle` | Confirmar Exclusão |
| `confirmDeleteMessage` | Tem certeza que deseja remover este contato da carteira? |
| `deleteSuccess` | Contato removido da carteira com sucesso! |
| `updateSuccess` | Carteira atualizada com sucesso! |
| `wallet` | Carteira |

### queueModal
| chave | texto |
|---|---|
| `title.queueData` | Dados da fila |
| `title.text` | Horários de atendimento |
| `title.add` | Adicionar fila |
| `title.edit` | Editar fila |
| `title.confirmationDelete` | Tem certeza? Todas as opções de integrações serão deletadas. |
| `form.name` | Nome |
| `form.color` | Cor |
| `form.orderQueue` | Ordem da fila (Bot) |
| `form.rotate` | Rodízio |
| `form.timeRotate` | Tempo de Rodízio |
| `form.typeRandomMode` | Tipo de rodízio |
| `form.greetingMessage` | Mensagem de saudação |
| `form.complationMessage` | Mensagem de conclusão |
| `form.outOfHoursMessage` | Mensagem de fora de expediente |
| `form.token` | Token |
| `form.integrationId` | Integração |
| `form.fileListId` | Lista de arquivos |
| `form.closeTicket` | Fechar ticket |
| `form.randomizeImmediate` | Randomizar Automaticamente (Imediato) |
| `form.queueType` | Tipo de menu |
| `form.message` | Mensagem de retorno |
| `form.queue` | Fila para transferência |
| `form.integration` | Integração |
| `form.file` | Lista de arquivos |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `bot.title` | Opções |
| `bot.toolTipTitle` | Adicione opções para construir um chatbot |
| `bot.toolTip` | Se houver apenas uma opção, ela será escolhida automaticamente, fazendo com que o bot responda com a mensagem da opção e siga adiante |
| `bot.selectOption` | Selecione uma opção |
| `bot.text` | Texto |
| `bot.attendent` | Atendente |
| `bot.queue` | Fila |
| `bot.integration` | Integração |
| `bot.file` | Arquivo |
| `bot.toolTipMessageTitle` | A mensagem é obrigatória para seguir ao próximo nível |
| `bot.toolTipMessageContent` | A mensagem é obrigatória para seguir ao próximo nível |
| `bot.selectUser` | Selecione um Usuário |
| `bot.selectQueue` | Selecione uma Fila |
| `bot.selectIntegration` | Selecione uma Integração |
| `bot.addOptions` | Adicionar opções |
| `serviceHours.dayWeek` | Dia da semana |
| `serviceHours.startTimeA` | Hora Inicial - Turno A |
| `serviceHours.endTimeA` | Hora Final - Turno A |
| `serviceHours.startTimeB` | Hora Inicial - Turno B |
| `serviceHours.endTimeB` | Hora Final - Turno B |
| `serviceHours.monday` | Segunda-feira |
| `serviceHours.tuesday` | Terça-feira |
| `serviceHours.wednesday` | Quarta-feira |
| `serviceHours.thursday` | Quinta-feira |
| `serviceHours.friday` | Sexta-feira |
| `serviceHours.saturday` | Sábado |
| `serviceHours.sunday` | Domingo |

### queueIntegrationModal
| chave | texto |
|---|---|
| `title.add` | Adicionar projeto |
| `title.edit` | Editar projeto |
| `form.id` | ID |
| `form.type` | Tipo |
| `form.name` | Nome |
| `form.projectName` | Nome do Projeto |
| `form.language` | Linguagem |
| `form.jsonContent` | JsonContent |
| `form.flow` | Fluxo |
| `form.urlN8N` | URL |
| `form.typebotSlug` | Typebot - Slug |
| `form.typebotExpires` | Tempo em minutos para expirar uma conversa |
| `form.typebotKeywordFinish` | Palavra para finalizar o ticket |
| `form.typebotKeywordRestart` | Palavra para reiniciar o fluxo |
| `form.typebotRestartMessage` | Mensagem ao reiniciar a conversa |
| `form.typebotUnknownMessage` | Mensagem de opção inválida |
| `form.typebotDelayMessage` | Intervalo (ms) entre mensagens |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `buttons.test` | Testar Bot |
| `messages.testSuccess` | Integração testada com sucesso! |
| `messages.addSuccess` | Integração adicionada com sucesso. |
| `messages.editSuccess` | Integração editada com sucesso. |

### userModal
| chave | texto |
|---|---|
| `warning` | Para fazer a importação das mensagens é necessário ler o qrCode novamente !!! |
| `title.add` | Adicionar usuário |
| `title.edit` | Editar usuário |
| `title.updateImage` | Atualizar imagem |
| `title.removeImage` | Excluir imagem |
| `form.name` | Nome |
| `form.email` | Email |
| `form.password` | Senha |
| `form.farewellMessage` | Mensagem de despedida |
| `form.profile` | Perfil |
| `form.startWork` | Inicio de trabalho |
| `form.endWork` | Fim de trabalho |
| `form.whatsapp` | Conexão Padrão |
| `form.allTicketEnable` | Habilitado |
| `form.allTicketDisable` | Desabilitado |
| `form.allTicket` | Visualizar chamados sem fila |
| `form.allowGroup` | Permitir Grupos |
| `form.defaultMenuOpen` | Aberto |
| `form.defaultMenuClosed` | Fechado |
| `form.defaultMenu` | Menu padrão |
| `form.defaultTheme` | Tema Padrão |
| `form.defaultThemeDark` | Escuro |
| `form.defaultThemeLight` | Claro |
| `form.allHistoric` | Ver conversas de outras filas |
| `form.allHistoricEnabled` | Habilitado |
| `form.allHistoricDisabled` | Desabilitado |
| `form.allUserChat` | Ver conversas de outros usuários |
| `form.userClosePendingTicket` | Permitir fechar tickets pendentes |
| `form.allowSeeMessagesInPendingTickets` | Permitir ver tickets pendentes |
| `form.showReturnQueueButton` | Mostrar botão de devolver para fila |
| `form.showTransferTicketButton` | Mostrar botão de transferir ticket |
| `form.showDashboard` | Ver Dashboard |
| `form.allowRealTime` | Ver Painel de Atendimentos |
| `form.allowConnections` | Permitir ações nas conexões |
| `form.showContacts` | Ver contatos |
| `form.showCampaign` | Ver campanhas |
| `form.showFlow` | Ver automações |
| `tabs.general` | Geral |
| `tabs.permissions` | Permissões |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `buttons.addImage` | Adicionar Imagem |
| `buttons.editImage` | Editar Imagem |
| `success` | Usuário salvo com sucesso. |

### companyModal
| chave | texto |
|---|---|
| `title.add` | Adicionar empresa |
| `title.edit` | Editar empresa |
| `form.name` | Nome |
| `form.email` | Email |
| `form.passwordDefault` | Senha |
| `form.numberAttendants` | Usuários |
| `form.numberConections` | Conexões |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `success` | Empresa salvo com sucesso. |

### scheduleModal
| chave | texto |
|---|---|
| `title.add` | Novo Agendamento |
| `title.edit` | Editar Agendamento |
| `title.message` | Mensagem |
| `form.body` | Mensagem |
| `form.contact` | Contato |
| `form.sendAt` | Data de Agendamento |
| `form.sentAt` | Data de Envio |
| `form.assinar` | Enviar Assinatura |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `buttons.addSchedule` | Adicionar agendamento |
| `success` | Agendamento salvo com sucesso. |

### tagModal
| chave | texto |
|---|---|
| `title.add` | Nova Tag |
| `title.edit` | Editar Tag |
| `title.addKanban` | Nova Lane |
| `title.editKanban` | Editar Lane |
| `form.name` | Nome |
| `form.color` | Cor |
| `form.timeLane` | Tempo em minutos para redirecionar para lane |
| `form.nextLaneId` | Lane |
| `form.greetingMessageLane` | Mensagem de saudação da lane |
| `form.mediaFiles` | Mídia |
| `form.rollbackLaneId` | Voltar para Lane após retomar atendimento |
| `buttons.okAdd` | Adicionar |
| `buttons.okEdit` | Salvar |
| `buttons.cancel` | Cancelar |
| `success` | Tag salva com sucesso. |
| `successKanban` | Lane salva com sucesso. |

### fileModal
| chave | texto |
|---|---|
| `title.add` | Adicionar lista de arquivos |
| `title.edit` | Editar lista de arquivos |
| `buttons.okAdd` | Salvar |
| `buttons.okEdit` | Editar |
| `buttons.cancel` | Cancelar |
| `buttons.fileOptions` | Adicionar arquivo |
| `form.name` | Nome da lista de arquivos |
| `form.message` | Detalhes da lista |
| `form.fileOptions` | Lista de arquivos |
| `form.extraName` | Mensagem para enviar com arquivo |
| `form.extraValue` | Valor da opção |
| `success` | Lista de arquivos salva com sucesso! |

### chat
| chave | texto |
|---|---|
| `noTicketMessage` | Selecione um ticket para começar a conversar. |

### uploads
| chave | texto |
|---|---|
| `titles.titleUploadMsgDragDrop` | ⬇️ ARRASTE E SOLTE ARQUIVOS NO CAMPO ABAIXO ⬇️ |
| `titles.titleFileList` | Lista de arquivo(s) |

### chatInternal
| chave | texto |
|---|---|
| `new` | Criar grupo |
| `modal.conversation` | Conversa |
| `modal.title` | Nome |
| `modal.filterUsers` | Selecione integrantes |
| `modal.cancel` | Fechar |
| `modal.save` | Salvar |
| `modalDelete.title` | Excluir Conversa |
| `modalDelete.message` | Esta ação não pode ser revertida, confirmar? |

### ticketsManager
| chave | texto |
|---|---|
| `questionCloseTicket` | VOCÊ DESEJA FECHAR TODOS OS TICKETS? |
| `yes` | SIM |
| `not` | NÃO |
| `buttons.newTicket` | Novo |
| `buttons.resolveAll` | Resolver Todos |
| `buttons.close` | Fechar |
| `buttons.new` | Novo |

### ticketsQueueSelect
| chave | texto |
|---|---|
| `placeholder` | Filas |

### tickets
| chave | texto |
|---|---|
| `messageHidden` | Mensagem oculta |
| `inbox.closedAllTickets` | Fechar todos os tickets? |
| `inbox.closedAll` | Fechar Todos |
| `inbox.newTicket` | Novo Ticket |
| `inbox.yes` | SIM |
| `inbox.no` | NÃO |
| `inbox.open` | Abertos |
| `inbox.resolverd` | Resolvidos |
| `toasts.deleted` | O atendimento que você estava foi deletado. |
| `notification.message` | Mensagem de |
| `notification.messageHidden` | Mensagem oculta |
| `tabs.open.title` | Abertas |
| `tabs.closed.title` | Resolvidos |
| `tabs.search.title` | Busca |
| `search.placeholder` | Buscar atendimento e mensagens |
| `search.filterConections` | Filtro por Conexão |
| `search.filterConectionsOptions.open` | Aberto |
| `search.filterConectionsOptions.closed` | Fechado |
| `search.filterConectionsOptions.pending` | Pendente |
| `search.filterUsers` | Filtro por Usuarios |
| `search.filterContacts` | Filtro por Contatos |
| `search.ticketsPerPage` | Tickets por página |
| `buttons.showAll` | Todos |
| `buttons.returnQueue` | Devolver a Fila |
| `buttons.scredule` | Agendamento |
| `buttons.deleteTicket` | Deletar Ticket |
| `closedTicket.closedMessage` | Fechar Ticket Com Mensagem de Despedida |
| `closedTicket.closedNotMessage` | Fechar Ticket Sem Mensagem de Despedida |

### transferTicketModal
| chave | texto |
|---|---|
| `title` | Transferir Ticket |
| `fieldLabel` | Digite para buscar usuários |
| `fieldQueueLabel` | Transferir para fila |
| `fieldQueuePlaceholder` | Selecione uma fila |
| `fieldWhatsapp` | Selecione um whatsapp |
| `noOptions` | Nenhum usuário encontrado com esse nome |
| `msgTransfer` | Observações - mensagem interna, não vai para o cliente |
| `buttons.ok` | Transferir |
| `buttons.cancel` | Cancelar |

### ticketsList
| chave | texto |
|---|---|
| `called` | Chamado |
| `today` | Hoje |
| `missedCall` | Chamada de voz/vídeo perdida às |
| `pendingHeader` | Aguardando |
| `assignedHeader` | Atendendo |
| `groupingHeader` | Grupos |
| `noTicketsTitle` | Nada aqui! |
| `noTicketsMessage` | Nenhum atendimento encontrado com esse status ou termo pesquisado |
| `noQueue` | Sem Fila |
| `buttons.accept` | Aceitar |
| `buttons.cancel` | Cancelar |
| `buttons.start` | iniciar |
| `buttons.closed` | Fechar |
| `buttons.reopen` | Reabrir |
| `buttons.transfer` | Transferir |
| `buttons.ignore` | Ignorar |
| `buttons.exportAsPDF` | Exportar para PDF |
| `buttons.kanbanActions` | Opções de Kanban |
| `acceptModal.title` | Aceitar Chat |
| `acceptModal.queue` | Selecionar setor |

### newTicketModal
| chave | texto |
|---|---|
| `title` | Criar Ticket |
| `fieldLabel` | Digite para pesquisar o contato |
| `add` | Adicionar |
| `buttons.ok` | Salvar |
| `buttons.cancel` | Cancelar |

### SendContactModal
| chave | texto |
|---|---|
| `title` | Enviar contato |
| `fieldLabel` | Digite para pesquisar o contato |
| `add` | Adicionar |
| `buttons.ok` | Enviar |
| `buttons.cancel` | Cancelar |

### mainDrawer
| chave | texto |
|---|---|
| `listItems.dashboard` | Dashboard |
| `listItems.connections` | Conexões |
| `listItems.chatsTempoReal` | Painel |
| `listItems.tickets` | Atendimentos |
| `listItems.quickMessages` | Respostas rápidas |
| `listItems.contacts` | Contatos |
| `listItems.wallets` | Carteiras |
| `listItems.queues` | Filas & Chatbot |
| `listItems.tags` | Tags |
| `listItems.administration` | Administração |
| `listItems.companies` | Empresas |
| `listItems.users` | Usuários |
| `listItems.birthdaySettings` | Config. Aniversário |
| `listItems.settings` | Configurações |
| `listItems.files` | Lista de arquivos |
| `listItems.helps` | Ajuda |
| `listItems.messagesAPI` | API |
| `listItems.schedules` | Agendamentos |
| `listItems.campaigns` | Campanhas |
| `listItems.annoucements` | Informativos |
| `listItems.chats` | Chat Interno |
| `listItems.financeiro` | Financeiro |
| `listItems.queueIntegration` | Integrações |
| `listItems.version` | Versão |
| `listItems.kanban` | Kanban |
| `listItems.prompts` | Talk.Ai |
| `listItems.allConnections` | Gerenciar conexões |
| `listItems.reports` | Relatórios |
| `listItems.management` | Gerência |
| `listItems.callHistorical` | Histórico de Chamadas |
| `listItems.automations` | Automações |
| `appBar.user.profile` | Perfil |
| `appBar.user.logout` | Sair |
| `appBar.user.message` | Olá |
| `appBar.user.messageEnd` | seja bem-vindo a |
| `appBar.user.active` | Ativo até |
| `appBar.user.goodMorning` | Oi, |
| `appBar.user.myName` | meu nome é |
| `appBar.user.continuity` | e darei continuidade em seu atendimento. |
| `appBar.user.virtualAssistant` | Assistente Virtual |
| `appBar.user.token` | Token inválido, por favor entre em contato com o administrador da plataforma. |
| `appBar.message.location` | Localização |
| `appBar.message.contact` | Contato |
| `appBar.notRegister` | Nenhum registro |
| `appBar.refresh` | Atualizar |

### languages
| chave | texto |
|---|---|
| `undefined` | Idioma |
| `pt-BR` | Português |
| `es` | Español |
| `en` | English |
| `tr` | Türkçe |

### messagesAPI
| chave | texto |
|---|---|
| `title` | API |
| `toSend` | ENVIAR |
| `textMessage.number` | Número |
| `textMessage.body` | Mensagem |
| `textMessage.token` | Token cadastrado |
| `textMessage.userId` | ID do usuário/atendente |
| `textMessage.queueId` | ID da Fila |
| `mediaMessage.number` | Número |
| `mediaMessage.body` | Nome do arquivo |
| `mediaMessage.media` | Arquivo |
| `mediaMessage.token` | Token cadastrado |
| `API.title` | Documentação para envio de mensagens |
| `API.methods.title` | Métodos de Envío |
| `API.methods.messagesText` | Mensagens de Texto |
| `API.methods.messagesMidia` | Mensagens de Media |
| `API.instructions.title` | Instruções |
| `API.instructions.comments` | Observações Importantes |
| `API.instructions.comments1` | Antes de enviar mensagens, é necessário o cadastro do token vinculado à conexão que enviará as mensagens. <br />Para realizar o cadastro acesse o menu 'Conexões', clique no botão editar da conexão e insira o token no devido campo. |
| `API.instructions.comments2` | O número para envio não deve ter mascara ou caracteres especiais e deve ser composto por: |
| `API.instructions.codeCountry` | Código do País |
| `API.instructions.code` | DDD |
| `API.instructions.number` | Número |
| `API.text.title` | 1. Mensagens de Texto |
| `API.text.instructions` | Seguem abaixo a lista de informações necessárias para envio das mensagens de texto: |
| `API.media.title` | 2. Mensagens de Media |
| `API.media.instructions` | Seguem abaixo a lista de informações necessárias para envio das mensagens de texto: |

### notifications
| chave | texto |
|---|---|
| `noTickets` | Nenhuma notificação. |
| `messageHidden` | Mensagem oculta |
| `newMessage` | Nova mensagem de |
| `pendingTicketTitle` | Ticket pendente de |
| `pendingTicketBody` | O ticket entrou na fila de pendentes |

### triggerFlowModal
| chave | texto |
|---|---|
| `title` | Disparar Fluxo |
| `description` | Selecione um fluxo para executar neste ticket. O ticket será alterado para status 'chatbot' durante a execução. |
| `selectFlow` | Escolha um fluxo |
| `selectedFlow` | Fluxo selecionado |
| `flowId` | ID do fluxo |
| `noFlows` | Nenhum fluxo ativo encontrado |
| `cancel` | Cancelar |
| `trigger` | Disparar Fluxo |
| `triggering` | Disparando... |
| `success` | Fluxo disparado com sucesso! |
| `error` | Erro ao disparar fluxo |

### quickMessages
| chave | texto |
|---|---|
| `title` | Respostas Rápidas |
| `searchPlaceholder` | Pesquisar... |
| `noAttachment` | Sem anexo |
| `confirmationModal.deleteTitle` | Exclusão |
| `confirmationModal.deleteMessage` | Esta ação é irreversível! Deseja prosseguir? |
| `selectMessage` | Selecionar Resposta Rápida |
| `hasMedia` | Com mídia |
| `global` | Global |
| `noResultsFound` | Nenhuma resposta rápida encontrada para sua busca |
| `noQuickMessages` | Nenhuma resposta rápida disponível |
| `buttons.add` | Adicionar |
| `buttons.attach` | Anexar Arquivo |
| `buttons.cancel` | Cancelar |
| `buttons.edit` | Editar |
| `toasts.success` | Atalho adicionado com sucesso! |
| `toasts.deleted` | Atalho removido com sucesso! |
| `dialog.title` | Mensagem Rápida |
| `dialog.shortcode` | Atalho |
| `dialog.message` | Resposta |
| `dialog.save` | Salvar |
| `dialog.cancel` | Cancelar |
| `dialog.geral` | Permitir editar |
| `dialog.add` | Adicionar |
| `dialog.edit` | Editar |
| `dialog.general` | Geral |
| `dialog.visao` | Permitir visão |
| `table.shortcode` | Atalho |
| `table.message` | Mensagem |
| `table.actions` | Ações |
| `table.mediaName` | Nome do Arquivo |
| `table.status` | Status |

### contactLists
| chave | texto |
|---|---|
| `title` | Listas de Contatos |
| `table.name` | Nome |
| `table.contacts` | Contatos |
| `table.actions` | Ações |
| `buttons.add` | Nova Lista |
| `dialog.name` | Nome |
| `dialog.company` | Empresa |
| `dialog.okEdit` | Editar |
| `dialog.okAdd` | Adicionar |
| `dialog.add` | Adicionar |
| `dialog.edit` | Editar |
| `dialog.cancel` | Cancelar |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `toasts.deleted` | Registro excluído |

### contactListItems
| chave | texto |
|---|---|
| `title` | Contatos |
| `searchPlaceholder` | Pesquisa |
| `buttons.add` | Novo |
| `buttons.lists` | Listas |
| `buttons.import` | Importar |
| `dialog.name` | Nome |
| `dialog.number` | Número |
| `dialog.whatsapp` | Whatsapp |
| `dialog.email` | E-mail |
| `dialog.okEdit` | Editar |
| `dialog.okAdd` | Adicionar |
| `dialog.add` | Adicionar |
| `dialog.edit` | Editar |
| `dialog.cancel` | Cancelar |
| `table.name` | Nome |
| `table.number` | Número |
| `table.whatsapp` | Whatsapp |
| `table.email` | E-mail |
| `table.actions` | Ações |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `confirmationModal.importMessage` | Deseja importar os contatos desta planilha?  |
| `confirmationModal.importTitlte` | Importar |
| `toasts.deleted` | Registro excluído |

### kanban
| chave | texto |
|---|---|
| `title` | Kanban |
| `searchPlaceholder` | Pesquisa |
| `subMenus.list` | Painel |
| `subMenus.tags` | Lanes |

### campaigns
| chave | texto |
|---|---|
| `title` | Campanhas |
| `searchPlaceholder` | Pesquisa |
| `subMenus.list` | Listagem |
| `subMenus.listContacts` | Lista de contatos |
| `subMenus.settings` | Configurações |
| `settings.randomInterval` | Intervalo Randômico de Disparo |
| `settings.noBreak` | Sem Intervalo |
| `settings.intervalGapAfter` | Intervalo maior após |
| `settings.undefined` | Não definido |
| `settings.messages` | mensagens |
| `settings.laggerTriggerRange` | Intervalo de disparo maior |
| `settings.addVar` | Adicionar variável |
| `settings.save` | Salvar |
| `settings.close` | Fechar |
| `settings.add` | Adicionar |
| `settings.shortcut` | Atalho |
| `settings.content` | Conteúdo |
| `buttons.add` | Nova Campanha |
| `buttons.contactLists` | Listas de Contatos |
| `table.name` | Nome |
| `table.whatsapp` | Conexão |
| `table.contactList` | Lista de Contatos |
| `table.option` | Nenhuma |
| `table.disabled` | Desabilitada |
| `table.enabled` | Habilitada |
| `table.status` | Status |
| `table.scheduledAt` | Agendamento |
| `table.completedAt` | Concluída |
| `table.confirmation` | Confirmação |
| `table.actions` | Ações |
| `dialog.new` | Nova Campanha |
| `dialog.update` | Editar Campanha |
| `dialog.readonly` | Apenas Visualização |
| `dialog.help` | Utilize variáveis como {nome}, {numero}, {email} ou defina variáveis personalizadas. |
| `dialog.form.name` | Nome |
| `dialog.form.message1` | Mensagem 1 |
| `dialog.form.message2` | Mensagem 2 |
| `dialog.form.message3` | Mensagem 3 |
| `dialog.form.message4` | Mensagem 4 |
| `dialog.form.message5` | Mensagem 5 |
| `dialog.form.confirmationMessage1` | Mensagem de Confirmação 1 |
| `dialog.form.confirmationMessage2` | Mensagem de Confirmação 2 |
| `dialog.form.confirmationMessage3` | Mensagem de Confirmação 3 |
| `dialog.form.confirmationMessage4` | Mensagem de Confirmação 4 |
| `dialog.form.confirmationMessage5` | Mensagem de Confirmação 5 |
| `dialog.form.messagePlaceholder` | Conteúdo da mensagem |
| `dialog.form.whatsapp` | Conexão |
| `dialog.form.status` | Status |
| `dialog.form.scheduledAt` | Agendamento |
| `dialog.form.confirmation` | Confirmação |
| `dialog.form.contactList` | Lista de Contato |
| `dialog.form.tagList` | Tags |
| `dialog.form.statusTicket` | Status do Ticket |
| `dialog.form.openTicketStatus` | Aberto |
| `dialog.form.pendingTicketStatus` | Pendente |
| `dialog.form.closedTicketStatus` | Fechado |
| `dialog.form.enabledOpenTicket` | Habilitado |
| `dialog.form.disabledOpenTicket` | Desabilitado |
| `dialog.form.openTicket` | Abrir ticket |
| `dialog.buttons.add` | Adicionar |
| `dialog.buttons.edit` | Atualizar |
| `dialog.buttons.okadd` | Ok |
| `dialog.buttons.cancel` | Cancelar Disparos |
| `dialog.buttons.restart` | Reiniciar Disparos |
| `dialog.buttons.close` | Fechar |
| `dialog.buttons.attach` | Anexar Arquivo |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `toasts.success` | Operação realizada com sucesso |
| `toasts.cancel` | Campanha cancelada |
| `toasts.restart` | Campanha reiniciada |
| `toasts.deleted` | Registro excluído |

### campaignReport
| chave | texto |
|---|---|
| `title` | Relatório de |
| `inactive` | Inativa |
| `scheduled` | Programada |
| `process` | Em Andamento |
| `cancelled` | Cancelada |
| `finished` | Finalizada |
| `campaign` | Campanha |
| `validContacts` | Contatos Válidos |
| `confirmationsRequested` | Confirmações Solicitadas |
| `confirmations` | Confirmações |
| `deliver` | Entregues |
| `connection` | Conexão |
| `contactLists` | Lista de Contatos |
| `schedule` | Agendamento |
| `conclusion` | Conclusão |
| `fetchError` | Erro ao buscar dados do relatório |
| `backButton` | Voltar |

### announcements
| chave | texto |
|---|---|
| `title` | Informativos |
| `searchPlaceholder` | Pesquisa |
| `active` | Ativo |
| `inactive` | Inativo |
| `buttons.add` | Novo Informativo |
| `buttons.contactLists` | Listas de Informativos |
| `table.priority` | Prioridade |
| `table.title` | Title |
| `table.text` | Texto |
| `table.mediaName` | Arquivo |
| `table.status` | Status |
| `table.actions` | Ações |
| `dialog.edit` | Edição de Informativo |
| `dialog.add` | Novo Informativo |
| `dialog.update` | Editar Informativo |
| `dialog.readonly` | Apenas Visualização |
| `dialog.form.priority` | Prioridade |
| `dialog.form.title` | Title |
| `dialog.form.text` | Texto |
| `dialog.form.mediaPath` | Arquivo |
| `dialog.form.status` | Status |
| `dialog.form.high` | Alta |
| `dialog.form.medium` | Média |
| `dialog.form.low` | Baixa |
| `dialog.form.active` | Ativo |
| `dialog.form.inactive` | Inativo |
| `dialog.buttons.add` | Adicionar |
| `dialog.buttons.edit` | Atualizar |
| `dialog.buttons.okadd` | Ok |
| `dialog.buttons.cancel` | Cancelar |
| `dialog.buttons.close` | Fechar |
| `dialog.buttons.attach` | Anexar Arquivo |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `toasts.success` | Operação realizada com sucesso |
| `toasts.deleted` | Registro excluído |

### campaignsConfig
| chave | texto |
|---|---|
| `title` | Configurações de Campanhas |

### queues
| chave | texto |
|---|---|
| `title` | Filas & Chatbot |
| `table.name` | Nome |
| `table.color` | Cor |
| `table.greeting` | Mensagem de saudação |
| `table.orderQueue` | Ordenação da fila (bot) |
| `table.actions` | Ações |
| `table.ID` | ID |
| `buttons.add` | Adicionar fila |
| `toasts.success` | Fila salva com sucesso |
| `toasts.deleted` | Fila exclu[ida com sucesso |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Você tem certeza? Essa ação não pode ser revertida! Os atendimentos dessa fila continuarão existindo, mas não terão mais nenhuma fila atribuída. |

### queue
| chave | texto |
|---|---|
| `queueData` | Dados |

### queueSelect
| chave | texto |
|---|---|
| `inputLabel` | Filas |
| `inputLabelRO` | Filas somente leitura |
| `withoutQueue` | Sem fila |

### queueIntegration
| chave | texto |
|---|---|
| `title` | Integrações |
| `table.id` | ID |
| `table.type` | Tipo |
| `table.name` | Nome |
| `table.projectName` | Nome do Projeto |
| `table.language` | Linguagem |
| `table.lastUpdate` | Ultima atualização |
| `table.actions` | Ações |
| `buttons.add` | Adicionar Projeto |
| `searchPlaceholder` | Pesquisar... |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Você tem certeza? Essa ação não pode ser revertida! e será removida das filas e conexões vinculadas |

### users
| chave | texto |
|---|---|
| `title` | Usuários |
| `table.status` | Status |
| `table.name` | Nome |
| `table.email` | Email |
| `table.profile` | Perfil |
| `table.startWork` | Inicio de trabalho |
| `table.endWork` | Fim de trabalho |
| `table.actions` | Ações |
| `table.ID` | ID |
| `buttons.add` | Adicionar usuário |
| `toasts.deleted` | Usuário excluído com sucesso. |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Todos os dados do usuário serão perdidos. Os atendimento abertos deste usuário serão movidos para a fila. |

### compaies
| chave | texto |
|---|---|
| `title` | Empresas |
| `table.ID` | ID |
| `table.status` | Ativo |
| `table.name` | Nome |
| `table.email` | Email |
| `table.password` | Senha |
| `table.phone` | Telefone |
| `table.plan` | Plano |
| `table.active` | Ativo |
| `table.numberAttendants` | Atendentes |
| `table.numberConections` | Conexões |
| `table.value` | Valor |
| `table.namePlan` | Nome Plano |
| `table.numberQueues` | Filas |
| `table.useCampaigns` | Campanhas |
| `table.useExternalApi` | Rest API |
| `table.useFacebook` | Facebook |
| `table.useInstagram` | Instagram |
| `table.useWhatsapp` | Whatsapp |
| `table.useInternalChat` | Chat Interno |
| `table.useSchedules` | Agendamento |
| `table.createdAt` | Criada Em |
| `table.dueDate` | Vencimento |
| `table.lastLogin` | Ult. Login |
| `table.folderSize` | Tamanho da pasta  |
| `table.totalFiles` |  Total de arquivos |
| `table.lastUpdate` | Ultimo update |
| `table.actions` | Ações |
| `table.money` | R$ |
| `table.yes` | Sim |
| `table.no` | Não |
| `table.document` | CNPJ/CPF |
| `table.recurrence` | Recorrência |
| `table.monthly` | Mensal |
| `table.bimonthly` | Bimestral |
| `table.quarterly` | Trimestral |
| `table.semester` | Semestral |
| `table.yearly` | Anual |
| `table.clear` | Limpar |
| `table.delete` | Excluir |
| `table.user` | Usuário |
| `table.save` | Salvar |
| `table.generateInvoice` | Gerar Fatura |
| `buttons.add` | Adicionar empresa |
| `toasts.deleted` | Empresa excluído com sucesso. |
| `confirmationModal.deleteTitle` | Excluir |
| `confirmationModal.deleteMessage` | Todos os dados da empresa serão perdidos. Os tickets abertos deste usuário serão movidos para a fila. |

### plans
| chave | texto |
|---|---|
| `form.name` | Nome |
| `form.users` | Usuários |
| `form.connections` | Conexões |
| `form.campaigns` | Campanhas |
| `form.schedules` | Agendamentos |
| `form.enabled` | Habilitadas |
| `form.disabled` | Desabilitadas |
| `form.clear` | Cancelar |
| `form.delete` | Excluir |
| `form.save` | Salvar |
| `form.yes` | Sim |
| `form.no` | Não |
| `form.money` | R$ |
| `form.public` | Público |
| `form.trial` | Trial |
| `form.trialDays` | Dias Trial |

### helps
| chave | texto |
|---|---|
| `title` | Central de Ajuda |
| `settings.codeVideo` | Código do Video |
| `settings.description` | Descrição |
| `settings.clear` | Limpar |
| `settings.delete` | Excluir |
| `settings.save` | Salvar |

### schedules
| chave | texto |
|---|---|
| `title` | Agendamentos |
| `date` | Data |
| `time` | Hora |
| `event` | Evento |
| `allDay` | Dia Todo |
| `week` | Semana |
| `work_week` | Agendamentos |
| `day` | Dia |
| `month` | Mês |
| `previous` | Anterior |
| `next` | Próximo |
| `yesterday` | Ontem |
| `tomorrow` | Amanhã |
| `today` | Hoje |
| `agenda` | Agenda |
| `noEventsInRange` | Não há agendamentos no período. |
| `confirmationModal.deleteTitle` | Você tem certeza que quer excluir este Agendamento? |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `table.contact` | Contato |
| `table.body` | Mensagem |
| `table.sendAt` | Data de Agendamento |
| `table.sentAt` | Data de Envio |
| `table.status` | Status |
| `table.actions` | Ações |
| `buttons.add` | Novo Agendamento |
| `toasts.deleted` | Agendamento excluído com sucesso. |

### tags
| chave | texto |
|---|---|
| `title` | Tags |
| `addColumns` | + ADICIONAR COLUNAS |
| `search` | BUSCAR |
| `seeTicket` | VER TICKET |
| `confirmationModal.deleteTitle` | Você tem certeza que quer excluir esta Tag? |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `table.id` | ID |
| `table.name` | Nome |
| `table.kanban` | Kanban |
| `table.color` | Cor |
| `table.tickets` | Registros Tags |
| `table.contacts` | Contatos |
| `table.actions` | Ações |
| `buttons.add` | Nova Tag |
| `toasts.deleted` | Tag excluído com sucesso. |

### tagsKanban
| chave | texto |
|---|---|
| `title` | Lanes |
| `laneDefault` | Em aberto |
| `backToKanban` | VOLTAR PARA O KANBAN |
| `confirmationModal.deleteTitle` | Você tem certeza que quer excluir esta Lane? |
| `confirmationModal.deleteMessage` | Esta ação não pode ser revertida. |
| `table.name` | Nome |
| `table.color` | Cor |
| `table.tickets` | Tickets |
| `table.actions` | Ações |
| `buttons.add` | Nova Lane |
| `toasts.deleted` | Lane excluída com sucesso. |

### files
| chave | texto |
|---|---|
| `title` | Lista de arquivos |
| `table.name` | Nome |
| `table.contacts` | Contatos |
| `table.actions` | Ação |
| `toasts.deleted` | Lista excluída com sucesso! |
| `toasts.deletedAll` | Todas as listas foram excluídas com sucesso! |
| `buttons.add` | Adicionar |
| `buttons.deleteAll` | Deletar Todos |
| `confirmationModal.deleteTitle` | Deletar |
| `confirmationModal.deleteAllTitle` | Deletar Todos |
| `confirmationModal.deleteMessage` | Tem certeza que deseja deletar esta lista? |
| `confirmationModal.deleteAllMessage` | Tem certeza que deseja deletar todas as listas? |

### settings
| chave | texto |
|---|---|
| `success` | Configurações salvas com sucesso. |
| `title` | Configurações |
| `tabs.options` | Opções |
| `tabs.plans` | Planos |
| `tabs.helps` | Ajuda |
| `tabs.companies` | Empresas |
| `settings.userCreation.name` | Criação de usuário |
| `settings.userCreation.options.enabled` | Ativado |
| `settings.userCreation.options.disabled` | Desativado |
| `settings.tabs.options` | Opções |
| `settings.tabs.schedules` | Horários |
| `settings.tabs.plans` | Planos |
| `settings.tabs.help` | Ajuda |
| `settings.options.disabled` | Desabilitado |
| `settings.options.enabled` | Habilitado |
| `settings.options.updating` | Atualizando... |
| `settings.options.open` | Aberto |
| `settings.options.pending` | Pendente |
| `settings.options.creationCompanyUser` | Criação de Company/Usuário |
| `settings.options.evaluations` | Avaliações |
| `settings.options.officeScheduling` | Agendamento de Expediente |
| `settings.options.queueManagement` | Gerenciamento por Fila |
| `settings.options.companyManagement` | Gerenciamento por Empresa |
| `settings.options.connectionManagement` | Gerenciamento por Conexão |
| `settings.options.sendGreetingAccepted` | Enviar saudação ao aceitar o ticket |
| `settings.options.sendMsgTransfTicket` | Enviar mensagem transferência de setor/atendente |
| `settings.options.checkMsgIsGroup` | Ignorar Mensagens de Grupos |
| `settings.options.chatBotType` | Tipo do Bot |
| `settings.options.userRandom` | Escolher atendente aleatório |
| `settings.options.buttons` | Botões |
| `settings.options.acceptCallWhatsapp` | Informar que não aceita ligação no whatsapp? |
| `settings.options.sendSignMessage` | Permite atendente escolher ENVIAR Assinatura |
| `settings.options.sendGreetingMessageOneQueues` | Enviar saudação quando houver somente 1 fila |
| `settings.options.sendQueuePosition` | Enviar mensagem com a posição da fila |
| `settings.options.sendFarewellWaitingTicket` | Enviar mensagem de despedida no Aguardando |
| `settings.options.acceptAudioMessageContact` | Aceita receber audio de todos contatos? |
| `settings.options.enableLGPD` | Habilitar tratamento LGPD |
| `settings.options.requiredTag` | Tag obrigatoria para fechar ticket |
| `settings.options.closeTicketOnTransfer` | Fechar ticket ao transferir para outra fila |
| `settings.options.transferredTicketStatus` | Status do ticket ao transferir com usuário |
| `settings.options.DirectTicketsToWallets` | Mover automaticamente cliente para carteira |
| `settings.options.showNotificationPending` | Mostrar notificação para tickets pendentes |
| `settings.options.copyContactPrefix` | Sigla para Cópia de Contatos |
| `settings.options.copyContactPrefixPlaceholder` | Ex: COPIA_ |
| `settings.customMessages.sendQueuePositionMessage` | Mensagem de posição na fila |
| `settings.customMessages.AcceptCallWhatsappMessage` | Mensagem para informar que não aceita ligações |
| `settings.customMessages.greetingAcceptedMessage` | Mensagem de Saudação ao aceitar ticket |
| `settings.customMessages.transferMessage` | Mensagem de transferência - ${queue.name} = fila destino |
| `settings.LGPD.title` | LGPD |
| `settings.LGPD.welcome` | Mensagem de boas vindas(LGPD) |
| `settings.LGPD.linkLGPD` | Link da política de privacidade |
| `settings.LGPD.obfuscateMessageDelete` | Ofuscar mensagem apagada |
| `settings.LGPD.alwaysConsent` | Sempre solicitar consentimento |
| `settings.LGPD.obfuscatePhoneUser` | Ofuscar número telefone para usuários |
| `settings.LGPD.enabled` | Habilitado |
| `settings.LGPD.disabled` | Desabilitado |

### messagesList
| chave | texto |
|---|---|
| `header.assignedTo` | Atribuído à: |
| `header.dialogRatingTitle` | Deseja deixar uma avaliação de atendimento para o cliente? |
| `header.dialogClosingTitle` | Finalizando o atendimento com o cliente! |
| `header.dialogRatingCancel` | Resolver COM Mensagem de Despedida |
| `header.dialogRatingSuccess` | Resolver e Enviar Avaliação |
| `header.dialogRatingWithoutFarewellMsg` | Resolver SEM Mensagem de Despedida |
| `header.ratingTitle` | Escolha um menu de avaliação |
| `header.notMessage` | Nenhuma mensagem selecionada |
| `header.amount` | Valor de prospecção |
| `header.buttons.return` | Retornar |
| `header.buttons.resolve` | Resolver |
| `header.buttons.reopen` | Reabrir |
| `header.buttons.accept` | Aceitar |
| `header.buttons.rating` | Enviar Avaliação |
| `header.buttons.enableIntegration` | Habilitar integração |
| `header.buttons.disableIntegration` | Desabilitar integração |
| `header.buttons.logTicket` | Logs do Ticket |
| `header.buttons.requiredTag` | Você deve atribuir uma tag antes de fechar o ticket. |
| `header.buttons.greetingAcceptedMessage` | Você deve configurar uma mensagem de saudação ao aceitar o ticket. |

### messagesInput
| chave | texto |
|---|---|
| `placeholderPrivateMessage` | Digite uma mensagem ou aperte / para respostas rápidas |
| `placeholderOpen` | Digite uma mensagem ou aperte / para respostas rápidas |
| `placeholderClosed` | Reabra ou aceite esse ticket para enviar uma mensagem. |
| `signMessage` | Assinar |
| `privateMessage` | Mensagem Privada |

### contactDrawer
| chave | texto |
|---|---|
| `header` | Dados do contato |
| `buttons.edit` | Editar contato |
| `buttons.block` | Bloquear |
| `buttons.unblock` | Desbloquear |
| `extraInfo` | Outras informações |

### messageVariablesPicker
| chave | texto |
|---|---|
| `label` | Variavéis disponíveis |
| `vars.contactFirstName` | Primeiro Nome |
| `vars.contactName` | Nome |
| `vars.user` | Atendente |
| `vars.greeting` | Saudação |
| `vars.protocolNumber` | Protocolo |
| `vars.date` | Data |
| `vars.hour` | Hora |
| `vars.ticket_id` | Nº do Chamado |
| `vars.queue` | Setor |
| `vars.connection` | Conexão |
| `vars.scheduledDate` | Data do Agendamento |

### ticketOptionsMenu
| chave | texto |
|---|---|
| `schedule` | Agendamento |
| `delete` | Deletar |
| `transfer` | Transferir |
| `registerAppointment` | Observações do Contato |
| `resolveWithNoFarewell` | Finalizar sem despedida |
| `acceptAudioMessage` | Aceitar áudios do contato? |
| `appointmentsModal.title` | Observações do Ticket |
| `appointmentsModal.textarea` | Observação |
| `appointmentsModal.placeholder` | Insira aqui a informação que deseja registrar |
| `confirmationModal.title` | Deletar o ticket do contato |
| `confirmationModal.titleFrom` | do contato  |
| `confirmationModal.message` | Atenção! Todas as mensagens relacionadas ao ticket serão perdidas. |
| `buttons.delete` | Excluir |
| `buttons.cancel` | Cancelar |

### confirmationModal
| chave | texto |
|---|---|
| `buttons.confirm` | Ok |
| `buttons.cancel` | Cancelar |

### messageInput
| chave | texto |
|---|---|
| `tooltip.signature` | Habilitar/Desabilitar Assinatura |
| `tooltip.privateMessage` | Habilitar/Desabilitar Mensagem Privada |
| `tooltip.meet` | Enviar link para videoconferencia |
| `tooltip.triggerFlow` | Disparar Fluxo |
| `type.imageVideo` | Fotos e vídeos |
| `type.cam` | Câmera |
| `type.contact` | Contato |
| `type.meet` | Vídeo chamada |
| `type.template` | Template Meta |

### messageOptionsMenu
| chave | texto |
|---|---|
| `delete` | Deletar |
| `reply` | Responder |
| `edit` | Editar |
| `forward` | Encaminhar |
| `toForward` | Encaminhar |
| `talkTo` | Conversar Com |
| `confirmationModal.title` | Apagar mensagem? |
| `confirmationModal.message` | Esta ação não pode ser revertida. |

### invoices
| chave | texto |
|---|---|
| `table.invoices` | Faturas |
| `table.details` | Detalhes |
| `table.users` | Usuários |
| `table.connections` | Conexões |
| `table.queue` | Filas |
| `table.value` | Valor |
| `table.expirationDate` | Data Venc. |
| `table.action` | Ação |

### backendErrors
| chave | texto |
|---|---|
| `ERR_NO_OTHER_WHATSAPP` | Deve haver pelo menos um WhatsApp padrão. |
| `ERR_NO_DEF_WAPP_FOUND` | Nenhum WhatsApp padrão encontrado. Verifique a página de conexões. |
| `ERR_WAPP_NOT_INITIALIZED` | Esta sessão do WhatsApp não foi inicializada. Verifique a página de conexões. |
| `ERR_WAPP_CHECK_CONTACT` | Não foi possível verificar o contato do WhatsApp. Verifique a página de conexões |
| `ERR_WAPP_INVALID_CONTACT` | Este não é um número de Whatsapp válido. |
| `ERR_WAPP_DOWNLOAD_MEDIA` | Não foi possível baixar mídia do WhatsApp. Verifique a página de conexões. |
| `ERR_INVALID_CREDENTIALS` | Erro de autenticação. Por favor, tente novamente. |
| `ERR_SENDING_WAPP_MSG` | Erro ao enviar mensagem do WhatsApp. Verifique a página de conexões. |
| `ERR_DELETE_WAPP_MSG` | Não foi possível excluir a mensagem do WhatsApp. |
| `ERR_OTHER_OPEN_TICKET` | Já existe um tíquete aberto para este contato. |
| `ERR_SESSION_EXPIRED` | Sessão expirada. Por favor entre. |
| `ERR_USER_CREATION_DISABLED` | A criação do usuário foi desabilitada pelo administrador. |
| `ERR_NO_PERMISSION` | Você não tem permissão para acessar este recurso. |
| `ERR_DUPLICATED_CONTACT` | Já existe um contato com este número. |
| `ERR_NO_SETTING_FOUND` | Nenhuma configuração encontrada com este ID. |
| `ERR_NO_CONTACT_FOUND` | Nenhum contato encontrado com este ID. |
| `ERR_NO_TICKET_FOUND` | Nenhum tíquete encontrado com este ID. |
| `ERR_NO_USER_FOUND` | Nenhum usuário encontrado com este ID. |
| `ERR_NO_WAPP_FOUND` | Nenhum WhatsApp encontrado com este ID. |
| `ERR_CREATING_MESSAGE` | Erro ao criar mensagem no banco de dados. |
| `ERR_CREATING_TICKET` | Erro ao criar tíquete no banco de dados. |
| `ERR_FETCH_WAPP_MSG` | Erro ao buscar a mensagem no WhtasApp, talvez ela seja muito antiga. |
| `ERR_QUEUE_COLOR_ALREADY_EXISTS` | Esta cor já está em uso, escolha outra. |
| `ERR_WAPP_GREETING_REQUIRED` | A mensagem de saudação é obrigatório quando há mais de uma fila. |
| `ERR_OUT_OF_HOURS` | Fora do Horário de Expediente! |
| `STORAGE_QUOTA_EXCEEDED` | Limite de armazenamento atingido. Exclua arquivos antigos ou contrate espaço extra. |

### messagesAPIInstructions
| chave | texto |
|---|---|
| `endpoint` | Endpoint: |
| `method` | Método: |
| `post` | POST |
| `headers` | Headers: |
| `headerAuthorization` | Authorization Bearer (token registrado) e Content-Type (application/json) |
| `body` | Body: |
| `fieldNumber` | "number": "558599999999" |
| `fieldBody` | "body": "Mensagem" |
| `fieldUserId` | "userId": ID do usuário ou "" |
| `fieldQueueId` | "queueId": ID da Fila ou "" |
| `fieldSendSignature` | "sendSignature": Assinar mensagem - true/false |
| `fieldCloseTicket` | "closeTicket": Encerrar o ticket - true/false |
| `singMessage` | Assinar mensagem - true/false |
| `closeTicket` | Encerrar o ticket - true/false |
| `testSend` | Teste de envio |

### recurrenceSection
| chave | texto |
|---|---|
| `title` | Recorrência |
| `description` | Você pode escolher enviar a mensagem de forma recorrente e escolher o intervalo. Caso seja uma mensagem a ser enviada uma única vez, não altere nada nesta seção. |
| `labelInterval` | Intervalo |
| `intervalFilterValue` | Valor do Intervalo |
| `sendAsManyTimes` |  Enviar quantas vezes |
| `shipNormallyOnNonbusinessDays` |  Enviar normalmente em dias não úteis |
| `sendOneBusinessDayBefore` | Enviar um dia útil antes |
| `sendOneBusinessDayLater` | Enviar um dia útil depois |
| `options.days` | Dias |
| `options.weeks` | Semanas |
| `options.months` | Meses |
| `options.minutes` | Minutos |

### servicePanel
| chave | texto |
|---|---|
| `allowRealTime` | Painel de Atendimentos |

### financial
| chave | texto |
|---|---|
| `invoices` | Faturas |
| `details` | Detalhes |
| `users` | Usuários |
| `connections` | Conexões |
| `queues` | Filas |
| `value` | Valor |
| `expirationDate` | Data Venc. |
| `status` | Status |
| `action` | Ação |

### statusFilter
| chave | texto |
|---|---|
| `statusFilter` | Filtro por Status |

### momentsUser
| chave | texto |
|---|---|
| `services` | Atendimentos: |
| `pending` | Pendentes |
| `noqueue` | SEM FILA |

### campaignsPhrase
| chave | texto |
|---|---|
| `campaignsFlow` | Fluxo de Campanhas |
| `campaigns` | Campanhas |
| `name` | Nome |
| `status` |  Status |
| `newCampaignWithFlowByPhrase` | Nova campanha com fluxo por frase |
| `editCampaignWithFlowByPhrase` | Editar campanha com fluxo por frase |
| `phraseTriggerName` | Nome do disparo por frase |
| `chooseAStream` |  Escolha um fluxo |
| `whichPhraseTriggersTheFlow` |  Qual frase dispara o fluxo? |
| `selectAConnection` |  Selecione uma Conexão |
| `cancel` | CANCELAR |
| `createCampaign` | CRIAR CAMPANHA  |
| `saveCampaign` | Salvar Campanha |

### whatsappModalRel
| chave | texto |
|---|---|
| `form.isOficial` | Relatório do Atendimento |
| `form.ticketId` | ID do Ticket |
| `form.client` | Cliente |
| `form.number` | Número |
| `form.agent` | Atendente |
| `form.date` | Data |
| `form.lastMessage` | Última Mensagem |
| `form.fullReport` | O relatório completo foi anexado acima |
| `form.resolveAndTriggerIntegration` | Resolver e Disparar Integração |
| `form.elementNotFoundForExport` | Elemento não encontrado para exportar. |
| `form.reportFilename` | relatório_atendimento |

### chatList
| chave | texto |
|---|---|
| `noMessages` | Nenhuma mensagem |
| `admin` | Administrador |
| `member` | Membro |
| `searchChat` | Procurar chat... |
| `createNewChat` | Criar novo chat |
| `searchUser` | Procurar usuário... |
| `noUserFound` | Nenhum usuário encontrado |
| `noUserAvailable` | Nenhum usuário disponível |
| `cancel` | Cancelar |
| `details` | Detalhes |
| `deleteChat` | Excluir Conversa |
| `deleteChatConfirm` | Esta ação não pode ser revertida, confirmar? |
| `detailsTitle` | Detalhes |
| `edit` | Editar |
| `delete` | Excluir |
| `now` | agora |
| `minutesAgo` | {{count}}m atrás |
| `hoursAgo` | {{count}}h atrás |

### chatMessages
| chave | texto |
|---|---|
| `deleted` | Esta mensagem foi apagada |
| `deletedAdmin` | Mensagem apagada - visível apenas para administradores |
| `reply` | Responder |
| `edit` | Editar |
| `delete` | Excluir |
| `forward` | Encaminhar |
| `editMessage` | Editar Mensagem |
| `save` | Salvar |
| `cancel` | Cancelar |
| `deleteMessage` | Deletar Mensagem |
| `deleteMessageConfirm` | Tem certeza que deseja deletar esta mensagem? |
| `forwardMessage` | Encaminhar Mensagem |
| `selectChat` | Selecione o chat |
| `doubleClickToReply` | Clique duas vezes para responder |
| `edited` | (editada) |
| `forwarded` | (encaminhada) |
| `typeMessage` | Digite uma mensagem... |
| `send` | Enviar |
| `noMessages` | Nenhuma mensagem |
| `loading` | Carregando... |
| `replyingTo` | Respondendo a |
| `clickToGoToOriginal` | Clique para ir até a mensagem original |

### chatPopover
| chave | texto |
|---|---|
| `reply` | Responder |
| `edit` | Editar |
| `delete` | Excluir |
| `forward` | Encaminhar |
| `cancel` | Cancelar |
| `confirmDelete` | Confirmar Exclusão |
| `confirm` | Confirmar |
| `deleteMessage` | Tem certeza que deseja excluir esta mensagem? |
| `editMessage` | Editar Mensagem |
| `save` | Salvar |
| `forwardMessage` | Encaminhar Mensagem |
| `selectChat` | Selecione o chat |
| `noChats` | Nenhum chat disponível |

### chatIndex
| chave | texto |
|---|---|
| `chats` | Chats |
| `groups` | Grupos |
| `new` | Novo |
| `messages` | Mensagens |
| `search` | Buscar... |
| `noChats` | Nenhum chat encontrado |
| `noGroups` | Nenhum grupo encontrado |
| `noMessages` | Nenhuma mensagem |
| `loading` | Carregando... |
| `error` | Erro ao carregar dados |
| `addGroupPhoto` | Adicionar Foto do Grupo |
| `changeGroupPhoto` | Alterar Foto do Grupo |
| `groupName` | Nome do Grupo |
| `groupDescription` | Descrição do Grupo |
| `save` | Salvar |
| `cancel` | Cancelar |
| `createGroup` | Criar Grupo |
| `editGroup` | Editar Grupo |
| `deleteGroup` | Deletar Grupo |
| `deleteGroupConfirm` | Tem certeza que deseja deletar este grupo? |
| `edit` | Editar |
| `delete` | Excluir |
| `details` | Detalhes |
| `groupDetails` | Detalhes do Grupo |
| `title` | Título |
| `description` | Descrição |
| `modal.title` | Criar Grupo |
| `modal.editTitle` | Editar Grupo |
| `modal.save` | Salvar |
| `modal.cancel` | Cancelar |

### whitelabel
| chave | texto |
|---|---|
| `primaryColorLight` | Cor Primária (Tema Claro) |
| `primaryColorDark` | Cor Primária (Tema Escuro) |
| `appName` | Nome da Aplicação |
| `logoLight` | Logo (Tema Claro) |
| `logoDark` | Logo (Tema Escuro) |
| `favicon` | Favicon |
| `backgroundLight` | Imagem de Fundo (Tema Claro) |
| `backgroundDark` | Imagem de Fundo (Tema Escuro) |
| `preview` | Visualizar |
| `delete` | Excluir |
| `upload` | Enviar |
| `availableLanguages` | Idiomas Disponíveis |
| `atLeastOneLanguage` | Pelo menos um idioma deve estar habilitado |
| `sections.general` | Configurações Gerais |
| `sections.generalDescription` | Configure o nome e informações básicas da aplicação |
| `sections.colors` | Cores e Temas |
| `sections.colorsDescription` | Personalize as cores primárias para temas claro e escuro |
| `sections.logos` | Logos e Imagens |
| `sections.logosDescription` | Carregue os logos e imagens de fundo da aplicação |
| `sections.languages` | Idiomas Disponíveis |
| `sections.languagesDescription` | Selecione quais idiomas estarão disponíveis no sistema |

