import React, { useEffect, useRef, useState } from "react";
import { Box, IconButton, Modal, Stack, Tooltip, Typography } from "@mui/material";
import Close from "@mui/icons-material/Close";
import Download from "@mui/icons-material/Download";
import Fullscreen from "@mui/icons-material/Fullscreen";
import FullscreenExit from "@mui/icons-material/FullscreenExit";
import RotateRight from "@mui/icons-material/RotateRight";
import toastError from "../../errors/toastError";

// Visualizador de imagem por cima da conversa (fundo desfocado): baixar, tela cheia, girar e fechar
const ImageViewer = ({ open, onClose, src, title }) => {
  const rootRef = useRef(null);
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (open) setRotation(0);
  }, [open, src]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current && Boolean(rootRef.current));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else rootRef.current?.requestFullscreen?.();
  };

  // O arquivo só é entregue com o cookie de sessão; baixado como blob porque o backend é outra origem
  const download = async () => {
    try {
      const res = await fetch(src, { credentials: "include" });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = src.split("/").pop() || "imagem";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toastError(err);
    }
  };

  const sideways = rotation % 180 !== 0;
  const action = (label, icon, onClick) => (
    <Tooltip title={label}>
      <IconButton onClick={onClick} aria-label={label} sx={{ color: "common.white" }}>{icon}</IconButton>
    </Tooltip>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      aria-label={title}
      slotProps={{ backdrop: { sx: { bgcolor: "rgba(0,0,0,.72)", backdropFilter: "blur(6px)" } } }}
    >
      <Box ref={rootRef} sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", outline: "none" }}>
        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ px: 2, py: 0.5, bgcolor: "rgba(0,0,0,.45)", color: "common.white" }}>
          <Typography noWrap sx={{ flex: 1, fontWeight: 600 }}>{title}</Typography>
          {action("Baixar", <Download />, download)}
          {action(fullscreen ? "Sair da tela cheia" : "Tela cheia", fullscreen ? <FullscreenExit /> : <Fullscreen />, toggleFullscreen)}
          {action("Girar", <RotateRight />, () => setRotation(r => r + 90))}
          {action("Fechar", <Close />, onClose)}
        </Stack>
        <Box
          onClick={e => { if (e.target === e.currentTarget) onClose(); }}
          sx={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center", overflow: "hidden", p: 2 }}
        >
          <Box
            component="img"
            src={src}
            alt={title}
            sx={{
              maxWidth: sideways ? "calc(100vh - 96px)" : "100%",
              maxHeight: sideways ? "calc(100vw - 32px)" : "calc(100vh - 96px)",
              objectFit: "contain",
              transform: `rotate(${rotation}deg)`,
              transition: "transform .2s"
            }}
          />
        </Box>
      </Box>
    </Modal>
  );
};

export default ImageViewer;
