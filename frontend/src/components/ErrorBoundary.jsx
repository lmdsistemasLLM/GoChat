import React from "react";
import { Box, Button, Typography } from "@mui/material";

// Evita tela em branco: mostra o erro da tela e permite recarregar
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error(error, info);
  }

  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box role="alert" sx={{ p: 4, textAlign: "center" }}>
        <Typography variant="h6">Não foi possível carregar esta tela.</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>{String(this.state.error?.message ?? this.state.error)}</Typography>
        <Button variant="contained" onClick={() => window.location.reload()}>Recarregar</Button>
      </Box>
    );
  }
}

export default ErrorBoundary;
