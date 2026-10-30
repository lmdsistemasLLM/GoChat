import React, { lazy, Suspense } from "react";
import { Switch, Route, Redirect } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "../context/AuthContext";
import MainLayout from "../layout/MainLayout";
import Login from "../pages/Login";
import Signup from "../pages/Signup";
import ErrorBoundary from "../components/ErrorBoundary";

const Dashboard = lazy(() => import("../pages/Dashboard"));
const Privacy = lazy(() => import("../pages/Privacy"));
const Tickets = lazy(() => import("../pages/Tickets"));
const Connections = lazy(() => import("../pages/Connections"));
const Queues = lazy(() => import("../pages/Queues"));
const Users = lazy(() => import("../pages/Users"));
const Contacts = lazy(() => import("../pages/Contacts"));
const Tags = lazy(() => import("../pages/Tags"));
const QuickMessages = lazy(() => import("../pages/QuickMessages"));
const Settings = lazy(() => import("../pages/Settings"));
const Schedules = lazy(() => import("../pages/Schedules"));
const Chat = lazy(() => import("../pages/Chat"));
const Kanban = lazy(() => import("../pages/Kanban"));
const Moments = lazy(() => import("../pages/Moments"));
const Wallets = lazy(() => import("../pages/Wallets"));
const Financeiro = lazy(() => import("../pages/Financeiro"));
const Companies = lazy(() => import("../pages/Companies"));
const AllConnections = lazy(() => import("../pages/AllConnections"));
const MessagesAPI = lazy(() => import("../pages/MessagesAPI"));
const Reports = lazy(() => import("../pages/Reports"));
const Announcements = lazy(() => import("../pages/Announcements"));
const Helps = lazy(() => import("../pages/Helps"));
const Campaigns = lazy(() => import("../pages/Campaigns"));
const CampaignReport = lazy(() => import("../pages/CampaignReport"));
const CampaignsConfig = lazy(() => import("../pages/CampaignsConfig"));
const ContactLists = lazy(() => import("../pages/ContactLists"));
const ContactListItems = lazy(() => import("../pages/ContactListItems"));

const TagsKanban = props => <Tags {...props} kanban />;

const Loading = () => (
  <Box sx={{ height: "100%", display: "grid", placeItems: "center" }}>
    <CircularProgress />
  </Box>
);

// Rota privada com checagem opcional de permissão
const Private = ({ component: Component, allow = () => true, ...rest }) => {
  const { isAuth, user } = useAuth();
  return (
    <Route
      {...rest}
      render={props => {
        if (!isAuth) return <Redirect to={{ pathname: "/login", state: { from: props.location } }} />;
        if (!allow(user)) return <Redirect to="/tickets" />;
        return <Component {...props} />;
      }}
    />
  );
};

const isAdmin = u => u?.profile === "admin" || u?.super;
const plan = (u, flag) => u?.super || u?.company?.plan?.[flag] !== false;
const canCampaign = u => plan(u, "useCampaigns") && (isAdmin(u) || u.showCampaign === "enabled");

const AppRoutes = () => {
  const { isAuth, loading } = useAuth();
  if (loading) return <Loading />;

  return (
    <Switch>
      <Route exact path="/login" render={() => (isAuth ? <Redirect to="/" /> : <Login />)} />
      <Route exact path="/signup" render={() => (isAuth ? <Redirect to="/" /> : <Signup />)} />
      <Route exact path="/privacidade" render={() => <Suspense fallback={<Loading />}><Privacy /></Suspense>} />
      <Route
        path="/"
        render={({ location }) =>
          !isAuth ? (
            <Redirect to="/login" />
          ) : (
            <MainLayout>
              <ErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<Loading />}>
                <Switch>
                  <Private exact path="/" component={Dashboard} allow={u => isAdmin(u) || u.showDashboard === "enabled"} />
                  <Private exact path="/tickets/:ticketId?" component={Tickets} />
                  <Private exact path="/connections" component={Connections} allow={u => isAdmin(u) || u.allowConnections === "enabled"} />
                  <Private exact path="/queues" component={Queues} allow={isAdmin} />
                  <Private exact path="/users" component={Users} allow={isAdmin} />
                  <Private exact path="/contacts" component={Contacts} allow={u => isAdmin(u) || u.showContacts === "enabled"} />
                  <Private exact path="/tags" component={Tags} />
                  <Private exact path="/TagsKanban" component={TagsKanban} allow={u => plan(u, "useKanban")} />
                  <Private exact path="/quick-messages" component={QuickMessages} />
                  <Private exact path="/settings" component={Settings} allow={isAdmin} />
                  <Private exact path="/schedules" component={Schedules} allow={u => plan(u, "useSchedules")} />
                  <Private exact path="/chats/:id?" component={Chat} allow={u => plan(u, "useInternalChat")} />
                  <Private exact path="/Kanban" component={Kanban} allow={u => plan(u, "useKanban")} />
                  <Private exact path="/moments" component={Moments} allow={u => isAdmin(u) || u.allowRealTime === "enabled"} />
                  <Private exact path="/wallets" component={Wallets} allow={isAdmin} />
                  <Private exact path="/financeiro" component={Financeiro} allow={isAdmin} />
                  <Private exact path="/financeiro-aberto" component={Financeiro} />
                  <Private exact path="/companies" component={Companies} allow={u => u.super} />
                  <Private exact path="/allConnections" component={AllConnections} allow={u => u.super} />
                  <Private exact path="/messages-api" component={MessagesAPI} allow={u => isAdmin(u) && plan(u, "useExternalApi")} />
                  <Private exact path="/reports" component={Reports} allow={isAdmin} />
                  <Private exact path="/announcements" component={Announcements} allow={isAdmin} />
                  <Private exact path="/helps" component={Helps} />
                  <Private exact path="/campaigns" component={Campaigns} allow={canCampaign} />
                  <Private exact path="/campaign/:campaignId/report" component={CampaignReport} allow={canCampaign} />
                  <Private exact path="/campaigns-config" component={CampaignsConfig} allow={canCampaign} />
                  <Private exact path="/contact-lists" component={ContactLists} allow={canCampaign} />
                  <Private exact path="/contact-lists/:contactListId/contacts" component={ContactListItems} allow={canCampaign} />
                  <Redirect to="/" />
                </Switch>
              </Suspense>
              </ErrorBoundary>
            </MainLayout>
          )
        }
      />
    </Switch>
  );
};

export default AppRoutes;
