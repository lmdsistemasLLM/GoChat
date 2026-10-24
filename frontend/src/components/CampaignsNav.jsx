import React from "react";
import { useHistory, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Tab, Tabs } from "@mui/material";

// Submenu de Campanhas: Listagem / Lista de contatos / Configurações (campaigns.subMenus.*)
const tabs = [
  { to: "/campaigns", key: "list" },
  { to: "/contact-lists", key: "listContacts" },
  { to: "/campaigns-config", key: "settings" }
];

const CampaignsNav = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const { pathname } = useLocation();
  const current = tabs.find(tab => pathname.startsWith(tab.to))?.to ?? false;
  return (
    <Tabs value={current} onChange={(_e, to) => history.push(to)} variant="scrollable" sx={{ borderBottom: 1, borderColor: "divider", minHeight: 40 }}>
      {tabs.map(tab => (
        <Tab key={tab.to} value={tab.to} label={t(`campaigns.subMenus.${tab.key}`)} sx={{ minHeight: 40, textTransform: "none" }} />
      ))}
    </Tabs>
  );
};

export default CampaignsNav;
