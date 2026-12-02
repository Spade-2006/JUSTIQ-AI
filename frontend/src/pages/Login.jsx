import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Scale, Lock, Mail, Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState(location.state?.email || 'sharma.legal@delhibar.in');
  const [password, setPassword] = useState(location.state?.email ? '' : 'DistrictChamber123!');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(location.state?.message || '');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.');
      return;
    }

    setIsLoading(true);

    try {
      await login(email.trim(), password);
      const destination = location.state?.from?.pathname || '/';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* JUSTIQ Wordmark & Brand Logo */}
        <div className="w-12 h-12 rounded-[8px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center mx-auto shadow-md border border-[var(--border-sidebar)]">
          <Scale className="w-6 h-6 text-[var(--accent)]" />
        </div>
        <h2 className="mt-4 font-editorial text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Sign in to JUSTIQ
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)] font-serif italic">
          AI-Assisted Legal Research & Case Intelligence Platform
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[var(--bg-surface)] py-8 px-6 sm:rounded-[8px] sm:px-9 border border-[var(--border-default)] shadow-sm space-y-5">
          {error && (
            <div className="p-3.5 rounded-[6px] bg-[var(--danger)]/10 border border-[var(--danger)]/30 text-[var(--danger)] text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@bar.org.in"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-[var(--accent)] hover:underline font-medium"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all disabled:opacity-50 mt-1"
            >
              {isLoading ? (
                'Authenticating...'
              ) : (
                <>
                  Sign in to Chambers <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Credentials helper */}
          <div className="p-3.5 bg-[var(--bg-subtle)] rounded-[6px] border border-[var(--border-default)] text-xs text-[var(--text-secondary)] space-y-1 font-mono">
            <span className="font-semibold text-[var(--text-primary)] block">Academic Demo Credentials:</span>
            <p>Email: <code className="text-[var(--text-primary)] font-bold">sharma.legal@delhibar.in</code></p>
            <p>Password: <code className="text-[var(--text-primary)] font-bold">password123</code></p>
          </div>

          <div className="pt-2 text-center border-t border-[var(--border-default)]">
            <p className="text-xs text-[var(--text-secondary)]">
              Don't have an advocate account?{' '}
              <Link to="/register" className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] underline">
                Register here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
