import React, { useState } from "react";
import {
  Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Slider, Stack,
  TextField, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Delete from "@mui/icons-material/DeleteOutline";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import UploadFile from "@mui/icons-material/UploadFileOutlined";
import api, { BACKEND_URL } from "../../services/api";
import toastError from "../../errors/toastError";
import { useAuth } from "../../context/AuthContext";
import { NODE_TYPES, OPERATORS } from "./nodeCatalog";

const VARIABLES_HINT = "Variáveis: {{firstName}}, {{name}}, {{protocol}}, {{greeting}} e as variáveis do fluxo, ex.: {{resposta}}";
const ACCEPT = { img: "image/*", audio: "audio/*", video: "video/*" };
const UPLOAD_ROUTE = { img: "/flowbuilder/img", audio: "/flowbuilder/audio", video: "/flowbuilder/content" };

const MediaField = ({ kind, value, originalName, onChange }) => {
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const url = value ? `${BACKEND_URL}/public/company${user.companyId}/${value}` : null;

  const upload = async file => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("medias", file);
      const { data } = await api.post(UPLOAD_ROUTE[kind], fd);
      onChange(data[0].name, data[0].originalName);
    } catch (err) {
      toastError(err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button component="label" variant="outlined" size="small" startIcon={uploading ? <CircularProgress size={16} /> : <UploadFile />} disabled={uploading}>
          Enviar arquivo
          <input type="file" hidden accept={ACCEPT[kind]} onChange={e => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = ""; }} />
        </Button>
        {value && <Chip size="small" label={originalName || value} onDelete={() => onChange("", "")} />}
      </Stack>
      {url && kind === "img" && <Box component="img" src={url} alt={originalName || "Imagem do bloco"} sx={{ maxWidth: "100%", maxHeight: 180, borderRadius: 1, alignSelf: "flex-start" }} />}
      {url && kind === "audio" && <audio controls src={url} style={{ width: "100%" }} />}
      {url && kind === "video" && <video controls src={url} style={{ maxWidth: "100%", maxHeight: 200 }} />}
    </Stack>
  );
};

