import React from "react";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import { useTheme } from "@mui/material";

// Carregado sob demanda (emoji-mart é pesado)
const EmojiPicker = ({ onSelect }) => {
  const theme = useTheme();
  return (
    <Picker
      data={data}
      locale="pt"
      theme={theme.palette.mode}
      previewPosition="none"
      skinTonePosition="none"
      onEmojiSelect={e => onSelect(e.native)}
    />
  );
};

export default EmojiPicker;
