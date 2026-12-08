# CLAUDE.md — GoChat (reconstrução do ConnexaChat)

Instruções para o Claude continuar este projeto. Leia também `README.md` (como rodar e o que existe),
`docs/HISTORICO.md` (tudo o que já foi pedido, decidido e por quê) e, para referência funcional,
`connexachat-engenharia-reversa.md` (mapeamento do sistema original).

## O projeto e o usuário

- Reconstrução do **ConnexaChat** (https://app.connexachat.com.br, fork do Whaticket SaaS): help desk de
  atendimento por WhatsApp, multiempresa. O repositório no GitHub chama-se **GoChat**.
- O dono é a **LMD Sistemas** (Muriaé-MG). Fale sempre em **português do Brasil**, em linguagem simples:
  o usuário não é desenvolvedor em tempo integral. Explique o que mudou na tela, não só no código.
- O sistema já está **em uso real** por uma equipe na rede local. Antes de reiniciar serviços, confira o log
  (`backend/logs/backend.log`) para ver se há atendimento em andamento e avise o usuário.

## Stack

| Parte | Tecnologia |
|---|---|
| `backend/` | Node 24 + Express 5 + TypeScript (ESM), Sequelize 6 + sequelize-typescript, PostgreSQL 17, Bull + Redis, Socket.IO (namespace por empresa `/{companyId}`), Baileys 7.0.0-rc14 (WhatsApp por QR Code), Meta Cloud API (WhatsApp Oficial — escondida na interface) |
| `frontend/` | React 18 + Vite 6 + MUI 5 + react-router v5 + i18next (pt-BR), Formik/Yup, Recharts, socket.io-client |
| `scripts/` | PowerShell: ligar/desligar tudo, banco/Redis portáteis, certificado HTTPS |

## Como rodar (Windows, máquina do usuário)

- Ligar: `Iniciar ConnexaChat.cmd` (raiz). Desligar: `Parar ConnexaChat.cmd`. Ver `scripts/start-all.ps1`.
- PostgreSQL 17 (porta **5433**) e Redis (6379) portáteis em **`%USERPROFILE%\ConexaDeps`**
  (`C:\Users\MEAT HOUSE\ConexaDeps`). NÃO use `%LOCALAPPDATA%`: o app do Claude é da Microsoft Store e o
  Windows redireciona o que ele grava em `AppData\Local` para uma pasta privada do pacote, invisível ao usuário.
- A porta 5432 é de outro produto do usuário (serviço `postgresql-13.4-Intelidata`). Não mexa.
- Backend: `npm start` (via start-all, sem recarga). Em desenvolvimento `npm run dev` usa
  `node --watch-path=./dist` — vigiar o projeto inteiro reiniciava o backend quando outras pastas compilavam
  e derrubava pedidos em andamento ("Network Error").
- HTTPS na rede local: com `certs/server.key` + `certs/server.crt` (gerados por
  `scripts/generate-https-cert.ps1`, fora do git) backend e frontend sobem em HTTPS. Necessário para o
  microfone (gravar áudio) quando se acessa pelo IP. Endereço da equipe: `https://192.168.15.12:3000`.
- Se backend/frontend foram abertos em janela de **Administrador**, o Claude não consegue encerrá-los
  (Acesso negado): peça ao usuário para rodar `Parar ConnexaChat.cmd` como administrador.

## Configuração (`backend/.env`, nunca commitar; modelo em `backend/.env.example`)

- `ENCRYPTION_KEY`: AES-256 dos tokens das conexões e das sessões do WhatsApp. **Perder = perder as sessões.**
- Banco com usuário próprio `connexachat_app` (sem superusuário). A senha do `postgres` ficou em
  `backend/.env.backup-postgres-admin` (ignorado pelo git). Script: `npm run db:app-user`.
- `ALLOW_LAN_ORIGINS=true` libera CORS para IPs privados; `FRONTEND_URL` aceita lista separada por vírgula.
- `FORCE_HTTPS=true` só atrás de proxy com TLS em produção.

## Convenções de código

- Comentários, textos e mensagens em **pt-BR**. Siga o estilo do arquivo vizinho.
- Backend ESM: imports relativos terminam em `.js`. Models com `@Column({ type: DataType.X })` explícito,
  campos **sem** `declare`. Não há migrations: `sequelize.sync({ alter: true })` cria/ajusta colunas ao subir
  (novo campo = só adicionar no model; valor padrão pensado para os registros antigos).
- Multiempresa: TODA consulta filtra por `companyId` do `req.user`. Erros são códigos `ERR_*` (`AppError`)
  traduzidos em `frontend/src/translate/languages/ptExtra.js` (`backendErrors`).
- Socket: eventos `company-{id}-{entidade}` emitidos com `emitToCompany`.
- Mídias: o backend devolve caminho relativo `/public/company{id}/arquivo`; o frontend completa com
  `mediaUrl()` de `services/api.js`. `/public` exige o cookie de sessão e a própria empresa (`middleware/mediaAuth.ts`).
- Recursos escondidos na interface (código mantido): `frontend/src/config/features.js`
  (Financeiro/planos, menu API, WhatsApp Oficial, idioma, aba Integrações da conexão).
- Textos de ajuda e do tour de boas-vindas: `frontend/src/help/helpContent.js`.
- i18n: `pt.json` (extraído do original) + `ptExtra.js` (textos novos, mesclado por cima).

## Armadilhas já encontradas

- Arquivos misturam CRLF e LF. Prefira a ferramenta de edição a `node -e`/`sed` no bash: a barra invertida
  some no escape (`/\D/g` virou `/D/g` e quebrou a máscara de telefone).
- `.ps1` com acentos precisa de UTF-8 **com BOM** (PowerShell 5.1).
- O navegador embutido do Claude fica oculto (tela 0×0) e pausa transições CSS: para medir layout, emule um
  tamanho e desligue transições na aba de teste. Ele recusa certificado próprio (normal).
- Testes: `npx tsc --noEmit` (backend), `npx vite build` (frontend) e scripts de API com **usuário/contato/
  ticket temporários apagados no fim**. Nunca envie mensagem real de WhatsApp em teste: use nota privada
  (`isPrivate`) ou número fictício.
- O WhatsApp identifica quem liga por LID (`...@lid`): procure o contato por `remoteJid`, não crie pelo LID.
- O WhatsApp não avisa o aparelho conectado quando uma ligação atendida no celular termina; por isso a
  "mensagem de ligação em andamento" sai quando o atendente RECUSA a ligação no celular.
- Áudio gravado no sistema é convertido para OGG/Opus (`ffmpeg-static`) e enviado com `ptt: true`.
- Duplicidade de envio: o frontend manda `clientMessageId`; o backend ignora repetição por 5 min.

## Branches

- `main`: este código (tudo o que está em uso).
- `flow-builder`: Flow Builder, integrações de fila (Typebot, n8n, webhook, OpenAI/Talk.Ai) e campanhas de
  frase, feito em paralelo e **ainda não juntado ao main nem testado junto**. Conflitos esperados só em
  `backend/src/routes/index.ts`, `backend/src/database/index.ts`, `frontend/src/routes/index.jsx` e
  `frontend/src/layout/MainListItems.jsx` (linhas adicionadas dos dois lados: manter as duas). Detalhes em
  `docs/HISTORICO.md`.

## Pendências conhecidas

Ver a seção "Pendências" de `docs/HISTORICO.md`.
