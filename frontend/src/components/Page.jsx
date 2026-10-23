import React from "react";
import { Box, Chip, InputAdornment, Paper, Stack, TextField, Typography } from "@mui/material";
import Search from "@mui/icons-material/Search";

// Contêiner padrão das telas: título (com contador opcional), subtítulo e ações
export const Page = ({ title, count, subtitle, actions, children, fullHeight = false, maxWidth }) => (
  <Box sx={{ p: { xs: 2, md: 3 }, height: fullHeight ? "100%" : "auto", display: "flex", flexDirection: "column", gap: 2, maxWidth, mx: maxWidth ? "auto" : 0 }}>
    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }} justifyContent="space-between">
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography component="h1" variant="h5" sx={{ fontSize: 22 }}>{title}</Typography>
          {count !== undefined && <Chip size="small" label={count} />}
        </Stack>
        {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
      </Box>
      {actions && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap justifyContent={{ xs: "flex-start", sm: "flex-end" }}>
          {actions}
        </Stack>
      )}
    </Stack>
    {children}
  </Box>
);

export const Section = ({ children, sx, ...props }) => (
  <Paper variant="outlined" sx={{ overflow: "hidden", ...sx }} {...props}>{children}</Paper>
);

export const SearchField = ({ value, onChange, placeholder, sx }) => (
  <TextField
    size="small"
    value={value}
    onChange={e => onChange(e.target.value)}
    placeholder={placeholder}
    inputProps={{ "aria-label": placeholder }}
    sx={{ minWidth: 220, ...sx }}
    InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
  />
);

export const EmptyState = ({ title, message, icon, action }) => (
  <Box role="status" sx={{ py: 6, px: 2, textAlign: "center", color: "text.secondary" }}>
    {icon && <Box sx={{ fontSize: 48, mb: 1, "& svg": { fontSize: 48 } }}>{icon}</Box>}
    {title && <Typography variant="subtitle1" color="text.primary">{title}</Typography>}
    {message && <Typography variant="body2">{message}</Typography>}
    {action && <Box sx={{ mt: 2 }}>{action}</Box>}
  </Box>
);
