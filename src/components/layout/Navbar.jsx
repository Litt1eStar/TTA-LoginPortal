import React from 'react';
import { publicUrl } from '../../utils/publicUrl';
import { useNavigate, useLocation } from 'react-router-dom';
import { usePortal } from '../../context/PortalContext';
import { initials } from '../../utils/formatters';
import { useSlidingIndicator } from '../../hooks/useMotion';
import { MobileTabBar } from './MobileTabBar';
import {
  SquaresFour,
  PaperPlaneTilt,
  ClockCounterClockwise,
  SignOut,
  Certificate,
  CloudArrowUp,
  CloudCheck,
  CloudWarning,
  ShieldCheck,
  TerminalWindow
} from '@phosphor-icons/react';

const SAVE_STATES = {
  saving: { Icon: CloudArrowUp, text: 'กำลังบันทึก…', color: 'var(--text-muted)' },
  saved: { Icon: CloudCheck, text: 'บันทึกแล้ว', color: '#1F7A3D' },
  error: { Icon: CloudWarning, text: 'บันทึกไม่สำเร็จ', color: 'var(--danger)' }
};

// Autosave state: "กำลังบันทึก… / บันทึกแล้ว"; nothing before the first save
const SaveIndicator = ({ state }) => {
  const meta = SAVE_STATES[state];
  if (!meta) return null;
  const { Icon, text, color } = meta;
  return (
    <span
      key={state}
      className="nav-save pop-in"
      role="status"
      aria-live="polite"
      title={text}
      style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 600, color, whiteSpace: 'nowrap' }}
    >
      <Icon size={18} weight="bold" className={state === 'saving' ? 'save-pulse' : undefined} />
      <span className="nav-save-text">{text}</span>
    </span>
  );
};

export const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, activeTrackId, saveState } = usePortal();
  const [navRef, pill] = useSlidingIndicator(location.pathname);

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const isDev = user.role === 'dev';
  const isStaff = isAdmin || isDev;
  // The navbar shows the university's short code (e.g. KMITL); the full name is in the tooltip
  // and on the dashboard. A full Thai name pushed the bar wider than laptop screens.
  const uniCode = (user.universityCode || '').toUpperCase();
  const userLabel = isStaff || !uniCode ? user.name : uniCode;
  const homePath = isDev ? '/dev' : isAdmin ? '/admin' : '/dashboard';
  const navItems = isDev ? [
    { id: 'dev', path: '/dev', label: 'บันทึกการทำงานระบบ (Dev)', icon: TerminalWindow, isActive: location.pathname === '/dev' }
  ] : isAdmin ? [
    { id: 'admin', path: '/admin', label: 'ผู้ดูแลระบบ', icon: ShieldCheck, isActive: location.pathname === '/admin' }
  ] : [
    { id: 'dashboard', path: '/dashboard', label: 'หน้าหลัก', icon: SquaresFour, isActive: location.pathname === '/dashboard' || location.pathname === '/' },
    { id: 'submit', path: `/submit/${activeTrackId || 'theory'}`, label: 'ลงทะเบียน', icon: PaperPlaneTilt, isActive: location.pathname.startsWith('/submit') },
    { id: 'history', path: '/history', label: 'ประวัติการลงทะเบียน', icon: ClockCounterClockwise, isActive: location.pathname === '/history' },
    // Logged-in only; coordinators download their university's certificates (FEEDBACK #5)
    { id: 'certificates', path: '/certificates', label: 'เกียรติบัตร', icon: Certificate, isActive: location.pathname === '/certificates' }
  ];

  const ghostBtn = {
    background: '#FAFAFC',
    border: '1px solid var(--border-light)',
    color: 'var(--text-muted)',
    height: '40px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    fontSize: '14px',
    fontWeight: 600
  };

  return (
    <header className="app-header" style={{
      background: '#FFFFFF',
      borderBottom: '1px solid var(--border-light)',
      position: 'sticky',
      top: 0,
      zIndex: 50,
      boxShadow: '0 1px 4px rgba(27, 29, 41, 0.04)'
    }}>
      <div className="app-container nav-row" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: '72px',
        gap: '20px'
      }}>
        {/* Brand: logo sits on a white tile so its navy lettering stays readable */}
        <button
          type="button"
          onClick={() => navigate(homePath)}
          aria-label="ไปหน้าหลัก"
          className="nav-brand"
          style={{ minHeight: '44px', display: 'flex', alignItems: 'center', gap: '12px', background: 'transparent', padding: 0 }}
        >
          <span style={{ background: '#FFFFFF', borderRadius: '12px', padding: '5px 8px', display: 'flex' }}>
            <img
              src={publicUrl('/assets/ttaa13-logo.png')}
              alt="Thailand Teaching Academy Award 2027"
              style={{ height: '34px', width: 'auto', display: 'block' }}
            />
          </span>
          <span
            className="nav-brand-text"
            style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-dark)', whiteSpace: 'nowrap' }}
          >
            TTA Portal
          </span>
        </button>

        {/* Navigation */}
        <nav ref={navRef} className="slide-track nav-top-links" style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--bg-main)', padding: '4px', borderRadius: '999px' }}>
          {pill && (
            <span
              className="slide-pill"
              aria-hidden="true"
              style={{ width: `${pill.w}px`, height: `${pill.h}px`, transform: `translate(${pill.x}px, ${pill.y}px)` }}
            />
          )}
          {navItems.map(({ id, path, label, icon: Icon, isActive }) => (
            <button
              key={id}
              type="button"
              onClick={() => navigate(path)}
              title={label}
              data-active={isActive}
              aria-current={isActive ? 'page' : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 16px',
                borderRadius: '999px',
                fontSize: '15px',
                whiteSpace: 'nowrap',
                fontWeight: isActive ? 700 : 500,
                color: isActive ? 'var(--text-dark)' : 'var(--text-muted)',
                // The sliding pill draws the active background; fall back to a static one before it is measured
                background: isActive && !pill ? '#FFFFFF' : 'transparent',
                boxShadow: isActive && !pill ? '0 2px 6px rgba(27, 29, 41, 0.1)' : 'none'
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'rgba(27,29,41,0.05)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              <Icon
                key={isActive ? 'on' : 'off'}
                className={isActive ? 'pop-in' : undefined}
                size={19}
                weight={isActive ? 'fill' : 'regular'}
                color={isActive ? 'var(--primary)' : 'currentColor'}
              />
              <span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>

        {/* User & actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {!isStaff && <SaveIndicator state={saveState} />}
          <div
            className="nav-user"
            title={user.university ? `${user.name} · ${user.university}` : user.name}
            style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #FF5F1C 0%, #FF8D20 100%)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '14px'
            }}>
              {initials(user.name)}
            </div>
            <span
              className="nav-user-text"
              style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-dark)', whiteSpace: 'nowrap' }}
            >
              {userLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            title="ออกจากระบบ"
            aria-label="ออกจากระบบ"
            className="nav-logout"
            style={{ ...ghostBtn, padding: '0 14px' }}
          >
            <SignOut size={17} weight="bold" />
            <span className="nav-label" style={{ whiteSpace: 'nowrap' }}>ออกจากระบบ</span>
          </button>
        </div>
      </div>
      {!isStaff && <MobileTabBar items={navItems} />}
    </header>
  );
};
