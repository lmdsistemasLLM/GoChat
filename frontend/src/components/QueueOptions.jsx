import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box, Button, Chip, CircularProgress, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography, FormControlLabel, Switch
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Delete from "@mui/icons-material/DeleteOutline";
import Save from "@mui/icons-material/SaveOutlined";
import ExpandMore from "@mui/icons-material/ExpandMore";
import ChevronRight from "@mui/icons-material/ChevronRight";
import HelpOutline from "@mui/icons-material/HelpOutline";
import api from "../services/api";
import toastError from "../errors/toastError";

const TYPES = ["text", "attendent", "queue", "integration", "file"];
const TYPE_LABEL = { text: "bot.text", attendent: "bot.attendent", queue: "bot.queue", integration: "bot.integration", file: "bot.file" };

const OptionNode = ({ option, queueId, users, queues, integrations, depth, onDeleted }) => {
  const { t } = useTranslation();
  const [data, setData] = useState(option);
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadChildren = () =>
    api.get("/queue-options", { params: { queueId, parentId: option.id } }).then(({ data: list }) => setChildren(list)).catch(toastError);

  useEffect(() => {
    if (expanded && children === null) loadChildren();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  const set = key => e => {
    setData(d => ({ ...d, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data: saved } = await api.put(`/chatbot/${option.id}`, {
        title: data.title, option: data.option, message: data.message, optionType: data.optionType,
        forwardQueueId: data.forwardQueueId || null, forwardUserId: data.forwardUserId || null,
        integrationId: data.integrationId || null,
        closeTicket: Boolean(data.closeTicket), exitChatbot: Boolean(data.exitChatbot)
      });
      setData(saved);
      setDirty(false);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/chatbot/${option.id}`);
      onDeleted(option.id);
    } catch (err) {
      toastError(err);
    }
  };

  const addChild = async () => {
    try {
      const { data: created } = await api.post("/chatbot", { queueId, parentId: option.id, title: "Nova opção", optionType: "text" });
      setExpanded(true);
      setChildren(prev => [...(prev ?? []), created]);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5, ml: depth ? 2 : 0, borderLeft: depth ? 3 : 1, borderLeftColor: depth ? "primary.light" : "divider" }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "flex-start" }}>
        <IconButton size="small" onClick={() => setExpanded(e => !e)} aria-label={expanded ? "Recolher" : "Expandir"} sx={{ mt: 0.5 }}>
          {expanded ? <ExpandMore /> : <ChevronRight />}
        </IconButton>
        <TextField size="small" label="Nº" value={data.option ?? ""} onChange={set("option")} sx={{ width: 70 }} />
        <TextField size="small" label="Título" value={data.title ?? ""} onChange={set("title")} sx={{ flex: 1, minWidth: 140 }} />
        <TextField select size="small" label={t("queueModal.form.queueType")} value={data.optionType ?? "text"} onChange={set("optionType")} sx={{ width: 150 }}>
          {TYPES.map(type => <MenuItem key={type} value={type}>{t(`queueModal.${TYPE_LABEL[type]}`)}</MenuItem>)}
        </TextField>
        {data.optionType === "attendent" && (
          <TextField select size="small" label={t("queueModal.bot.selectUser")} value={data.forwardUserId ?? ""} onChange={set("forwardUserId")} sx={{ width: 170 }}>
            {users.map(u => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
          </TextField>
        )}
        {data.optionType === "queue" && (
          <TextField select size="small" label={t("queueModal.bot.selectQueue")} value={data.forwardQueueId ?? ""} onChange={set("forwardQueueId")} sx={{ width: 170 }}>
            {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
          </TextField>
        )}
        {data.optionType === "integration" && (
          <TextField select size="small" label={t("queueModal.bot.selectIntegration")} value={data.integrationId ?? ""} onChange={set("integrationId")} sx={{ width: 170 }}>
            {integrations.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)}
          </TextField>
        )}
        <Stack direction="row">
          <Tooltip title={t("pages.common.save")}>
            <span><IconButton size="small" color="primary" onClick={save} disabled={!dirty || saving} aria-label={t("pages.common.save")}>{saving ? <CircularProgress size={18} /> : <Save />}</IconButton></span>
          </Tooltip>
          <Tooltip title="Adicionar sub-opção"><IconButton size="small" onClick={addChild} aria-label="Adicionar sub-opção"><Add /></IconButton></Tooltip>
          <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={remove} aria-label={t("pages.common.delete")}><Delete /></IconButton></Tooltip>
        </Stack>
      </Stack>
      <Box sx={{ pl: { md: 5 }, mt: 1 }}>
        <TextField
          fullWidth multiline minRows={2} size="small" label={t("queueModal.form.message")} value={data.message ?? ""} onChange={set("message")}
          helperText={!data.message ? t("queueModal.bot.toolTipMessageContent") : ""}
        />
        {data.optionType === "text" && (
          <Stack direction="row" spacing={2}>
            <FormControlLabel control={<Switch size="small" checked={Boolean(data.closeTicket)} onChange={set("closeTicket")} />} label={t("queueModal.form.closeTicket")} />
            <FormControlLabel control={<Switch size="small" checked={Boolean(data.exitChatbot)} onChange={set("exitChatbot")} />} label="Sair do chatbot" />
          </Stack>
        )}
      </Box>
      {expanded && (
        <Stack spacing={1} sx={{ mt: 1 }}>
          {children === null && <CircularProgress size={20} />}
          {children?.map(child => (
            <OptionNode key={child.id} option={child} queueId={queueId} users={users} queues={queues} integrations={integrations} depth={depth + 1} onDeleted={id => setChildren(prev => prev.filter(c => c.id !== id))} />
          ))}
          {children?.length === 0 && <Typography variant="caption" color="text.secondary" sx={{ pl: 2 }}>Sem sub-opções</Typography>}
        </Stack>
      )}
    </Paper>
  );
};

// Árvore de opções do chatbot da fila (queueModal.bot)
const QueueOptions = ({ queueId }) => {
  const { t } = useTranslation();
  const [options, setOptions] = useState(null);
  const [users, setUsers] = useState([]);
  const [queues, setQueues] = useState([]);
  const [integrations, setIntegrations] = useState([]);

  useEffect(() => {
    api.get("/queue-options", { params: { queueId } }).then(({ data }) => setOptions(data)).catch(toastError);
    api.get("/users/list").then(({ data }) => setUsers(data)).catch(() => undefined);
    api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
    api.get("/queueIntegration").then(({ data }) => setIntegrations(data.queueIntegrations)).catch(() => undefined);
  }, [queueId]);

  const add = async () => {
    try {
      const { data } = await api.post("/chatbot", { queueId, parentId: null, title: "Nova opção", optionType: "text" });
      setOptions(prev => [...(prev ?? []), data]);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle2">{t("queueModal.bot.title")}</Typography>
        <Tooltip title={t("queueModal.bot.toolTip")}><HelpOutline fontSize="small" color="action" /></Tooltip>
        <Box sx={{ flex: 1 }} />
        <Button size="small" startIcon={<Add />} onClick={add}>{t("queueModal.bot.addOptions")}</Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        {t("queueModal.bot.toolTipTitle")}. O contato digita o número da opção; <Chip size="small" label="#" sx={{ height: 18 }} /> volta ao menu anterior.
      </Typography>
      {options === null ? <CircularProgress size={24} /> : (
        <Stack spacing={1}>
          {options.map(o => (
            <OptionNode key={o.id} option={o} queueId={queueId} users={users} queues={queues} integrations={integrations} depth={0} onDeleted={id => setOptions(prev => prev.filter(x => x.id !== id))} />
          ))}
        </Stack>
      )}
    </Box>
  );
};

export default QueueOptions;
