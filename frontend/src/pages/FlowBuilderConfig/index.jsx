import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import ReactFlow, {
  Background, Controls, MiniMap, ReactFlowProvider, addEdge, useEdgesState, useNodesState, useReactFlow
} from "reactflow";
import "reactflow/dist/style.css";
import {
  Box, Button, Chip, CircularProgress, List, ListItemButton, ListItemIcon, ListItemText, Paper, Stack, Typography, useTheme
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import Save from "@mui/icons-material/SaveOutlined";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import FlowNode, { FlowEditorContext } from "./FlowNode";
import NodeEditDialog from "./NodeEditDialog";
import { NODE_TYPES, PALETTE } from "./nodeCatalog";

const nodeTypes = Object.fromEntries(Object.keys(NODE_TYPES).map(type => [type, FlowNode]));
const DRAG_MIME = "application/connexa-flow-node";

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const toEditorNodes = nodes => nodes.map(n => ({ ...n, deletable: n.type !== "start" }));
const toEditorEdges = edges => edges.map(e => ({ ...e, type: "smoothstep", animated: true }));

const Editor = () => {
  const { id } = useParams();
  const history = useHistory();
  const theme = useTheme();
  const wrapper = useRef(null);
  const { screenToFlowPosition } = useReactFlow();
  const [flow, setFlow] = useState(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [editing, setEditing] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lookups, setLookups] = useState({ queues: [], users: [], tags: [], integrations: [], prompts: [] });

  useEffect(() => {
    api.get(`/flowbuilder/flow/${id}`).then(({ data }) => {
      setFlow(data.flow);
      setNodes(toEditorNodes(data.flow.flow?.nodes ?? []));
      setEdges(toEditorEdges(data.flow.flow?.connections ?? []));
    }).catch(err => {
      toastError(err);
      history.push("/flowbuilders");
    });
    const get = (url, pick) => api.get(url).then(({ data }) => pick(data)).catch(() => []);
    Promise.all([
      get("/queue", d => d),
      get("/users/list", d => d),
      get("/tags/list", d => d),
      get("/queueIntegration", d => d.queueIntegrations),
      get("/prompt", d => d.prompts)
    ]).then(([queues, users, tags, integrations, prompts]) => setLookups({ queues, users, tags, integrations, prompts }));
  }, [id, history, setNodes, setEdges]);

  // Marca alterações não salvas (mudança de posição, conexões, dados)
  const handleNodesChange = useCallback(changes => {
    onNodesChange(changes);
    if (changes.some(c => c.type !== "select" && c.type !== "dimensions")) setDirty(true);
  }, [onNodesChange]);
  const handleEdgesChange = useCallback(changes => {
    onEdgesChange(changes);
    if (changes.some(c => c.type !== "select")) setDirty(true);
  }, [onEdgesChange]);

  const onConnect = useCallback(params => {
    // Uma saída liga em um único bloco: substitui a conexão anterior da mesma saída
    setEdges(eds => addEdge(
      { ...params, id: `e${newId()}`, type: "smoothstep", animated: true },
      eds.filter(e => !(e.source === params.source && (e.sourceHandle ?? null) === (params.sourceHandle ?? null)))
    ));
    setDirty(true);
  }, [setEdges]);

  const addNode = useCallback((type, position) => {
    const center = wrapper.current?.getBoundingClientRect();
    const pos = position ?? screenToFlowPosition({
      x: (center?.left ?? 0) + (center?.width ?? 600) / 2 - 120 + Math.random() * 40,
      y: (center?.top ?? 0) + (center?.height ?? 400) / 2 - 60 + Math.random() * 40
    });
    const node = { id: newId(), type, position: pos, data: structuredClone(NODE_TYPES[type].defaults), deletable: true };
    setNodes(ns => [...ns, node]);
    setDirty(true);
    if (type !== "start") setEditing(node.id);
  }, [screenToFlowPosition, setNodes]);

  const onDrop = useCallback(e => {
    e.preventDefault();
    const type = e.dataTransfer.getData(DRAG_MIME);
    if (!NODE_TYPES[type]) return;
    addNode(type, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
  }, [addNode, screenToFlowPosition]);

  const editorActions = useMemo(() => ({
    lookups,
    onEdit: nodeId => setEditing(nodeId),
    onDuplicate: nodeId => {
      setNodes(ns => {
        const original = ns.find(n => n.id === nodeId);
        if (!original) return ns;
        return [...ns.map(n => ({ ...n, selected: false })), {
          ...original, id: newId(), selected: true, data: structuredClone(original.data),
          position: { x: original.position.x + 40, y: original.position.y + 60 }
        }];
      });
      setDirty(true);
    },
    onDelete: nodeId => {
      setNodes(ns => ns.filter(n => n.id !== nodeId));
      setEdges(es => es.filter(e => e.source !== nodeId && e.target !== nodeId));
      setDirty(true);
    }
  }), [lookups, setNodes, setEdges]);

  const applyNodeData = data => {
    const nodeId = editing;
    const node = nodes.find(n => n.id === nodeId);
    setNodes(ns => ns.map(n => (n.id === nodeId ? { ...n, data } : n)));
    // Remove conexões de saídas que deixaram de existir (ex.: opção de menu removida)
    const handles = NODE_TYPES[node.type].outputs(data).map(o => o.id ?? null);
    setEdges(es => es.filter(e => e.source !== nodeId || handles.includes(e.sourceHandle ?? null)));
    setEditing(null);
    setDirty(true);
  };

  const save = useCallback(async () => {
    setSaving(true);
    try {
      await api.post("/flowbuilder/flow", {
        idFlow: Number(id),
        nodes: nodes.map(({ id: nodeId, type, position, data }) => ({ id: nodeId, type, position, data })),
        connections: edges.map(({ id: edgeId, source, target, sourceHandle, targetHandle }) => ({ id: edgeId, source, target, sourceHandle, targetHandle }))
      });
      setDirty(false);
      toast.success("Fluxo salvo com sucesso!");
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }, [id, nodes, edges]);

  // Ctrl+S salva
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  // Aviso ao sair com alterações não salvas
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = e => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);
    const unblock = history.block("Há alterações não salvas no fluxo. Deseja sair mesmo assim?");
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      unblock();
    };
  }, [dirty, history]);

  if (!flow) return <Box sx={{ height: "100%", display: "grid", placeItems: "center" }}><CircularProgress /></Box>;

  const editingNode = nodes.find(n => n.id === editing);

  return (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1, borderBottom: 1, borderColor: "divider", bgcolor: "background.paper" }}>
        <Button startIcon={<ArrowBack />} color="inherit" onClick={() => history.push("/flowbuilders")}>Fluxos</Button>
        <Typography variant="h6" sx={{ fontSize: 17, flex: 1, minWidth: 0 }} noWrap>{flow.name}</Typography>
        {!flow.active && <Chip size="small" label="Inativo" />}
        {dirty && <Chip size="small" color="warning" variant="outlined" label="Alterações não salvas" />}
        <Button variant="contained" startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />} onClick={save} disabled={saving}>Salvar</Button>
      </Stack>
      <Box sx={{ flex: 1, display: "flex", minHeight: 0 }}>
        <Paper square variant="outlined" sx={{ width: 200, flexShrink: 0, overflowY: "auto", display: { xs: "none", sm: "block" }, borderTop: 0, borderBottom: 0 }}>
          <Typography variant="overline" sx={{ px: 2, display: "block", pt: 1 }} color="text.secondary">Blocos</Typography>
          <Typography variant="caption" sx={{ px: 2, display: "block", mb: 0.5 }} color="text.secondary">Clique ou arraste para o quadro</Typography>
          <List dense disablePadding>
            {PALETTE.map(type => (
              <ListItemButton
                key={type}
                draggable
                onDragStart={e => { e.dataTransfer.setData(DRAG_MIME, type); e.dataTransfer.effectAllowed = "move"; }}
                onClick={() => addNode(type)}
                sx={{ py: 0.5 }}
              >
                <ListItemIcon sx={{ minWidth: 32, color: NODE_TYPES[type].color, "& svg": { fontSize: 20 } }}>{NODE_TYPES[type].icon}</ListItemIcon>
                <ListItemText primary={NODE_TYPES[type].label} primaryTypographyProps={{ fontSize: 13 }} />
              </ListItemButton>
            ))}
          </List>
        </Paper>
        <Box ref={wrapper} sx={{ flex: 1, minWidth: 0 }} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={onDrop}>
          <FlowEditorContext.Provider value={editorActions}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={handleNodesChange}
              onEdgesChange={handleEdgesChange}
              onConnect={onConnect}
              deleteKeyCode={["Delete", "Backspace"]}
              fitView
              fitViewOptions={{ maxZoom: 1 }}
              minZoom={0.2}
              defaultEdgeOptions={{ type: "smoothstep", animated: true }}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={18} size={1} />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable nodeColor={n => NODE_TYPES[n.type]?.color ?? "#999"} style={{ background: theme.palette.background.paper }} />
            </ReactFlow>
          </FlowEditorContext.Provider>
        </Box>
      </Box>
      {editingNode && <NodeEditDialog node={editingNode} lookups={lookups} onClose={() => setEditing(null)} onSave={applyNodeData} />}
    </Box>
  );
};

// Editor visual do fluxo (/flowbuilder/:id)
const FlowBuilderConfig = () => (
  <ReactFlowProvider>
    <Editor />
  </ReactFlowProvider>
);

export default FlowBuilderConfig;
