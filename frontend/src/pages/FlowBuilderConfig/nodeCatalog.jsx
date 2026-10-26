import React from "react";
import RocketLaunch from "@mui/icons-material/RocketLaunchOutlined";
import Message from "@mui/icons-material/ChatOutlined";
import ListAlt from "@mui/icons-material/ListAlt";
import Timer from "@mui/icons-material/TimerOutlined";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import Mic from "@mui/icons-material/MicNoneOutlined";
import Movie from "@mui/icons-material/MovieOutlined";
import Shuffle from "@mui/icons-material/Shuffle";
import ViewAgenda from "@mui/icons-material/ViewAgendaOutlined";
import ConfirmationNumber from "@mui/icons-material/ConfirmationNumberOutlined";
import SupportAgent from "@mui/icons-material/SupportAgentOutlined";
import LocalOffer from "@mui/icons-material/LocalOfferOutlined";
import LabelOff from "@mui/icons-material/LabelOffOutlined";
import SmartToy from "@mui/icons-material/SmartToyOutlined";
import Psychology from "@mui/icons-material/PsychologyOutlined";
import HelpCenter from "@mui/icons-material/HelpCenterOutlined";
import CallSplit from "@mui/icons-material/CallSplit";
import Webhook from "@mui/icons-material/Webhook";

// Tipos de nó do Flow Builder (§6.5). `outputs(data)` define as saídas (sourceHandle) do nó:
// null = uma saída sem id; [] = nó terminal.
const single = () => [{ id: null }];

export const OPERATORS = [
  ["equals", "Igual a"], ["notEquals", "Diferente de"], ["contains", "Contém"], ["notContains", "Não contém"],
  ["startsWith", "Começa com"], ["greaterThan", "Maior que"], ["lessThan", "Menor que"], ["exists", "Está preenchida"],
  ["notExists", "Está vazia"]
];

export const NODE_TYPES = {
  start: { label: "Início", icon: <RocketLaunch />, color: "#2E7D32", outputs: single, defaults: {} },
  message: { label: "Mensagem", icon: <Message />, color: "#1976D2", outputs: single, defaults: { text: "" } },
  menu: {
    label: "Menu", icon: <ListAlt />, color: "#6A1B9A",
    outputs: d => (d.arrayOption ?? []).map(o => ({ id: `a${o.number}`, label: `${o.number}. ${o.value}` })),
    defaults: { message: "Escolha uma opção:", arrayOption: [{ number: 1, value: "Opção 1" }, { number: 2, value: "Opção 2" }] }
  },
  question: { label: "Pergunta", icon: <HelpCenter />, color: "#00838F", outputs: single, defaults: { message: "", variable: "resposta" } },
  condition: {
    label: "Condição", icon: <CallSplit />, color: "#EF6C00",
    outputs: () => [{ id: "true", label: "Verdadeiro" }, { id: "false", label: "Falso" }],
    defaults: { variable: "resposta", operator: "equals", value: "" }
  },
  interval: { label: "Intervalo", icon: <Timer />, color: "#546E7A", outputs: single, defaults: { sec: 5 } },
  img: { label: "Imagem", icon: <ImageIcon />, color: "#AD1457", outputs: single, defaults: { url: "", caption: "" } },
  audio: { label: "Áudio", icon: <Mic />, color: "#AD1457", outputs: single, defaults: { url: "" } },
  video: { label: "Vídeo", icon: <Movie />, color: "#AD1457", outputs: single, defaults: { url: "", caption: "" } },
  singleBlock: { label: "Conteúdo", icon: <ViewAgenda />, color: "#283593", outputs: single, defaults: { elements: [{ type: "message", value: "" }] } },
  randomizer: {
    label: "Randomizador", icon: <Shuffle />, color: "#4E342E",
    outputs: d => [{ id: "a", label: `${d.percent ?? 50}%` }, { id: "b", label: `${100 - (d.percent ?? 50)}%` }],
    defaults: { percent: 50 }
  },
  webhook: { label: "Webhook", icon: <Webhook />, color: "#37474F", outputs: single, defaults: { url: "", method: "POST", headers: "", body: "", variable: "webhook" } },
  tag: { label: "Tag", icon: <LocalOffer />, color: "#00695C", outputs: single, defaults: { tagIds: [] } },
  removeTag: { label: "Remover Tag", icon: <LabelOff />, color: "#C62828", outputs: single, defaults: { tagIds: [] } },
  ticket: { label: "Ticket (Fila)", icon: <ConfirmationNumber />, color: "#F9A825", outputs: () => [], defaults: { queueId: "" } },
  attendant: { label: "Atendente", icon: <SupportAgent />, color: "#F57F17", outputs: () => [], defaults: { userId: "", queueId: "" } },
  typebot: { label: "TypeBot", icon: <SmartToy />, color: "#0277BD", outputs: () => [], defaults: { integrationId: "" } },
  openai: { label: "OpenAI", icon: <Psychology />, color: "#10A37F", outputs: () => [], defaults: { promptId: "" } }
};

export const PALETTE = [
  "message", "menu", "question", "condition", "interval", "img", "audio", "video", "singleBlock", "randomizer",
  "webhook", "tag", "removeTag", "ticket", "attendant", "typebot", "openai"
];

const short = (text, size = 80) => {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  return s.length > size ? `${s.slice(0, size)}…` : s;
};

// Resumo exibido dentro do card do nó
export const summarize = (type, d, lookups) => {
  const name = (list, id) => list.find(x => x.id === Number(id))?.name;
  switch (type) {
    case "start": return "Primeira mensagem do contato";
    case "message": return short(d.text) || "Clique para escrever a mensagem";
    case "menu": return short(d.message);
    case "question": return `${short(d.message, 60) || "Pergunta"} → {{${d.variable || "resposta"}}}`;
    case "condition": return `{{${d.variable}}} ${OPERATORS.find(o => o[0] === d.operator)?.[1] ?? ""} ${d.value ?? ""}`;
    case "interval": return `Aguardar ${d.sec ?? 0} segundo(s)`;
    case "img": case "audio": case "video": return d.originalName || d.url || "Nenhum arquivo enviado";
    case "singleBlock": return `${(d.elements ?? []).length} item(ns) em sequência`;
    case "randomizer": return `${d.percent ?? 50}% / ${100 - (d.percent ?? 50)}%`;
    case "webhook": return `${d.method ?? "POST"} ${short(d.url, 40) || "URL não definida"}`;
    case "tag": case "removeTag":
      return (d.tagIds ?? []).map(id => name(lookups.tags, id)).filter(Boolean).join(", ") || "Nenhuma tag";
    case "ticket": return name(lookups.queues, d.queueId) ?? "Selecione a fila";
    case "attendant": return name(lookups.users, d.userId) ?? "Selecione o atendente";
    case "typebot": return name(lookups.integrations, d.integrationId) ?? "Selecione a integração";
    case "openai": return name(lookups.prompts, d.promptId) ?? "Selecione o prompt";
    default: return "";
  }
};
