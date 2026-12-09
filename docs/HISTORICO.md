# Histórico do projeto (para continuar em outra conversa)

Resumo, em ordem, de tudo o que o usuário pediu, do que foi feito e das decisões tomadas. Commits entre
parênteses. Datas de 2026.

## 1. Base (23/10)

- Núcleo do backend: autenticação (JWT 15 min + refresh em cookie httpOnly `jrt`), multiempresa, planos,
  usuários e permissões, atendimentos (tickets), mensagens, conexões Baileys (QR e código de pareamento) e API
  Oficial, filas & chatbot, horários, LGPD, carteiras, agendamentos, chat interno, relatórios (7982acb).
- Frontend React/MUI com os textos pt-BR do apêndice do mapeamento (0eb3bfa).

## 2. Campanhas (24/10, 1fc1ac5)

Models Campaign, CampaignShipping, CampaignSetting, ContactList, ContactListItem; fila Bull `CampaignQueue`
("verify" a cada 20 s + "dispatch" com atraso conforme intervalos); mensagens 1..5 sorteadas; variáveis
{nome}/{numero}/{email}/personalizadas; confirmação; abrir ticket; recorrência; relatório (stats/shipping);
importação de planilha. Telas /campaigns, /campaign/:id/report, /campaigns-config, /contact-lists.

## 3. Ajustes pedidos pelo usuário (28–29/10)

- Esconder Financeiro, planos no cadastro de empresas e menu API (só na interface; `config/features.js`).
  Com a cobrança escondida, o bloqueio por vencimento foi desligado e empresas novas vencem em 2099 (af561d3).
- Informativos: os do super admin são globais; cada empresa cria os seus, visíveis só para ela (504c7d2).
- "Reiniciar Conexões" deixava a conexão em loop conectado/conectando (socket antigo apagava o novo); opção
  WhatsApp API Oficial escondida (77ce5ca).
