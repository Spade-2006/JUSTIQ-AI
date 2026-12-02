import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/apiClient';

const AuthContext = createContext(null);

function formatUser(apiUser) {
  if (!apiUser) return null;
  return {
    id: apiUser.id,
    name: apiUser.fullName || apiUser.name,
    email: apiUser.email,
    role: apiUser.role,
    accountStatus: apiUser.accountStatus || 'Active',
    barNumber: apiUser.barNumber || 'D/1482/2012',
    barAssociation: apiUser.barAssociation || 'Tis Hazari District Court Bar Association',
    primaryPractice: apiUser.primaryPractice || 'Civil & Commercial Litigation',
    phone: apiUser.phone || '+91 98102 34567',
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const activeUser = await authApi.me();
      setUser(formatUser(activeUser));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('justiq_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('justiq_unauthorized', handleUnauthorized);
  }, [refreshUser]);

  const login = async (email, password) => {
    try {
      localStorage.removeItem('justiq_ui_profile');
    } catch {}
    const loggedInUser = await authApi.login({ email, password });
    setUser(formatUser(loggedInUser));
    return loggedInUser;
  };

  const register = async (fullName, email, password) => {
    try {
      localStorage.removeItem('justiq_ui_profile');
    } catch {}
    const newUser = await authApi.register({ fullName, email, password });
    setUser(formatUser(newUser));
    return newUser;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.warn('Logout network error:', err);
    } finally {
      try {
        localStorage.removeItem('justiq_ui_profile');
      } catch {}
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
