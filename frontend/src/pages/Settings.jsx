import React, { useState, useEffect } from 'react';
import {
  User,
  Cpu,
  Save,
  CheckCircle2,
  Lock,
  LogOut,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { authApi } from '../services/apiClient';
import { getUserProfile, saveUserProfile } from '../services/dataStorage';

export function Settings() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();

  // Load persistent user profile
  const [profile, setProfile] = useState(() => getUserProfile());

  // Profile preferences
  const [name, setName] = useState(user?.name || profile.name || 'Adv. Rajesh Sharma');
  const [email, setEmail] = useState(user?.email || profile.email || 'sharma.legal@delhibar.in');
  const [phone, setPhone] = useState(profile.phone || '+91 98102 34567');
  const [barNumber, setBarNumber] = useState(profile.barNumber || 'D/1482/2012');
  const [barAssociation, setBarAssociation] = useState(profile.barAssociation || 'Tis Hazari District Court Bar Association');
  const [primaryPractice, setPrimaryPractice] = useState(profile.primaryPractice || 'Civil & Criminal Litigation');

  // AI & research preferences
  const [aiModel, setAiModel] = useState('groq-llama-3.3-70b');
  const [detailLevel, setDetailLevel] = useState('standard');
  const [autoExtractCitations, setAutoExtractCitations] = useState(true);
  const [emailHearingReminders, setEmailHearingReminders] = useState(true);

  // Security password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Status feedback
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (user) {
      if (user.name) setName(user.name);
      if (user.email) setEmail(user.email);
    }
  }, [user]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const updated = {
      ...profile,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      barNumber: barNumber.trim(),
      barAssociation: barAssociation.trim(),
      primaryPractice: primaryPractice.trim(),
    };
    saveUserProfile(updated);
    setProfile(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess(false);

    if (!currentPassword || !newPassword) {
      setPasswordError('Please fill in both current and new password fields.');
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setTimeout(() => setPasswordSuccess(false), 4000);
    } catch (err) {
      setPasswordError(err.message || 'Failed to update security credentials.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSignOut = async () => {
    if (confirm('Are you sure you want to sign out of JUSTIQ?')) {
      try {
        await logout();
      } catch (err) {
        console.error('Logout error:', err);
      }
      navigate('/login');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Page Title */}
      <div className="pb-4 border-b border-[var(--border-default)] flex items-baseline justify-between">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Account & Pipeline Preferences
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-serif italic">
            Manage your advocate credentials, AI model pipelines, and chambers settings.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] border border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5 mr-1.5 text-[var(--danger)]" /> Sign Out
        </button>
      </div>

      {savedSuccess && (
        <div className="p-3.5 rounded-[6px] bg-[var(--success-dot)]/10 border border-[var(--success-dot)]/35 text-[var(--text-primary)] text-xs flex items-center space-x-2.5 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          <span className="font-medium">Advocate profile and chambers preferences have been saved and applied across the workspace.</span>
        </div>
      )}

      {/* 1. Advocate Profile Information */}
      <form onSubmit={handleSaveProfile} className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex items-center space-x-2 pb-2.5 border-b border-[var(--border-default)]">
          <User className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
            1. Advocate Profile & Bar Council Credentials
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Full Name & Title</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Official Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Contact Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">
              Bar Council Enrollment Number
            </label>
            <input
              type="text"
              value={barNumber}
              onChange={(e) => setBarNumber(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Bar Association</label>
            <input
              type="text"
              value={barAssociation}
              onChange={(e) => setBarAssociation(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Primary Area of Practice</label>
            <input
              type="text"
              value={primaryPractice}
              onChange={(e) => setPrimaryPractice(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-[var(--border-default)]">
          <button
            type="submit"
            className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" /> Save Profile Details
          </button>
        </div>
      </form>

      {/* 2. AI Summarization & Research Preferences */}
      <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex items-center space-x-2 pb-2.5 border-b border-[var(--border-default)]">
          <Cpu className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
            2. AI Legal Summarization Pipeline Engine
          </h3>
        </div>

        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Pipeline Model</label>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              >
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Legal Fast Briefing)</option>
                <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep Ratio Decidendi Analysis)</option>
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Summary Granularity</label>
              <select
                value={detailLevel}
                onChange={(e) => setDetailLevel(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              >
                <option value="concise">Concise (1-Page Executive Brief)</option>
                <option value="standard">Standard (Comprehensive Rulings & Facts)</option>
                <option value="exhaustive">Exhaustive (Full Precedent Cross-Mapping)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 space-y-2.5 border-t border-[var(--border-default)]">
            <label className="flex items-center space-x-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoExtractCitations}
                onChange={(e) => setAutoExtractCitations(e.target.checked)}
                className="w-4 h-4 text-[var(--text-primary)] rounded-[4px] border-[var(--border-default)]"
              />
              <span className="text-[var(--text-primary)] font-medium">
                Automatically extract cited district precedents, orders & relevant statutory sections
              </span>
            </label>

            <label className="flex items-center space-x-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={emailHearingReminders}
                onChange={(e) => setEmailHearingReminders(e.target.checked)}
                className="w-4 h-4 text-[var(--text-primary)] rounded-[4px] border-[var(--border-default)]"
              />
              <span className="text-[var(--text-primary)] font-medium">
                Receive courtroom hearing alerts 24 hours prior to listing date
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-[var(--border-default)]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[var(--text-primary)] font-medium">Workspace Theme</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Choose Light, Dark, or follow your system appearance ({resolvedTheme === 'dark' ? 'Dark' : 'Light'} active)
                </p>
              </div>
              <div className="inline-flex rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] p-0.5 self-start sm:self-auto">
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
                      onClick={() => setTheme(opt.id)}
                      className={`inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 mr-1.5 ${active ? 'text-[var(--accent)]' : ''}`} />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Security & Password Update */}
      <form onSubmit={handlePasswordUpdate} className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex items-center space-x-2 pb-2.5 border-b border-[var(--border-default)]">
          <Lock className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
            3. Account Security & Credentials
          </h3>
        </div>

        {passwordSuccess && (
          <div className="p-3.5 rounded-[6px] bg-[var(--success-dot)]/10 border border-[var(--success-dot)]/35 text-[var(--text-primary)] text-xs flex items-center space-x-2.5 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <span className="font-medium">Password updated successfully.</span>
          </div>
        )}

        {passwordError && (
          <div className="p-3.5 rounded-[6px] bg-[var(--danger)]/10 border border-[var(--danger)]/30 text-[var(--danger)] flex items-center space-x-2 text-xs">
            <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
            <p className="font-medium">{passwordError}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-primary)] font-medium mb-1">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-[var(--border-default)]">
          <button
            type="submit"
            disabled={isUpdatingPassword}
            className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:border-[var(--accent)] transition-colors disabled:opacity-50"
          >
            {isUpdatingPassword ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin text-[var(--accent)]" />
                Updating...
              </>
            ) : (
              'Update Password'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