- Excluir conexão dava erro interno (FKs sem ON DELETE): agora desvincula antes (f70b184).
- Arrastar arquivos para a conversa; "sair da fila" com palavra-chave (#sair); ligações configuráveis
  (rejeitar todas / mensagem de ligação em andamento); mensagem de transferência também ao trocar atendente;
  logs em `backend/logs/backend.log` (6a48cbc).
- Mensagem de ligação em andamento só funciona quando o atendente recusa no celular; contatos duplicados
  por LID corrigidos (61bbb7f).
- Cadastro: sem escolha de plano, máscara de telefone (6f2d7fb, fc8214a).

## 4. Segurança (30–31/10)

- Bloqueio de login por conta (5 erros = 15 min) e por IP, senha forte (8+, letras e números), bcrypt 12,
  troca de senha derruba sessões, JWT só HS256, rate limit geral, helmet/HSTS, mídias não executam HTML/SVG,
  eventos de segurança no log, Política de Privacidade `/privacidade` (dados da LMD Sistemas), aceite LGPD
  obrigatório no cadastro (`Users.privacyAcceptedAt`), aviso de cookies (ed63c24, 3437165).
- Mídias só com login da própria empresa (cookie de sessão; caminho normalizado contra `../`); access token
  só em memória (9be945d).
- Criptografia AES-256-GCM dos tokens das conexões (`tokenHash` HMAC para busca) e das sessões do Baileys
  (`libs/encryptedAuthState.ts`) — chave `ENCRYPTION_KEY` (4a0164f).
- Usuário próprio do banco `connexachat_app` (9423f9d).
- Banco é PostgreSQL local, não Supabase: não há RLS; o isolamento é por `companyId` na aplicação.

## 5. Aprovação de cadastros (31/10, 64d75d6)

Cadastro público entra como `approvalStatus = pending`; login bloqueado até o super admin aprovar em
Super Admin › Empresas (filtros, Aprovar/Recusar, contador no menu, aviso em tempo real).

## 6. Rede local e operação (31/10–11/11)

- Acesso pelo IP da máquina (`192.168.15.12`), CORS para IPs privados, mídias com caminho relativo (bed3bdd).
  O usuário precisa da regra de firewall: `New-NetFirewallRule -DisplayName "ConnexaChat (rede local)"
  -Direction Inbound -Protocol TCP -LocalPort 3000,8080 -Action Allow -Profile Private -RemoteAddress LocalSubnet`.
- "Network Error" nas mensagens: a mensagem era enviada mas a resposta se perdia, e o reenvio duplicava.
  Corrigido com `clientMessageId` (sem duplicata) e `--watch-path` (reinícios indevidos). Seletor de idioma e
  aba Integrações escondidos. Log do motivo de queda do WhatsApp e de pedidos interrompidos (9ce584a).
- Atalhos `Iniciar/Parar ConnexaChat.cmd` (5ac5c58).
- Banco/Redis movidos para `%USERPROFILE%\ConexaDeps` (virtualização do AppData pelo app da Store); áudio
  gravado vai como mensagem de voz (OGG/Opus via ffmpeg-static) (a161167). A cópia antiga ficou em
  `AppData\Local\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Local\ConexaDeps` (pode ser apagada).
- HTTPS na rede local (microfone exige conexão segura) e visualizador de imagem por cima da conversa
  (baixar, tela cheia, girar, fechar) (e056032).
- Tour de boas-vindas no primeiro acesso de cada usuário e botão "?" (Como funciona) em todas as telas
  (9a992f7).

## 7. Flow Builder (branch `flow-builder`, outra sessão)

Commits bfc50e0 (backend) e 5312c8b (frontend): models FlowBuilder, FlowCampaign, QueueIntegration, Prompt;
`Ticket.flowNodeId`/`promptId`; executor em `services/FlowBuilderServices/FlowExecutor.ts`; integrações em
`services/IntegrationServices/IntegrationService.ts`; rotas `flowBuilderRoutes.ts` e `automationRoutes.ts`;
ganchos em `ChatbotService.handleIncomingMessage` (fluxo ativo → integração → frase → boas-vindas →
integração/prompt da conexão → filas). Frontend com reactflow@11.11.4. Não implementado lá: fluxo de
inatividade, resposta em voz do Talk.Ai, importação .zip. **Precisa ser juntado ao main e testado** (ver
CLAUDE.md, seção Branches).

## 8. CPF e CNPJ alfanumérico (09/12)

Adequação ao License Control: o documento da empresa aceita CPF (11 dígitos), CNPJ numérico e CNPJ
alfanumérico da Receita (14 caracteres, letras A-Z nos 12 primeiros). Funções únicas em
`backend/src/utils/documento.ts` (`normalizarDocumento`, `documentoValido`, `tipoDocumento`,
`formatarDocumento`) e `frontend/src/utils/documento.js` (máscara e rótulo CPF/CNPJ). Gravado sem pontuação e
em maiúsculas; só o que é digitado ou alterado é validado (registros antigos não são recusados). Cadastro
público e Super Admin › Empresas usam a máscara; no cadastro com CPF o campo da empresa vira "Nome".
Testes: `npm test` no backend (`node:test`). A integração com o License Control (sincronização de tenants
com `tipo_documento`) ainda não existe e vai nascer usando essas funções.

## Pendências

- Reiniciar o sistema na máquina do usuário para ativar HTTPS e a gravação do tour no servidor (o
  backend/frontend em execução foram abertos como Administrador; o usuário roda `Parar` como admin e `Iniciar`).
- Confirmar com o usuário: gravação de áudio por outro computador via HTTPS e envio como mensagem de voz.
- Juntar o branch `flow-builder` ao `main` e testar junto.
- Ligações pelo sistema (pedido do usuário, ainda não decidido): pelo WhatsApp só com API Oficial + Calling
  API da Meta; alternativa é telefonia VoIP/SIP com ramal por atendente.
- Retenção/rotação de `backend/logs/backend.log` (contém e-mail e IP; definir prazo — LGPD/Marco Civil).
- Contatos duplicados antigos criados por LID ("51844701262026", "159829121339558"): o usuário não respondeu
  se quer mesclar.
- Traduções en/es (escondidas), Facebook/Instagram/Telegram, WebPush e outros itens da seção "Ainda não
  implementado" do README.
- Juntar este branch na pasta principal (`CONEXA`) local: o `.env` de lá não tem `ENCRYPTION_KEY` nem o
  usuário `connexachat_app` (copiar do `.env` da worktree).
