import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sitesApi } from '../services/api';
import { useAuth } from './AuthContext';
import { getTranslator } from '../utils/i18n';

const SiteContext = createContext(null);
const SELECTED_SITE_KEY = 'kloudspot_selected_site_id';

export function SiteProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [sites, setSites] = useState([]);
  const [selectedSiteId, setSelectedSiteIdState] = useState(() => {
    try {
      return sessionStorage.getItem(SELECTED_SITE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [sitesLoading, setSitesLoading] = useState(false);
  const [sitesError, setSitesError] = useState('');
  const [dateRange, setDateRange] = useState({
    preset: 'today',
    customYmd: null,
  });
  const [language, setLanguage] = useState('en');

  const fetchSites = useCallback(async (signal) => {
    setSitesLoading(true);
    setSitesError('');
    try {
      const list = await sitesApi.getAll(signal);
      const normalized = Array.isArray(list) ? list : list?.sites || [];
      setSites(normalized);
      setSelectedSiteIdState((prev) => {
        const exists = normalized.some((s) => s.siteId === prev);
        const nextId = exists ? prev : normalized[0]?.siteId || '';
        try {
          if (nextId) sessionStorage.setItem(SELECTED_SITE_KEY, nextId);
        } catch {
          // ignore
        }
        return nextId;
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setSitesError(err?.message || 'Unable to load sites.');
      }
    } finally {
      setSitesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSites([]);
      return undefined;
    }
    const controller = new AbortController();
    fetchSites(controller.signal);
    return () => controller.abort();
  }, [isAuthenticated, fetchSites]);

  const setSelectedSiteId = useCallback((siteId) => {
    setSelectedSiteIdState(siteId);
    try {
      sessionStorage.setItem(SELECTED_SITE_KEY, siteId);
    } catch {
      // ignore
    }
  }, []);

  const selectedSite = useMemo(
    () => sites.find((s) => s.siteId === selectedSiteId) || sites[0] || null,
    [sites, selectedSiteId]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage((prev) => (prev === 'en' ? 'hi' : 'en'));
  }, []);

  const t = useMemo(() => getTranslator(language), [language]);

  const value = useMemo(
    () => ({
      sites,
      selectedSite,
      selectedSiteId: selectedSite?.siteId || selectedSiteId,
      setSelectedSiteId,
      sitesLoading,
      sitesError,
      refreshSites: () => fetchSites(),
      dateRange,
      setDateRange,
      language,
      setLanguage,
      toggleLanguage,
      t,
    }),
    [
      sites,
      selectedSite,
      selectedSiteId,
      setSelectedSiteId,
      sitesLoading,
      sitesError,
      fetchSites,
      dateRange,
      language,
      toggleLanguage,
      t,
    ]
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) {
    throw new Error('useSite must be used inside a SiteProvider');
  }
  return ctx;
}
