import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import { Box, Button, Divider, Drawer, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import HelpOutline from "@mui/icons-material/HelpOutline";
import Close from "@mui/icons-material/Close";
import PlayCircleOutline from "@mui/icons-material/PlayCircleOutline";
import { helpFor } from "./helpContent";
import { startTour } from "./OnboardingTour";

// Botão ? do topo: abre "Como funciona" com a explicação da tela atual (textos em helpContent.js)
const HelpButton = () => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const help = helpFor(pathname);

  return (
    <>
      <Tooltip title="Como funciona esta tela">
        <IconButton data-tour="help" onClick={() => setOpen(true)} aria-label="Como funciona esta tela">
          <HelpOutline />
        </IconButton>
      </Tooltip>
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: { xs: "100%", sm: 400 } } }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.5 }}>
          <HelpOutline color="action" />
          <Typography variant="subtitle1" sx={{ flex: 1, fontWeight: 600 }}>Como funciona</Typography>
          <IconButton onClick={() => setOpen(false)} aria-label="Fechar"><Close /></IconButton>
        </Stack>
        <Divider />
        <Box sx={{ p: 2.5, overflowY: "auto", flex: 1 }}>
          <Typography component="h2" variant="h6" sx={{ mb: 1 }}>{help.title}</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>{help.summary}</Typography>
          {help.steps?.length > 0 && (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Como usar</Typography>
              <Box component="ol" sx={{ pl: 2.5, mt: 0, mb: 2, "& li": { mb: 1, color: "text.secondary", lineHeight: 1.6 } }}>
                {help.steps.map(s => <li key={s}><Typography variant="body2" component="span">{s}</Typography></li>)}
              </Box>
            </>
          )}
          {help.tips?.length > 0 && (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Dicas</Typography>
              <Box component="ul" sx={{ pl: 2.5, mt: 0, "& li": { mb: 1, color: "text.secondary", lineHeight: 1.6 } }}>
                {help.tips.map(s => <li key={s}><Typography variant="body2" component="span">{s}</Typography></li>)}
              </Box>
            </>
          )}
        </Box>
        <Divider />
        <Box sx={{ p: 2 }}>
          <Button fullWidth variant="outlined" startIcon={<PlayCircleOutline />} onClick={() => { setOpen(false); setTimeout(startTour, 250); }}>
            Rever o tour do sistema
          </Button>
        </Box>
      </Drawer>
    </>
  );
};

export default HelpButton;
