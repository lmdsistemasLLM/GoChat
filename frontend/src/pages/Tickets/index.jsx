import React from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Box, Paper, Typography, useMediaQuery, useTheme } from "@mui/material";
import Forum from "@mui/icons-material/ForumOutlined";
import TicketsManager from "../../components/Tickets/TicketsManager";
import Ticket from "../../components/Tickets/Ticket";

// /tickets/:ticketId? — lista à esquerda, conversa à direita
const Tickets = () => {
  const { t } = useTranslation();
  const { ticketId } = useParams();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));

  return (
    <Box sx={{ height: "100%", p: { xs: 0, md: 1.5 }, display: "flex", gap: 1.5, minHeight: 0 }}>
      {(!mobile || !ticketId) && (
        <Paper variant="outlined" sx={{ width: { xs: "100%", md: 380 }, flexShrink: 0, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
          <TicketsManager />
        </Paper>
      )}
      {(!mobile || ticketId) && (
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {ticketId ? (
            <Ticket key={ticketId} ticketId={ticketId} />
          ) : (
            <Box sx={{ flex: 1, display: "grid", placeItems: "center", color: "text.secondary", bgcolor: "chat.bg" }}>
              <Box textAlign="center">
                <Forum sx={{ fontSize: 64, opacity: 0.4 }} />
                <Typography>{t("chat.noTicketMessage")}</Typography>
              </Box>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  );
};

export default Tickets;
