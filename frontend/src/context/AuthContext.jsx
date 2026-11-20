import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check current session on mount via /api/auth/me
  const refreshUser = useCallback(async () => {
    try {
      const activeUser = await authApi.me();
      if (activeUser) {
        setUser({
          id: activeUser.id,
          name: activeUser.fullName || activeUser.name,
          email: activeUser.email,
          role: activeUser.role,
          accountStatus: activeUser.accountStatus,
          barNumber: 'D/1482/2012', // Profile presentation defaults
          barAssociation: 'Tis Hazari District Court Bar Association',
          primaryPractice: 'Civil & Commercial Litigation',
          phone: '+91 98102 34567',
        });
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();

    // Listen for unauthorized events to clear session
    const handleUnauthorized = () => {
      setUser(null);
    };

    window.addEventListener('justiq_unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('justiq_unauthorized', handleUnauthorized);
    };
  }, [refreshUser]);

  const login = async (email, password) => {
    const loggedInUser = await authApi.login({ email, password });
    setUser({
      id: loggedInUser.id,
      name: loggedInUser.fullName || loggedInUser.name,
      email: loggedInUser.email,
      role: loggedInUser.role,
      barNumber: 'D/1482/2012',
      barAssociation: 'Tis Hazari District Court Bar Association',
      primaryPractice: 'Civil & Commercial Litigation',
      phone: '+91 98102 34567',
    });
    return loggedInUser;
  };

  const register = async (fullName, email, password) => {
    const newUser = await authApi.register({ fullName, email, password });
    setUser({
      id: newUser.id,
      name: newUser.fullName || newUser.name,
      email: newUser.email,
      role: newUser.role,
      barNumber: 'D/2026/BAR',
      barAssociation: 'Tis Hazari District Court Bar Association',
      primaryPractice: 'Commercial Litigation',
      phone: '+91 98102 34567',
    });
    return newUser;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.warn('Logout network error:', err);
    } finally {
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
