import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { fetchCases, createHearing } from '../services/dataStorage';

export function AddHearing() {
  const navigate = useNavigate();
  const [availableCases, setAvailableCases] = useState([]);

  // Form states
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [hearingDate, setHearingDate] = useState(
    () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [hearingTime, setHearingTime] = useState('10:30 AM');
  const [courtRoom, setCourtRoom] = useState('Court Hall 4, Main Building');
  const [purpose, setPurpose] = useState('Final Arguments & Case Submissions');
  const [status, setStatus] = useState('Upcoming');
  const [notes, setNotes] = useState('');

  // Feedback states
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [newHearingId, setNewHearingId] = useState(null);

  useEffect(() => {
    async function loadCases() {
      try {
        const res = await fetchCases();
        const items = res.items || [];
        setAvailableCases(items);
        if (items.length > 0) {
          setSelectedCaseId(items[0].id);
        }
      } catch (err) {
        console.error('Failed to load cases:', err);
      }
    }
    loadCases();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!selectedCaseId) {
      setError('Please select an existing case for this hearing.');
      return;
    }

    if (!hearingDate) {
      setError('Hearing date is required.');
      return;
    }

    if (!purpose.trim()) {
      setError('Hearing purpose is required.');
      return;
    }

    setIsSubmitting(true);

    try {
      const created = await createHearing({
        caseId: selectedCaseId,
        date: hearingDate,
        time: hearingTime.trim() || '10:30 AM',
        courtRoom: courtRoom.trim() || 'Court Hall',
        purpose: purpose.trim(),
        status,
        notes: notes.trim() || 'Scheduled through hearing management.',
      });

      setSuccess(true);
      setNewHearingId(created.id);
    } catch (err) {
      console.error('Failed to create hearing:', err);
      setError(err.message || 'Failed to schedule hearing.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="pb-4 border-b border-[var(--border-default)] flex items-baseline justify-between">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Schedule New Hearing
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-serif italic">
            Log an upcoming courtroom appearance or list date for an active docket matter.
          </p>
        </div>

        <Link
          to="/hearings"
          className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Hearings
        </Link>
      </div>

      {/* Success Notification */}
      {success && (
        <div className="p-4 rounded-[8px] bg-[var(--success-dot)]/10 border border-[var(--success-dot)]/35 text-[var(--text-primary)] flex items-start space-x-3.5 shadow-2xs">
          <CheckCircle2 className="w-5 h-5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <h4 className="font-bold text-sm text-[var(--text-primary)]">Hearing successfully scheduled</h4>
            <p className="text-[var(--text-secondary)] mt-0.5">
              Scheduled on {hearingDate} at {hearingTime} for purpose "{purpose}".
            </p>
            <div className="mt-3 flex items-center space-x-3">
              <button
                type="button"
                onClick={() => navigate(`/hearings/${newHearingId}`)}
                className="px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all"
              >
                View Hearing Details
              </button>
              <button
                type="button"
                onClick={() => {
                  setSuccess(false);
                  setNotes('');
                }}
                className="text-xs text-[var(--accent)] font-medium hover:underline"
              >
                Schedule another hearing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="p-3.5 rounded-[6px] bg-[var(--danger)]/10 border border-[var(--danger)]/30 text-[var(--danger)] flex items-center space-x-2 text-xs">
          <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
          <p className="font-medium">{error}</p>
        </div>
      )}

      {/* Form */}
      {availableCases.length === 0 ? (
        <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-10 text-center space-y-3 shadow-2xs">
          <AlertCircle className="w-8 h-8 text-[var(--danger)] mx-auto" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">No cases registered yet</h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            You must create a case record before scheduling a courtroom hearing appearance.
          </p>
          <Link
            to="/cases/new"
            className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all"
          >
            Create a Case First
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-5 shadow-2xs">
          {/* Linked Case Dropdown */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1.5 uppercase tracking-wider font-mono">
              1. Select Associated Case File <span className="text-[var(--danger)]">*</span>
            </label>
            <select
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            >
              {availableCases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.caseNumber} — {c.title} ({c.court})
                </option>
              ))}
            </select>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-default)]">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
                Hearing Date <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                type="date"
                value={hearingDate}
                onChange={(e) => setHearingDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
                Hearing Time
              </label>
              <input
                type="text"
                value={hearingTime}
                onChange={(e) => setHearingTime(e.target.value)}
                placeholder="e.g. 10:30 AM"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              />
            </div>
          </div>

          {/* Courtroom Venue & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
                Courtroom / Bench Room
              </label>
              <input
                type="text"
                value={courtRoom}
                onChange={(e) => setCourtRoom(e.target.value)}
                placeholder="e.g. Court Hall 4, Single Bench"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
                Hearing Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              >
                <option value="Upcoming">Upcoming</option>
                <option value="Completed">Completed</option>
                <option value="Adjourned">Adjourned</option>
              </select>
            </div>
          </div>

          {/* Purpose */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
              Purpose of Listing <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Final Arguments / Notice / Evidence Recording"
              required
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1 uppercase tracking-wider font-mono">
              Proceedings Notes / Preparation Directions
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Directions given by the court, witness to be summoned, or specific documents to carry..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-[var(--border-default)]">
            <button
              type="button"
              onClick={() => navigate('/hearings')}
              className="px-4 py-2 text-xs font-medium rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center px-5 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                  Scheduling Listing...
                </>
              ) : (
                'Save Hearing Entry'
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
