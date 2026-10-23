import React from "react";
import { useTranslation } from "react-i18next";
import { Box, TextField, Typography } from "@mui/material";

const DAYS = [
  ["monday", "Segunda-feira"], ["tuesday", "Terça-feira"], ["wednesday", "Quarta-feira"], ["thursday", "Quinta-feira"],
  ["friday", "Sexta-feira"], ["saturday", "Sábado"], ["sunday", "Domingo"]
];

export const defaultSchedules = () => DAYS.map(([weekdayEn, weekday], i) => ({
  weekday, weekdayEn,
  startTimeA: i < 5 ? "08:00" : "", endTimeA: i < 5 ? "12:00" : "",
  startTimeB: i < 5 ? "13:00" : "", endTimeB: i < 5 ? "18:00" : ""
}));

// Horário de expediente: Turno A e Turno B por dia (queueModal.serviceHours)
const SchedulesForm = ({ value, onChange }) => {
  const { t } = useTranslation();
  const schedules = value?.length ? value : defaultSchedules();

  const update = (index, key, v) => onChange(schedules.map((s, i) => (i === index ? { ...s, [key]: v } : s)));

  return (
    <Box sx={{ overflowX: "auto" }}>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        Deixe o turno em branco para considerar o dia fora do expediente.
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "140px repeat(4, minmax(110px, 1fr))", gap: 1, alignItems: "center", minWidth: 600 }}>
        <Typography variant="caption" fontWeight={600}>{t("queueModal.serviceHours.dayWeek")}</Typography>
        <Typography variant="caption" fontWeight={600}>{t("queueModal.serviceHours.startTimeA")}</Typography>
        <Typography variant="caption" fontWeight={600}>{t("queueModal.serviceHours.endTimeA")}</Typography>
        <Typography variant="caption" fontWeight={600}>{t("queueModal.serviceHours.startTimeB")}</Typography>
        <Typography variant="caption" fontWeight={600}>{t("queueModal.serviceHours.endTimeB")}</Typography>
        {schedules.map((s, i) => (
          <React.Fragment key={s.weekdayEn}>
            <Typography variant="body2">{t(`queueModal.serviceHours.${s.weekdayEn}`)}</Typography>
            {["startTimeA", "endTimeA", "startTimeB", "endTimeB"].map(key => (
              <TextField key={key} type="time" size="small" value={s[key] ?? ""} onChange={e => update(i, key, e.target.value)} inputProps={{ "aria-label": `${s.weekday} ${key}` }} />
            ))}
          </React.Fragment>
        ))}
      </Box>
    </Box>
  );
};

export default SchedulesForm;
