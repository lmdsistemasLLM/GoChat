import { useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../services/socket";

// Assina um evento company-{id}-<entidade>. `entity` pode ser o sufixo ("ticket")
// ou um nome completo via função (companyId => `company${companyId}-tag`).
const useCompanySocket = (entity, handler) => {
  const { user } = useAuth();
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const event = typeof entity === "function" ? entity(user.companyId) : `company-${user.companyId}-${entity}`;
    const fn = data => ref.current(data);
    socket.on(event, fn);
    return () => socket.off(event, fn);
  }, [user?.companyId, entity]);
};

export default useCompanySocket;
