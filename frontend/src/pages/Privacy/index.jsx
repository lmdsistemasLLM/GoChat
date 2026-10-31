import React from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Container, Divider, Link, Paper, Stack, Typography } from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";

// ============================================================================================
// PREENCHA os dados abaixo antes de publicar. O texto é um modelo baseado na LGPD
// (Lei 13.709/2018) para este sistema e deve ser revisado pelo seu jurídico.
// ============================================================================================
const CONTROLLER = {
  name: "[LMD SISTEMAS LTDA]",
  document: "[05.035.835/0001-09]",
  address: "[Rua Benedito Valadares, 131 - Barra, Muriaé-MG]",
  dpoName: "[LMD SISTEMAS (DPO)]",
  dpoEmail: "[suporte.lmdsistemas@gmail.com]"
};
const UPDATED_AT = "30/10/2026";
const APP_NAME = "ConnexaChat";

const Section = ({ title, children }) => (
  <Box component="section" sx={{ mt: 3 }}>
    <Typography component="h2" variant="h6" sx={{ mb: 1 }}>{title}</Typography>
    <Box sx={{ "& p, & li": { color: "text.secondary", lineHeight: 1.7 }, "& ul": { pl: 3, my: 1 } }}>{children}</Box>
  </Box>
);

// /privacidade — pública (sem login)
const Privacy = () => (
  <Box sx={{ minHeight: "100vh", bgcolor: "background.default", py: { xs: 2, md: 5 } }}>
    <Container maxWidth="md">
      <Button component={RouterLink} to="/login" startIcon={<ArrowBack />} sx={{ mb: 2 }}>Voltar</Button>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, md: 5 } }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 700 }}>Política de Privacidade</Typography>
        <Typography variant="body2" color="text.secondary">Última atualização: {UPDATED_AT}</Typography>
        <Divider sx={{ my: 2 }} />

        <Typography color="text.secondary" sx={{ lineHeight: 1.7 }}>
          Esta política explica como o {APP_NAME}, operado por {CONTROLLER.name} (CNPJ {CONTROLLER.document}), trata dados
          pessoais, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
        </Typography>

        <Section title="1. Quem somos e papéis na LGPD">
          <p>
            Para os dados das contas que usam o sistema (empresas clientes e seus usuários), {CONTROLLER.name} é a
            <b> controladora</b>. Para os dados dos contatos atendidos pelas empresas clientes (clientes finais que
            conversam pelo WhatsApp), a empresa cliente é a controladora e nós atuamos como <b>operadora</b>, tratando os
            dados apenas conforme as instruções dela e para prestar o serviço.
          </p>
        </Section>

        <Section title="2. Dados que tratamos">
          <ul>
            <li><b>Cadastro e conta:</b> nome da organização, nome, e-mail, telefone/WhatsApp, CNPJ/CPF (opcional) e senha (guardada apenas em forma de hash, nunca em texto).</li>
            <li><b>Uso do sistema:</b> registros de acesso (data, hora, endereço IP), ações de segurança (tentativas de login, acessos negados) e preferências (tema, idioma).</li>
            <li><b>Atendimentos:</b> nome, número de WhatsApp, foto de perfil, e-mail e campos extras dos contatos, conteúdo das mensagens, arquivos, áudios e registros de ligações trocados nos atendimentos.</li>
          </ul>
        </Section>

        <Section title="3. Finalidades e bases legais">
          <ul>
            <li>Criar e manter a conta e prestar o serviço contratado — <i>execução de contrato</i> (art. 7º, V).</li>
            <li>Segurança, prevenção a fraudes e registros de acesso — <i>legítimo interesse</i> (art. 7º, IX) e <i>cumprimento de obrigação legal</i> (Marco Civil da Internet, art. 15).</li>
            <li>Atendimentos das empresas clientes — conforme a base legal definida pela empresa cliente, controladora desses dados.</li>
            <li>Comunicações sobre o serviço (avisos de manutenção e mudanças) — <i>execução de contrato</i>.</li>
          </ul>
        </Section>

        <Section title="4. Compartilhamento">
          <p>
            Não vendemos dados pessoais. Os dados podem ser compartilhados apenas com: a Meta/WhatsApp, necessária para
            enviar e receber as mensagens; provedores de hospedagem e infraestrutura que operam o sistema; e autoridades,
            quando houver obrigação legal ou ordem judicial.
          </p>
        </Section>

        <Section title="5. Cookies e armazenamento no navegador">
          <p>
            Usamos apenas recursos <b>essenciais</b> ao funcionamento: um cookie de sessão (<code>jrt</code>, protegido e
            inacessível a scripts) que mantém você conectado, e o armazenamento local do navegador para o token de acesso
            e suas preferências (tema, idioma, menu). Não usamos cookies de publicidade nem de rastreamento de terceiros.
          </p>
        </Section>

        <Section title="6. Segurança">
          <p>
            Adotamos medidas técnicas e administrativas como: conexão criptografada (HTTPS), senhas com hash (bcrypt),
            bloqueio após tentativas de login sem sucesso, limitação de requisições, controle de acesso por empresa e por
            perfil de usuário, separação dos dados de cada empresa cliente e registro de eventos de segurança.
          </p>
        </Section>

        <Section title="7. Por quanto tempo guardamos">
          <p>
            Os dados de conta são mantidos enquanto a conta estiver ativa. Os registros de acesso são guardados por no
            mínimo 6 meses (Marco Civil da Internet). Os dados de atendimentos seguem o prazo definido pela empresa cliente;
            após o encerramento do contrato, são excluídos ou anonimizados, salvo obrigação legal de guarda.
          </p>
        </Section>

        <Section title="8. Seus direitos (art. 18 da LGPD)">
          <p>
            Você pode solicitar: confirmação e acesso aos dados, correção, anonimização, bloqueio ou eliminação de dados
            desnecessários, portabilidade, informação sobre compartilhamentos, revogação do consentimento e revisão de
            decisões automatizadas. Se você é contato de uma empresa cliente, faça o pedido a ela; nós a apoiaremos no
            atendimento. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
          </p>
        </Section>

        <Section title="9. Encarregado (DPO) e contato">
          <p>
            Encarregado: {CONTROLLER.dpoName} — <Link href={`mailto:${CONTROLLER.dpoEmail}`}>{CONTROLLER.dpoEmail}</Link>.<br />
            Endereço: {CONTROLLER.address}.
          </p>
        </Section>

        <Section title="10. Alterações">
          <p>
            Esta política pode ser atualizada. Mudanças relevantes serão avisadas no sistema (Informativos) e a data de
            atualização acima será alterada.
          </p>
        </Section>

        <Stack direction="row" justifyContent="flex-end" sx={{ mt: 4 }}>
          <Button component={RouterLink} to="/login" variant="contained">Entendi</Button>
        </Stack>
      </Paper>
    </Container>
  </Box>
);

export default Privacy;
