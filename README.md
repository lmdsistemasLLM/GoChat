# ConnexaChat — Help Desk via WhatsApp

Reimplementação do ConnexaChat a partir do mapeamento de engenharia reversa em
[connexachat-engenharia-reversa.md](connexachat-engenharia-reversa.md). A stack, as rotas, os eventos de
socket, o modelo de dados e os textos da interface seguem o documento.

| Parte | Tecnologia |
|---|---|
| Backend (`backend/`) | Node.js + Express 5 + TypeScript, Sequelize + PostgreSQL, Bull + Redis, Socket.IO (namespace por empresa), Baileys v7 (WhatsApp QR / código de pareamento), Meta Cloud API (WhatsApp Oficial) |
| Frontend (`frontend/`) | React 18 + Material-UI + react-router v5 + i18next (textos pt-BR extraídos do Apêndice A), Formik/Yup, Recharts, socket.io-client |

## Ligar e desligar (dia a dia)

- **Ligar:** dois cliques em `Iniciar ConnexaChat.cmd` (na pasta do projeto). Ele liga o banco, o Redis, o
  backend e o frontend, espera tudo responder e abre o navegador. Mostra também o endereço para os outros
  computadores da rede (`http://IP-desta-maquina:3000`).
- **Desligar:** dois cliques em `Parar ConnexaChat.cmd`.
- O backend e o frontend ficam em janelas minimizadas na barra de tarefas ("ConnexaChat backend" e
  "ConnexaChat frontend"). Não feche essas janelas enquanto o sistema estiver em uso; se algo der errado, o erro
  aparece nelas e em `backend/logs/backend.log`.
- Dica: crie um atalho do `Iniciar ConnexaChat.cmd` na Área de Trabalho (botão direito › Enviar para ›
  Área de trabalho). Para ligar junto com o Windows, coloque o atalho em `shell:startup` (Win+R).

## HTTPS na rede local

O navegador só libera o microfone em HTTPS ou em localhost. O `Iniciar ConnexaChat.cmd` gera um certificado próprio em `certs/` (fora do git) e, com ele, backend e frontend sobem em HTTPS: use `https://IP-desta-maquina:3000`.

- Na primeira vez em cada computador o navegador avisa que o certificado não é conhecido: **Avançado › Continuar**.
- Se o IP deste computador mudar: rode `scripts/generate-https-cert.ps1` e reinicie o sistema.
- Para voltar a HTTP: apague a pasta `certs/` e reinicie.
- Nunca compartilhe `certs/server.key`.

## Como rodar (Windows, ambiente local)

O PostgreSQL 17 e o Redis foram instalados em modo portátil em `%USERPROFILE%\ConexaDeps` (ex.: `C:\Users\MEAT HOUSE\ConexaDeps`)
(sem serviço do Windows). O PostgreSQL usa a **porta 5433** porque a 5432 já está ocupada pelo serviço
`postgresql-13.4-Intelidata`.

```powershell
# 1. Ligar banco e Redis (a cada reinício do PC)
powershell -ExecutionPolicy Bypass -File scripts\start-deps.ps1

# 2. Backend (porta 8080) — cria as tabelas e o super admin na primeira execução
cd backend
npm run dev

# 3. Frontend (porta 3000), em outro terminal
cd frontend
npm run dev
```

Acesse http://localhost:3000. O login inicial do super admin está em `backend/.env`
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`). Para desligar banco e Redis: `scripts\stop-deps.ps1`.

## Conectar o WhatsApp

1. **Conexões › Nova Conexão › WhatsApp (QR Code)**, preencha o nome e as filas e salve.
2. O QR Code abre automaticamente. Leia em *WhatsApp › Dispositivos conectados › Conectar dispositivo*,
   ou use a aba **Conectar com número** para gerar um código de pareamento.
3. Para a **API Oficial**, escolha *WhatsApp API Oficial*, informe `phone_number_id`, `waba_id` e o token,
   e cadastre no Meta for Developers a URL de webhook exibida no modal (`/webhook/oficial/<token>`).

## O que está implementado

- **Multiempresa**: empresas, planos (limites e recursos por plano), cadastro com validação de CNPJ/CPF,
  faturas e bloqueio por vencimento (`/financeiro-aberto`), informativos do super admin.
- **Usuários e permissões**: perfis admin/supervisor/user e todas as permissões do `userModal`.
- **Conexões**: Baileys (QR e pairing code, reconexão automática), API Oficial (envio e webhook),
  card com Enviadas, Recebidas, Health Score, Latência e Última Sinc., Transferir Tickets e Reiniciar Conexões.
- **Atendimentos**: abas Atendendo / Aguardando / Grupos e Resolvidos, filtros (filas, tags, usuários, conexões,
  não lidas), busca no conteúdo das mensagens, aceitar, transferir (com observação interna), devolver à fila,
  resolver com/sem despedida, avaliação NPS (0–10), motivos de finalização, reabrir, logs do ticket,
  observações, valor de prospecção/venda (CRM) e tags.
- **Mensagens**: texto, mídia, áudio gravado (MP3), emoji, responder (citação), editar, apagar, reagir,
  encaminhar, assinatura do atendente, mensagem privada, respostas rápidas com `/`, variáveis
  (`{{name}}`, `{{protocol}}`…), recibos de entrega/leitura e recusa automática de ligações.
- **Filas & Chatbot**: saudação, menu de filas, árvore de opções (texto, atendente, fila; `#` volta),
  horário de expediente por conexão ou por fila, férias coletivas, posição na fila, atendente aleatório,
  LGPD (consentimento), carteiras.
