import React from 'react';
import { Dropdown } from 'react-bootstrap';
import { Bell, ChevronDown, LogOut, MapPin, Menu, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSite } from '../../context/SiteContext';
import { useSocket } from '../../context/SocketContext';

function getInitials(user) {
  const source = user?.name || user?.email || 'KS';
  const parts = source.trim().split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function TopNavbar({ onOpenMobileSidebar }) {
  const { user, logout } = useAuth();
  const {
    sites,
    selectedSite,
    setSelectedSiteId,
    sitesLoading,
    language,
    setLanguage,
    t,
  } = useSite();
  const { unreadCount, openAlertsDrawer, isConnected } = useSocket();

  return (
    <header className="ks-topbar">
      <div className="ks-topbar-left">
        <button
          type="button"
          className="ks-mobile-menu-btn"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <span className="ks-brand-title">{t('crowdSolutions')}</span>
        <span className="ks-topbar-divider" aria-hidden="true" />

        <Dropdown className="ks-site-dropdown">
          <Dropdown.Toggle
            id="site-selector-dropdown"
            variant="light"
            className="ks-site-dropdown-btn"
            disabled={sitesLoading && sites.length === 0}
          >
            <MapPin size={15} className="flex-shrink-0 text-secondary" />
            <span className="ks-site-label">
              {selectedSite?.name || (sitesLoading ? 'Loading sites...' : 'Select Site')}
            </span>
            <ChevronDown size={15} className="flex-shrink-0 text-secondary" />
          </Dropdown.Toggle>

          <Dropdown.Menu className="ks-site-dropdown-menu" style={{ fontSize: '0.86rem' }}>
            {sites.length === 0 ? (
              <Dropdown.Item disabled>No sites available</Dropdown.Item>
            ) : (
              sites.map((site) => {
                const isSelected = site.siteId === selectedSite?.siteId;
                return (
                  <Dropdown.Item
                    key={site.siteId}
                    active={isSelected}
                    onClick={() => setSelectedSiteId(site.siteId)}
                    className="d-flex align-items-center justify-content-between py-2"
                    style={
                      isSelected
                        ? { backgroundColor: '#eef6f5', color: '#152e2c', fontWeight: 600 }
                        : undefined
                    }
                  >
                    <div>
                      <div>{site.name}</div>
                      {(site.city || site.country) && (
                        <small className="text-muted">
                          {[site.city, site.country].filter(Boolean).join(', ')}
                        </small>
                      )}
                    </div>
                    {isSelected && <Check size={15} style={{ color: '#4b9691' }} />}
                  </Dropdown.Item>
                );
              })
            )}
          </Dropdown.Menu>
        </Dropdown>
      </div>

      <div className="ks-topbar-right">
        <div className="ks-lang-pill" role="group" aria-label="Language switcher">
          <button
            type="button"
            className={`ks-lang-option ${language === 'en' ? 'active' : ''}`}
            onClick={() => setLanguage('en')}
            aria-pressed={language === 'en'}
            title="English (En)"
          >
            En
          </button>
          <button
            type="button"
            className={`ks-lang-option ${language === 'hi' ? 'active' : ''}`}
            onClick={() => setLanguage('hi')}
            aria-pressed={language === 'hi'}
            title="Hindi (हि)"
          >
            हि
          </button>
        </div>

        <button
          type="button"
          className="ks-bell-btn"
          onClick={openAlertsDrawer}
          aria-label={`Open alerts (${unreadCount} unread)`}
          title={
            isConnected
              ? `Live Alerts (${unreadCount} unread)`
              : 'Live Alerts (reconnecting...)'
          }
        >
          <Bell size={20} strokeWidth={1.8} />
          {unreadCount > 0 && <span className="ks-bell-dot" aria-hidden="true" />}
        </button>

        <Dropdown align="end">
          <Dropdown.Toggle
            as="button"
            type="button"
            id="user-profile-dropdown"
            className="ks-user-avatar p-0"
            aria-label="Account menu"
          >
            {getInitials(user)}
          </Dropdown.Toggle>

          <Dropdown.Menu style={{ minWidth: 210, fontSize: '0.85rem' }}>
            <div className="px-3 py-2 border-bottom">
              <div className="fw-semibold text-dark">{user?.name || 'Operator'}</div>
              {user?.email && <div className="text-muted small text-truncate">{user.email}</div>}
            </div>
            <Dropdown.Item onClick={logout} className="d-flex align-items-center gap-2 py-2 text-danger">
              <LogOut size={15} />
              <span>{t('logout')}</span>
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      </div>
    </header>
  );
}
