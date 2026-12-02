import React, { useState, useEffect, useRef } from 'react';
import { Menu, Search, Bell, User, LogOut, Settings as SettingsIcon, X, Sun, Moon, Monitor, Check } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { getUserProfile, fetchHearings } from '../services/dataStorage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function Header({ onOpenMobileNav, pageTitle = 'Dashboard' }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [profile, setProfile] = useState(() => getUserProfile());
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showThemeDropdown, setShowThemeDropdown] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadNotif, setUnreadNotif] = useState(true);
  const [nextAlert, setNextAlert] = useState(null);

  const dropdownRef = useRef(null);
  const notifRef = useRef(null);
  const themeRef = useRef(null);
  const mobileSearchRef = useRef(null);

  // Sync profile changes
  useEffect(() => {
    const handleProfileUpdate = () => {
      setProfile(getUserProfile());
    };
    window.addEventListener('justiq_profile_updated', handleProfileUpdate);
    window.addEventListener('storage', handleProfileUpdate);
    return () => {
      window.removeEventListener('justiq_profile_updated', handleProfileUpdate);
      window.removeEventListener('storage', handleProfileUpdate);
    };
  }, []);

  // Fetch upcoming hearing for alert badge scoped to current user
  useEffect(() => {
    if (!user?.id) {
      setNextAlert(null);
      return;
    }
    fetchHearings({ status: 'Upcoming', limit: 1 })
      .then((res) => {
        if (res && res.items && res.items.length > 0) {
          setNextAlert(res.items[0]);
        } else {
          setNextAlert(null);
        }
      })
      .catch(() => {
        setNextAlert(null);
      });
  }, [user?.id]);

  // Click outside to close dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowUserDropdown(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifDropdown(false);
      }
      if (themeRef.current && !themeRef.current.contains(e.target)) {
        setShowThemeDropdown(false);
      }
      if (mobileSearchRef.current && !mobileSearchRef.current.contains(e.target)) {
        setShowMobileSearch(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/judgments?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setShowMobileSearch(false);
    }
  };

  const handleSignOut = async () => {
    setShowUserDropdown(false);
    if (confirm('Sign out of JUSTIQ?')) {
      await logout();
      navigate('/login');
    }
  };

  const displayName = user?.name || profile.name || 'Adv. Advocate';
  const shortName = displayName
    .split(' ')
    .slice(0, 2)
    .join(' ');

  return (
    <header className="sticky top-0 z-30 h-16 bg-[var(--bg-surface)] border-b border-[var(--border-default)] flex items-center justify-between px-4 sm:px-6 shadow-2xs">
      <div className="flex items-center space-x-3 min-w-0">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="p-1.5 -ml-1 text-[var(--text-primary)]/70 rounded-[6px] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] md:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Current page title */}
        <div className="truncate">
          <h1 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Global search & actions */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {/* Desktop Search bar */}
        <form onSubmit={handleSearchSubmit} className="hidden sm:block relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search judgments, citations..."
            className="w-56 md:w-64 lg:w-80 pl-9 pr-3 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] placeholder-[var(--text-primary)]/45 focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
          />
        </form>

        {/* Mobile Search Toggle Button */}
        <div className="sm:hidden relative" ref={mobileSearchRef}>
          <button
            type="button"
            onClick={() => setShowMobileSearch(!showMobileSearch)}
            className="p-2 text-[var(--text-primary)]/75 hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-[6px] transition-colors"
            aria-label="Open search"
          >
            <Search className="w-4 h-4" />
          </button>

          {showMobileSearch && (
            <div className="absolute right-0 top-12 w-72 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] p-2 shadow-lg z-50">
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <Search className="w-3.5 h-3.5 absolute left-2.5 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search judgments, citations..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Theme toggle dropdown */}
        <div className="relative" ref={themeRef}>
          <button
            type="button"
            onClick={() => setShowThemeDropdown(!showThemeDropdown)}
            className="p-2 text-[var(--text-primary)]/75 hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-[6px] border border-transparent hover:border-[var(--border-default)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors"
            title={`Theme: ${theme.charAt(0).toUpperCase() + theme.slice(1)}`}
            aria-label={`Switch theme (current: ${theme})`}
            aria-expanded={showThemeDropdown}
          >
            {resolvedTheme === 'dark' ? <Moon className="w-4 h-4 text-[var(--accent)]" /> : <Sun className="w-4 h-4" />}
          </button>

          {showThemeDropdown && (
            <div className="absolute right-0 mt-2 w-40 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] shadow-lg py-1.5 z-50">
              <div className="px-3 py-1.5 border-b border-[var(--border-default)]">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Appearance
                </span>
              </div>
              {[
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      setShowThemeDropdown(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-primary)]/80 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center space-x-2">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`} />
                      <span>{opt.label}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Notifications dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifDropdown(!showNotifDropdown)}
            className="relative p-2 text-[var(--text-primary)]/75 hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-[6px] border border-transparent hover:border-[var(--border-default)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotif && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[var(--danger)] rounded-full border border-[var(--bg-surface)]" />
            )}
          </button>

          {showNotifDropdown && (
            <div className="absolute right-0 mt-2 w-76 sm:w-80 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] shadow-lg p-3 z-50 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Chambers Alerts</span>
                {unreadNotif && (
                  <button
                    type="button"
                    onClick={() => setUnreadNotif(false)}
                    className="text-[11px] text-[var(--accent)] hover:underline"
                  >
                    Mark as read
                  </button>
                )}
              </div>
              {nextAlert ? (
                <div className="p-2.5 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[var(--text-primary)] truncate">{nextAlert.caseTitle}</p>
                    <span className="text-[10px] text-[var(--accent)] font-mono shrink-0 ml-1">{nextAlert.date}</span>
                  </div>
                  <p className="text-[var(--text-secondary)] text-[11px] leading-relaxed">
                    Listed in {nextAlert.courtRoom} ({nextAlert.time}) for {nextAlert.purpose}.
                  </p>
                </div>
              ) : (
                <div className="p-2.5 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs space-y-1">
                  <p className="font-semibold text-[var(--text-primary)]">Chambers Ingestion</p>
                  <p className="text-[var(--text-secondary)] text-[11px] leading-relaxed">
                    Legal AI synthesis engine is active and ready for PDF document processing.
                  </p>
                </div>
              )}
              <div className="pt-1 text-center border-t border-[var(--border-default)]">
                <Link
                  to="/hearings"
                  onClick={() => setShowNotifDropdown(false)}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  View full court cause list →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User profile menu */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center space-x-2 p-1 sm:p-1.5 sm:pr-2.5 rounded-[6px] border border-transparent hover:border-[var(--border-default)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-all"
            aria-expanded={showUserDropdown}
          >
            <div className="w-7 h-7 rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-xs shrink-0">
              <User className="w-3.5 h-3.5 text-[var(--accent)]" />
            </div>
            <span className="hidden md:inline text-xs font-medium text-[var(--text-primary)] truncate max-w-[120px]">
              {shortName}
            </span>
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 mt-2 w-56 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] shadow-lg py-1.5 z-50">
              <div className="px-3.5 py-2.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/60">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{displayName}</p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{user?.email || profile.email}</p>
              </div>

              <div className="py-1">
                <Link
                  to="/settings"
                  onClick={() => setShowUserDropdown(false)}
                  className="flex items-center px-3.5 py-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  <SettingsIcon className="w-3.5 h-3.5 mr-2 text-[var(--text-secondary)]" />
                  Chambers Preferences
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center px-3.5 py-2 text-xs text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors text-left"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