// Editor dos dados de um nó (abre ao clicar em editar / duplo clique)
const NodeEditDialog = ({ node, lookups, onClose, onSave }) => {
  const def = NODE_TYPES[node.type];
  const [data, setData] = useState(() => structuredClone(node.data ?? {}));
  const set = key => e => setData(d => ({ ...d, [key]: e.target.value }));
  const text = (key, label, props = {}) => (
    <TextField fullWidth size="small" label={label} value={data[key] ?? ""} onChange={set(key)} {...props} />
  );
  const select = (key, label, items, props = {}) => text(key, label, {
    select: true, ...props,
    children: items.length ? items.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>) : <MenuItem disabled value="">Nenhum item cadastrado</MenuItem>
  });

  // Menu: opções numeradas (cada uma vira uma saída a{número})
  const options = data.arrayOption ?? [];
  const setOptions = list => setData(d => ({ ...d, arrayOption: list }));
  const addOption = () => {
    const number = options.reduce((max, o) => Math.max(max, Number(o.number) || 0), 0) + 1;
    setOptions([...options, { number, value: `Opção ${number}` }]);
  };

  // Conteúdo (singleBlock): lista ordenada de elementos
  const elements = data.elements ?? [];
  const setElements = list => setData(d => ({ ...d, elements: list }));
  const updateElement = (i, patch) => setElements(elements.map((el, j) => (j === i ? { ...el, ...patch } : el)));
  const moveElement = (i, delta) => {
    const list = [...elements];
    const [el] = list.splice(i, 1);
    list.splice(i + delta, 0, el);
    setElements(list);
  };

  const body = () => {
    switch (node.type) {
      case "message":
        return text("text", "Mensagem", { multiline: true, minRows: 5, autoFocus: true, helperText: VARIABLES_HINT });
      case "menu":
        return (
          <>
            {text("message", "Mensagem do menu", { multiline: true, minRows: 3, autoFocus: true, helperText: VARIABLES_HINT })}
            <Typography variant="subtitle2">Opções</Typography>
            {options.map((o, i) => (
              <Stack key={i} direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={o.number} />
                <TextField fullWidth size="small" label={`Opção ${o.number}`} value={o.value} onChange={e => setOptions(options.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                <IconButton size="small" onClick={() => setOptions(options.filter((_x, j) => j !== i))} aria-label={`Remover opção ${o.number}`}><Delete fontSize="small" /></IconButton>
              </Stack>
            ))}
            <Button size="small" startIcon={<Add />} onClick={addOption} sx={{ alignSelf: "flex-start" }}>Adicionar opção</Button>
            {text("variable", "Salvar a opção escolhida na variável (opcional)")}
          </>
        );
      case "question":
        return (
          <>
            {text("message", "Pergunta", { multiline: true, minRows: 3, autoFocus: true, helperText: VARIABLES_HINT })}
            {text("variable", "Salvar a resposta na variável", { helperText: "Use depois como {{nome_da_variavel}}" })}
          </>
        );
      case "condition":
        return (
          <>
            {text("variable", "Variável", { autoFocus: true, helperText: "Nome da variável salva por uma pergunta, menu ou webhook" })}
            {text("operator", "Operador", { select: true, children: OPERATORS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>) })}
            {!["exists", "notExists"].includes(data.operator) && text("value", "Valor")}
          </>
        );
      case "interval":
        return text("sec", "Segundos", { type: "number", autoFocus: true, inputProps: { min: 0, max: 3600 } });
      case "img":
      case "video":
        return (
          <>
            <MediaField kind={node.type} value={data.url} originalName={data.originalName} onChange={(url, originalName) => setData(d => ({ ...d, url, originalName }))} />
            {text("caption", "Legenda (opcional)")}
          </>
        );
      case "audio":
        return <MediaField kind="audio" value={data.url} originalName={data.originalName} onChange={(url, originalName) => setData(d => ({ ...d, url, originalName }))} />;
      case "singleBlock":
        return (
          <>
            {elements.map((el, i) => (
              <Box key={i} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                  <TextField select size="small" label="Tipo" value={el.type} onChange={e => updateElement(i, { type: e.target.value, value: "", originalName: "" })} sx={{ width: 160 }}>
                    <MenuItem value="message">Texto</MenuItem>
                    <MenuItem value="interval">Intervalo</MenuItem>
                    <MenuItem value="img">Imagem</MenuItem>
                    <MenuItem value="audio">Áudio</MenuItem>
                    <MenuItem value="video">Vídeo</MenuItem>
                  </TextField>
                  <Box sx={{ flex: 1 }} />
                  <IconButton size="small" disabled={i === 0} onClick={() => moveElement(i, -1)} aria-label="Mover para cima"><ArrowUpward fontSize="small" /></IconButton>
                  <IconButton size="small" disabled={i === elements.length - 1} onClick={() => moveElement(i, 1)} aria-label="Mover para baixo"><ArrowDownward fontSize="small" /></IconButton>
                  <IconButton size="small" onClick={() => setElements(elements.filter((_x, j) => j !== i))} aria-label="Remover item"><Delete fontSize="small" /></IconButton>
                </Stack>
                {el.type === "message" && <TextField fullWidth multiline minRows={2} size="small" label="Mensagem" value={el.value} onChange={e => updateElement(i, { value: e.target.value })} />}
                {el.type === "interval" && <TextField size="small" type="number" label="Segundos" value={el.value} onChange={e => updateElement(i, { value: e.target.value })} />}
                {["img", "audio", "video"].includes(el.type) && (
                  <MediaField kind={el.type} value={el.value} originalName={el.originalName} onChange={(value, originalName) => updateElement(i, { value, originalName })} />
                )}
              </Box>
            ))}
            <Button size="small" startIcon={<Add />} onClick={() => setElements([...elements, { type: "message", value: "" }])} sx={{ alignSelf: "flex-start" }}>Adicionar item</Button>
          </>
        );
      case "randomizer":
        return (
          <Box sx={{ px: 1 }}>
            <Typography variant="body2" gutterBottom>Saída A: {data.percent ?? 50}% · Saída B: {100 - (data.percent ?? 50)}%</Typography>
            <Slider value={Number(data.percent ?? 50)} min={0} max={100} step={5} valueLabelDisplay="auto" onChange={(_e, v) => setData(d => ({ ...d, percent: v }))} aria-label="Percentual da saída A" />
          </Box>
        );
      case "webhook":
        return (
          <>
            <Stack direction="row" spacing={1}>
              {text("method", "Método", { select: true, sx: { width: 120 }, fullWidth: false, children: ["GET", "POST", "PUT", "PATCH", "DELETE"].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>) })}
              {text("url", "URL", { autoFocus: true })}
            </Stack>
            {text("headers", "Cabeçalhos (JSON)", { multiline: true, minRows: 2, placeholder: "{\"Authorization\": \"Bearer ...\"}" })}
            {data.method !== "GET" && text("body", "Corpo (JSON, opcional)", { multiline: true, minRows: 3, helperText: `Vazio = envia ticket, contato e variáveis. ${VARIABLES_HINT}` })}
            {text("variable", "Salvar a resposta na variável", { helperText: "Campos da resposta ficam em {{variavel.campo}}; o status HTTP em {{variavel_status}}" })}
          </>
        );
      case "tag":
      case "removeTag":
        return text("tagIds", "Tags", {
          select: true,
          SelectProps: { multiple: true, renderValue: ids => ids.map(id => lookups.tags.find(t => t.id === id)?.name).filter(Boolean).join(", ") },
          value: data.tagIds ?? [],
          children: lookups.tags.map(tag => <MenuItem key={tag.id} value={tag.id}>{tag.name}</MenuItem>)
        });
      case "ticket":
        return select("queueId", "Fila", lookups.queues, { helperText: "O fluxo termina e o ticket entra na fila (saudação, opções e integração da fila)." });
      case "attendant":
        return (
          <>
            {select("userId", "Atendente", lookups.users, { helperText: "O fluxo termina e o ticket é aberto para o atendente." })}
            {text("queueId", "Fila (opcional)", { select: true, children: [<MenuItem key="none" value="">—</MenuItem>, ...lookups.queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)] })}
          </>
        );
      case "typebot":
        return select("integrationId", "Integração Typebot", lookups.integrations.filter(i => i.type === "typebot"), { helperText: "Cadastre em Integrações. A conversa segue no Typebot até ele terminar." });
      case "openai":
        return select("promptId", "Prompt (Talk.Ai)", lookups.prompts, { helperText: "A conversa segue com a IA até ela transferir para o setor." });
      default:
        return null;
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth scroll="paper">
      <DialogTitle>{def.label}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField fullWidth size="small" label="Título do bloco (opcional)" value={data.title ?? ""} onChange={set("title")} placeholder={def.label} />
          {body()}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={() => onSave(data)}>Aplicar</Button>
      </DialogActions>
    </Dialog>
  );
};

export default NodeEditDialog;
