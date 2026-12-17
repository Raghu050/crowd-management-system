import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Maximize2, Menu, Power } from 'lucide-react';
import { KloudspotLogo, GeometricMeshOverlay } from '../common/KloudspotLogo';
import { useAuth } from '../../context/AuthContext';
import { useSite } from '../../context/SiteContext';

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { logout } = useAuth();
  const { t } = useSite();

  return (
    <>
      {mobileOpen && (
        <div
          className="d-lg-none position-fixed top-0 start-0 w-100 h-100"
          style={{ background: 'rgba(0,0,0,0.4)', zIndex: 1025 }}
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`ks-sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
        aria-label="Primary Sidebar Navigation"
      >
        <GeometricMeshOverlay className="ks-sidebar-mesh" />

        <div className="ks-sidebar-top">
          <div className="ks-sidebar-brand">
            {!collapsed && <KloudspotLogo showText height={25} />}
            <button
              type="button"
              className="ks-sidebar-toggle"
              onClick={() => {
                if (window.innerWidth < 992) {
                  onCloseMobile();
                } else {
                  onToggleCollapse();
                }
              }}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Menu size={18} strokeWidth={2} />
            </button>
          </div>

          <nav className="ks-nav-list">
            <NavLink
              to="/overview"
              onClick={onCloseMobile}
              className={({ isActive }) => `ks-nav-item ${isActive ? 'active' : ''}`}
              title={t('overview')}
            >
              <Home size={18} strokeWidth={1.9} />
              {!collapsed && <span>{t('overview')}</span>}
            </NavLink>

            <NavLink
              to="/entries"
              onClick={onCloseMobile}
              className={({ isActive }) => `ks-nav-item ${isActive ? 'active' : ''}`}
              title={t('crowdEntries')}
            >
              <span
                className="d-inline-flex align-items-center justify-content-center"
                style={{
                  width: 18,
                  height: 18,
                  border: '1.5px solid currentColor',
                  borderRadius: 4,
                }}
              >
                <Maximize2 size={11} strokeWidth={2.1} />
              </span>
              {!collapsed && <span>{t('crowdEntries')}</span>}
            </NavLink>
          </nav>
        </div>

        <div className="ks-sidebar-footer">
          <button
            type="button"
            className="ks-logout-btn"
            onClick={logout}
            title={t('logout')}
          >
            <Power size={18} strokeWidth={1.9} />
            {!collapsed && <span>{t('logout')}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
