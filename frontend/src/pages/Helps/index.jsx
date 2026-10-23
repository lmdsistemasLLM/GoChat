import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, Grid, Stack, Tab, Tabs, Typography, Chip } from "@mui/material";
import { Page, SearchField, EmptyState } from "../../components/Page";

// Central de Ajuda — guias rápidos de uso (abas Todos / Vídeos / PDFs)
const GUIDES = [
  { type: "guide", title: "Conectar o WhatsApp", text: "Conexões › Nova Conexão › WhatsApp (QR Code). Leia o QR Code em Dispositivos conectados no celular, ou use 'Conectar com número' para gerar um código de pareamento." },
  { type: "guide", title: "Montar o menu de atendimento (chatbot)", text: "Filas & Chatbot › edite a fila › aba Opções. Cada opção pode responder um texto, enviar para um atendente ou para outra fila. O contato digita o número da opção e # para voltar." },
  { type: "guide", title: "Aceitar e resolver atendimentos", text: "Em Atendimentos, a aba Aguardando mostra quem ainda não foi atendido. Clique em Aceitar; ao terminar, Resolver (com ou sem despedida, ou enviando a avaliação NPS)." },
  { type: "guide", title: "Respostas rápidas", text: "Cadastre atalhos em Respostas rápidas e, no campo de mensagem, digite / para buscar e inserir. Use variáveis como {{name}} e {{protocol}}." },
  { type: "guide", title: "Transferir um ticket", text: "No cabeçalho do ticket, use Transferir: escolha a fila, o atendente e, se quiser, deixe uma observação interna que o cliente não vê." },
  { type: "guide", title: "Horário de expediente", text: "Configurações › Agendamento de Expediente define se o horário vale por conexão ou por fila. Fora do horário, o bot envia a mensagem de fora de expediente." },
  { type: "guide", title: "Avaliação (NPS)", text: "Preencha a mensagem de avaliação na aba NPS da conexão e habilite Avaliações em Configurações. O cliente responde com uma nota de 0 a 10." },
  { type: "guide", title: "API de envio", text: "Gere um token na aba Integrações da conexão e use POST /api/messages/send com Authorization: Bearer <token>. Veja o menu API." }
];

const Helps = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const items = GUIDES.filter(g => tab === "all" || g.type === tab).filter(g => `${g.title} ${g.text}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <Page title={t("helps.title")} actions={<SearchField value={search} onChange={setSearch} placeholder="Buscar ajuda" />}>
      <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
        <Tab value="all" label="Todos" />
        <Tab value="video" label="Vídeos" />
        <Tab value="pdf" label="PDFs" />
      </Tabs>
      {items.length === 0 ? <EmptyState message="Nenhum conteúdo nesta categoria ainda." /> : (
        <Grid container spacing={2}>
          {items.map(g => (
            <Grid item xs={12} md={6} key={g.title}>
              <Card variant="outlined" sx={{ height: "100%" }}>
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>{g.title}</Typography>
                    <Chip size="small" label="Guia" />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{g.text}</Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Page>
  );
};

export default Helps;
