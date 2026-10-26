import React, { createContext, memo, useContext } from "react";
import { Handle, Position } from "reactflow";
import { Box, IconButton, Paper, Stack, Tooltip, Typography } from "@mui/material";
import Edit from "@mui/icons-material/EditOutlined";
import ContentCopy from "@mui/icons-material/ContentCopy";
import Delete from "@mui/icons-material/DeleteOutline";
import { NODE_TYPES, summarize } from "./nodeCatalog";

// Ações e listas auxiliares compartilhadas com os nós (editar, duplicar, excluir; nomes de filas/tags...)
export const FlowEditorContext = createContext({ lookups: {}, onEdit: () => undefined, onDuplicate: () => undefined, onDelete: () => undefined });

const handleStyle = color => ({ width: 12, height: 12, background: color, border: "2px solid #fff" });

const FlowNode = ({ id, type, data, selected }) => {
  const def = NODE_TYPES[type];
  const { lookups, onEdit, onDuplicate, onDelete } = useContext(FlowEditorContext);
  const outputs = def.outputs(data);
  const multi = outputs.length > 1 || outputs.some(o => o.label);

  return (
    <Paper
      elevation={selected ? 6 : 2}
      onDoubleClick={() => type !== "start" && onEdit(id)}
      sx={{ width: 240, borderRadius: 2, overflow: "visible", border: 2, borderColor: selected ? def.color : "transparent", position: "relative" }}
    >
      {type !== "start" && <Handle type="target" position={Position.Left} style={handleStyle("#90A4AE")} />}
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1.25, py: 0.75, bgcolor: def.color, color: "#fff", borderRadius: "6px 6px 0 0" }}>
        <Box sx={{ display: "flex", "& svg": { fontSize: 18 } }}>{def.icon}</Box>
        <Typography variant="subtitle2" sx={{ flex: 1, fontSize: 13 }} noWrap>{data.title || def.label}</Typography>
        {type !== "start" && (
          <Stack direction="row" className="nodrag">
            <Tooltip title="Editar"><IconButton size="small" sx={{ color: "inherit", p: 0.25 }} onClick={() => onEdit(id)} aria-label="Editar bloco"><Edit sx={{ fontSize: 16 }} /></IconButton></Tooltip>
            <Tooltip title="Duplicar"><IconButton size="small" sx={{ color: "inherit", p: 0.25 }} onClick={() => onDuplicate(id)} aria-label="Duplicar bloco"><ContentCopy sx={{ fontSize: 16 }} /></IconButton></Tooltip>
            <Tooltip title="Excluir"><IconButton size="small" sx={{ color: "inherit", p: 0.25 }} onClick={() => onDelete(id)} aria-label="Excluir bloco"><Delete sx={{ fontSize: 16 }} /></IconButton></Tooltip>
          </Stack>
        )}
      </Stack>
      <Box sx={{ px: 1.25, py: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          {summarize(type, data, lookups)}
        </Typography>
      </Box>
      {outputs.length === 0 && (
        <Typography variant="caption" color="text.disabled" sx={{ display: "block", px: 1.25, pb: 0.75, fontStyle: "italic" }}>Encerra o fluxo</Typography>
      )}
      {multi ? (
        <Stack sx={{ pb: 0.5 }}>
          {outputs.map(o => (
            <Box key={o.id} sx={{ position: "relative", px: 1.25, py: 0.4, textAlign: "right", borderTop: 1, borderColor: "divider" }}>
              <Typography variant="caption" sx={{ pr: 1 }} noWrap>{o.label}</Typography>
              <Handle type="source" position={Position.Right} id={o.id} style={{ ...handleStyle(def.color), top: "50%" }} />
            </Box>
          ))}
        </Stack>
      ) : outputs.length === 1 && (
        <Handle type="source" position={Position.Right} style={handleStyle(def.color)} />
      )}
    </Paper>
  );
};

export default memo(FlowNode);
