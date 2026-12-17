import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../services/api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);
const MAX_ALERTS = 60;
const LIVE_OCC_STORAGE_KEY = 'kloudspot_live_occ_v1';
const ALERTS_STORAGE_KEY = 'kloudspot_recent_alerts_v1';

function readSessionJson(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeSessionJson(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage limits
  }
}

export function SocketProvider({ children }) {
  const { isAuthenticated, token } = useAuth();
  const socketRef = useRef(null);

  const [isConnected, setIsConnected] = useState(false);
  const [alerts, setAlerts] = useState(() => readSessionJson(ALERTS_STORAGE_KEY, []));
  const [unreadCount, setUnreadCount] = useState(0);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [liveOccupancyBySite, setLiveOccupancyBySite] = useState(() =>
    readSessionJson(LIVE_OCC_STORAGE_KEY, {})
  );
  const [liveFootfallDeltaBySite, setLiveFootfallDeltaBySite] = useState({});

  const drawerOpenRef = useRef(false);
  useEffect(() => {
    drawerOpenRef.current = alertsDrawerOpen;
  }, [alertsDrawerOpen]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setIsConnected(false);
      setAlerts([]);
      setUnreadCount(0);
      setLiveOccupancyBySite({});
      setLiveFootfallDeltaBySite({});
      try {
        sessionStorage.removeItem(ALERTS_STORAGE_KEY);
        sessionStorage.removeItem(LIVE_OCC_STORAGE_KEY);
      } catch {
        // ignore
      }
      return undefined;
    }

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('connect_error', () => {
      setIsConnected(false);
    });

    socket.on('live_occupancy', (data) => {
      if (!data || !data.siteId) return;
      setLiveOccupancyBySite((prev) => {
        const next = {
          ...prev,
          [data.siteId]: {
            siteId: data.siteId,
            siteOccupancy: Number(data.siteOccupancy ?? data.occupancy ?? 0),
            zoneId: data.zoneId,
            zoneOccupancy: Number(data.zoneOccupancy ?? 0),
            genderCount: data.genderCount || null,
            ts: data.ts || Date.now(),
          },
        };
        writeSessionJson(LIVE_OCC_STORAGE_KEY, next);
        return next;
      });
    });

    socket.on('alert', (data) => {
      if (!data) return;
      const alertItem = {
        id: data.eventId || `${data.ts || Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ts: data.ts || Date.now(),
        direction: data.direction || data.action || 'entry',
        personName: data.personName || 'Visitor',
        severity: (data.severity || 'low').toLowerCase(),
        zoneName: data.zoneName || 'Zone',
        zoneId: data.zoneId || '',
        siteName: data.siteName || '',
        siteId: data.siteId || '',
      };

      setAlerts((prev) => {
        if (prev.some((item) => item.id === alertItem.id)) {
          return prev;
        }
        const next = [alertItem, ...prev].slice(0, MAX_ALERTS);
        writeSessionJson(ALERTS_STORAGE_KEY, next.slice(0, 25));
        return next;
      });

      if (!drawerOpenRef.current) {
        setUnreadCount((prev) => prev + 1);
      }

      if (alertItem.siteId && alertItem.direction === 'entry') {
        setLiveFootfallDeltaBySite((prev) => ({
          ...prev,
          [alertItem.siteId]: (prev[alertItem.siteId] || 0) + 1,
        }));
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [isAuthenticated, token]);

  const openAlertsDrawer = useCallback(() => {
    setAlertsDrawerOpen(true);
    setUnreadCount(0);
  }, []);

  const closeAlertsDrawer = useCallback(() => {
    setAlertsDrawerOpen(false);
  }, []);

  const resetSiteFootfallDelta = useCallback((siteId) => {
    if (!siteId) return;
    setLiveFootfallDeltaBySite((prev) => {
      if (!prev[siteId]) return prev;
      return { ...prev, [siteId]: 0 };
    });
  }, []);

  const value = useMemo(
    () => ({
      isConnected,
      alerts,
      unreadCount,
      alertsDrawerOpen,
      openAlertsDrawer,
      closeAlertsDrawer,
      liveOccupancyBySite,
      liveFootfallDeltaBySite,
      resetSiteFootfallDelta,
    }),
    [
      isConnected,
      alerts,
      unreadCount,
      alertsDrawerOpen,
      openAlertsDrawer,
      closeAlertsDrawer,
      liveOccupancyBySite,
      liveFootfallDeltaBySite,
      resetSiteFootfallDelta,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside a SocketProvider');
  }
  return ctx;
}
