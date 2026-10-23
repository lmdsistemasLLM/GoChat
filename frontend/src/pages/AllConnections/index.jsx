import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Chip, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { Page, Section, SearchField } from "../../components/Page";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { dateTime, formatPhone } from "../../utils/format";

// Super admin: todas as conexões de todas as empresas
const AllConnections = () => {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    api.get("/whatsapp/all").then(({ data }) => setRows(data)).catch(toastError);
  }, []);

  const term = search.toLowerCase();
  const visible = rows.filter(w => !term || w.name.toLowerCase().includes(term) || w.company?.name?.toLowerCase().includes(term) || (w.number ?? "").includes(term));

  return (
    <Page title={t("mainDrawer.listItems.allConnections")} count={visible.length} actions={<SearchField value={search} onChange={setSearch} placeholder={t("pages.common.search")} />}>
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("connections.client")}</TableCell>
                <TableCell>{t("connections.table.name")}</TableCell>
                <TableCell>{t("connections.table.number")}</TableCell>
                <TableCell>{t("connections.table.status")}</TableCell>
                <TableCell>Canal</TableCell>
                <TableCell>{t("connections.table.lastUpdate")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map(w => (
                <TableRow key={w.id} hover>
                  <TableCell>{w.company?.name}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{w.name}</TableCell>
                  <TableCell>{formatPhone(w.number) || "-"}</TableCell>
                  <TableCell><Chip size="small" color={w.status === "CONNECTED" ? "success" : "error"} label={w.status} /></TableCell>
                  <TableCell>{w.channel}</TableCell>
                  <TableCell>{dateTime(w.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
    </Page>
  );
};

export default AllConnections;
