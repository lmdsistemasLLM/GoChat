import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useHistory } from "react-router-dom";
import { toast } from "react-toastify";
import { differenceInCalendarDays, parseISO } from "date-fns";
import api, { getToken, onAuthLost, setToken } from "../services/api";
import { disconnectSocket, getSocket } from "../services/socket";
import toastError from "../errors/toastError";
import { i18n } from "../translate/i18n";
import { SHOW_BILLING } from "../config/features";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const history = useHistory();
  const [user, setUser] = useState(null);
  const [isAuth, setIsAuth] = useState(false);
  const [loading, setLoading] = useState(true);

  const clear = useCallback(() => {
    setToken(null);
    disconnectSocket();
    setUser(null);
    setIsAuth(false);
  }, []);

  useEffect(() => onAuthLost(() => {
    clear();
    history.push("/login");
  }), [clear, history]);

  // Restaura a sessão no carregamento (refresh token em cookie)
  useEffect(() => {
    (async () => {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.post("/auth/refresh_token");
        setToken(data.token);
        setUser(data.user);
        setIsAuth(true);
      } catch {
        clear();
      } finally {
        setLoading(false);
      }
    })();
  }, [clear]);

  // Atualiza o usuário logado quando ele é editado
  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const event = `company-${user.companyId}-user`;
    const handler = data => {
      if (data.action === "update" && data.user?.id === user.id) setUser(prev => ({ ...prev, ...data.user }));
    };
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }, [user?.companyId, user?.id]);

  const warnDueDate = u => {
    const due = u?.company?.dueDate;
    if (!SHOW_BILLING || !due || u.super) return;
    const days = differenceInCalendarDays(parseISO(due), new Date());
    if (days < 0) return;
    if (days === 0) toast.warn(i18n.t("auth.dueDate.expirationToday"));
    else if (days <= 5) toast.warn(`${i18n.t("auth.dueDate.expiration")} ${days} ${i18n.t(days === 1 ? "auth.dueDate.day" : "auth.dueDate.days")}`);
  };

  const handleLogin = async credentials => {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", credentials);
      setToken(data.token);
      setUser(data.user);
      setIsAuth(true);
      toast.success(i18n.t("auth.toasts.success"));
      warnDueDate(data.user);
      const overdue = SHOW_BILLING && data.user?.company?.dueDate && !data.user.super && differenceInCalendarDays(parseISO(data.user.company.dueDate), new Date()) < 0;
      history.push(overdue ? "/financeiro-aberto" : data.user.showDashboard === "enabled" || data.user.profile === "admin" ? "/" : "/tickets");
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.delete("/auth/logout");
    } catch {
      /* sessão já expirada */
    }
    clear();
    history.push("/login");
  };

  const refreshUser = async () => {
    const { data } = await api.get("/auth/me");
    setUser(data);
    return data;
  };

  const value = useMemo(
    () => ({ user, isAuth, loading, handleLogin, handleLogout, refreshUser, setUser }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, isAuth, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