- **Rotinas (Bull/Redis)**: agendamentos com recorrência, encerramento por inatividade, mensagem de
  inatividade, expiração do NPS e redirecionamento automático para fila.
- **Telas**: Dashboard (KPIs, volume de 7 dias, tickets por fila, NPS, atendentes, exportar Excel),
  Contatos (importar/exportar Excel, bloquear, campos extras), Tags, Kanban (lanes por tag, arrastar e soltar),
  Agendamentos (calendário), Chat Interno, Painel em tempo real, Relatório de Atendimentos (com exportação),
  Carteiras, Configurações (Opções, Mensagens, Motivos, LGPD, Whitelabel), API externa
  (`POST /api/messages/send`), Ajuda.
- **Campanhas**: listas de contatos (manual, importação de planilha xlsx/csv ou "Contatos salvos" por tags),
  campanhas com até 5 mensagens sorteadas por contato, variáveis `{nome}`, `{numero}`, `{email}` e personalizadas,
  anexo, confirmação (mensagem de confirmação + envio após resposta), abrir ticket com status/fila, agendamento,
  recorrência (minutos/dias/semanas/meses, limite de execuções, data final, dias não úteis), cancelar/reiniciar/parar
  recorrência e relatório com progresso e envios. Disparo pela fila Bull `CampaignQueue` respeitando os intervalos de
  `/campaigns-config` (intervalo randômico, intervalo maior após N mensagens). Exige `useCampaigns` no plano e
  perfil admin ou a permissão "Ver campanhas".

## Segurança

Já ativo no código:

- **Senhas**: bcrypt (12 rodadas); senhas novas com 8+ caracteres, letras e números; trocar a senha derruba as
  outras sessões.
- **Login**: 5 senhas erradas na mesma conta bloqueiam o login dela por 15 min; 30 erros por IP em 15 min
  bloqueiam o IP; o tempo de resposta não revela se o email existe.
- **Rate limit geral**: 1200 requisições/min por IP (webhook e mídias fora).
- **Sessão**: access token JWT de 15 min (HS256 fixo) + refresh token em cookie `httpOnly`, `sameSite=lax`,
  `secure` em produção.
- **Cabeçalhos**: helmet (HSTS, nosniff, frame-options etc.), CORS restrito ao `FRONTEND_URL`, sem `x-powered-by`.
- **Mídias** (`/public`): só abrem com o cookie de sessão de um usuário logado da **própria empresa** (super admin vê
  todas); servidas com `nosniff` e CSP `sandbox`; HTML/SVG/JS são sempre baixados, nunca executados.
- **Token de acesso** só na memória da aba (não fica no `localStorage`); a sessão volta pelo cookie `httpOnly`.
- **Criptografia em repouso** (AES-256-GCM, chave `ENCRYPTION_KEY` do `.env`): tokens das conexões no banco e as
  chaves das sessões do WhatsApp em `backend/sessions`. **Guarde a `ENCRYPTION_KEY` em backup separado**: sem ela
  as sessões precisam de novo QR Code e os tokens precisam ser recadastrados.
- **Banco**: a aplicação usa o usuário `connexachat_app` (sem superusuário), dono só das tabelas do ConnexaChat.
  Para criar em outro servidor: com o `.env` apontando para o administrador, rode `cd backend && npm run db:app-user`
  (gera a senha, transfere a posse das tabelas e troca o `.env`; o anterior fica em `.env.backup-postgres-admin`).
- **Banco**: consultas parametrizadas (Sequelize/replacements) e isolamento por empresa (`companyId`) em todas as rotas.
- **Monitoramento**: eventos `security` (login com erro/bloqueado, acesso negado, rate limit) em
  `backend/logs/backend.log`.
- **LGPD**: Política de Privacidade em `/privacidade` (preencha os dados da empresa em
  `frontend/src/pages/Privacy/index.jsx`), aceite obrigatório e registrado no cadastro (`Users.privacyAcceptedAt`),
  aviso de cookies (só cookies essenciais).

Ao publicar em produção:

1. Coloque o sistema atrás de um proxy com **HTTPS** (Nginx ou Caddy com Let's Encrypt) e use
   `NODE_ENV=production` e `FORCE_HTTPS=true` no `backend/.env`.
2. Crie o usuário próprio do banco (`npm run db:app-user`) e mantenha o banco e o Redis ouvindo só em `127.0.0.1`.
3. Gere segredos novos (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, senha do banco) — veja `backend/.env.example`.
   Rode o backend com `npm start` (sem o modo de recarga automática do `npm run dev`).
4. Faça backup do banco e da pasta `backend/sessions` (chaves das sessões do WhatsApp).

## Ainda não implementado (próximas fases do roteiro §10)

Flow Builder, integrações de fila (Typebot, n8n, Dialogflow, Webhook,
OpenAI/Gemini), Talk.Ai, base de conhecimento, Facebook/Instagram/Telegram, Floup, ERP AI, aniversários,
histórico de chamadas, listas de arquivos, gerenciador de templates WABA (a API já sincroniza a lista),
Web Push e traduções completas en/es/ar (hoje usam o texto em português).
