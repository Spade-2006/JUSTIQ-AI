import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Scale, Lock, Mail, User, Shield, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [barCouncilNumber, setBarCouncilNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setError('Please fill out all mandatory registration fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 8) {
      setError('Password must contain at least 8 characters with letters, numbers, and symbols.');
      return;
    }

    setIsLoading(true);

    try {
      await register(fullName.trim(), email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your information.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="w-12 h-12 rounded-[8px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center mx-auto shadow-md border border-[var(--border-sidebar)]">
          <Scale className="w-6 h-6 text-[var(--accent)]" />
        </div>
        <h2 className="mt-4 font-editorial text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Advocate Registration
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)] font-serif italic">
          Create your verified profile on the JUSTIQ legal workspace
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[var(--bg-surface)] py-8 px-6 sm:rounded-[8px] sm:px-9 border border-[var(--border-default)] shadow-sm space-y-5">
          {error && (
            <div className="p-3.5 rounded-[6px] bg-[var(--danger)]/10 border border-[var(--danger)]/30 text-[var(--danger)] text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
              <div className="flex-1">
                <span>{error}</span>
                {error.includes('already exists') && (
                  <Link to="/login" state={{ email }} className="underline font-semibold ml-1.5 text-[var(--text-primary)] hover:text-[var(--accent)]">
                    Click here to Sign In &rarr;
                  </Link>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                Full Name / Title <span className="text-[var(--danger)]">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="e.g. Adv. Rajesh Sharma"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                Official Email Address <span className="text-[var(--danger)]">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="advocate@bar.org.in"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                Bar Council Enrollment Number
              </label>
              <div className="relative">
                <Shield className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={barCouncilNumber}
                  onChange={(e) => setBarCouncilNumber(e.target.value)}
                  placeholder="e.g. D/1482/2012"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                  Password <span className="text-[var(--danger)]">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono mb-1">
                  Confirm Password <span className="text-[var(--danger)]">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all disabled:opacity-50 mt-2"
            >
              {isLoading ? (
                'Creating Account...'
              ) : (
                <>
                  Complete Registration <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </button>
          </form>

          <div className="pt-2 text-center border-t border-[var(--border-default)]">
            <p className="text-xs text-[var(--text-secondary)]">
              Already registered?{' '}
              <Link to="/login" className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
