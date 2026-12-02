import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Briefcase,
  FileText,
  Edit2,
  ExternalLink,
  AlertCircle,
  X,
  Share2,
  Trash2,
  Check,
  Loader2,
} from 'lucide-react';
import {
  fetchHearingById,
  updateHearing,
  deleteHearing,
  fetchCaseById,
} from '../services/dataStorage';
import { StatusBadge } from '../components/StatusBadge';

export function HearingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [hearingRecord, setHearingRecord] = useState(null);
  const [linkedCase, setLinkedCase] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Edit fields
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editStatus, setEditStatus] = useState('Upcoming');
  const [editNotes, setEditNotes] = useState('');

  const loadHearingData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const hearing = await fetchHearingById(id);
      setHearingRecord(hearing);
      if (hearing) {
        setEditDate(hearing.date || '');
        setEditTime(hearing.time || '');
        setEditRoom(hearing.courtRoom || '');
        setEditPurpose(hearing.purpose || '');
        setEditStatus(hearing.status || 'Upcoming');
        setEditNotes(hearing.notes || '');

        if (hearing.caseId) {
          try {
            const caseData = await fetchCaseById(hearing.caseId);
            setLinkedCase(caseData);
          } catch (caseErr) {
            console.warn('Could not load linked case details:', caseErr);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load hearing:', err);
      setError(err.message || 'Failed to load hearing listing.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      loadHearingData();
    }
  }, [id, loadHearingData]);

  if (loading) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <Loader2 className="w-8 h-8 mx-auto text-[var(--accent)] animate-spin" />
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Loading Hearing Details...</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Retrieving cause list listing and case matter particulars.
        </p>
      </div>
    );
  }

  if (!hearingRecord || error) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <AlertCircle className="w-8 h-8 mx-auto text-[var(--danger)]" />
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Hearing Record Not Found</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          {error || 'The requested hearing entry does not exist or has been deleted.'}
        </p>
        <Link
          to="/hearings"
          className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Return to Cause List
        </Link>
      </div>
    );
  }

  const handleQuickStatusChange = async (newStatus) => {
    try {
      const updated = await updateHearing(hearingRecord.id, { status: newStatus });
      setHearingRecord(updated);
      alert(`Hearing status updated to "${newStatus}".`);
    } catch (err) {
      alert(err.message || 'Failed to update hearing status.');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();

    try {
      const updated = await updateHearing(hearingRecord.id, {
        date: editDate,
        time: editTime,
        courtRoom: editRoom,
        purpose: editPurpose,
        status: editStatus,
        notes: editNotes,
      });

      setHearingRecord(updated);
      setIsEditing(false);
      alert('Hearing details updated successfully.');
    } catch (err) {
      alert(err.message || 'Failed to update hearing.');
    }
  };

  const handleDelete = async () => {
    if (confirm(`Are you sure you want to delete hearing listing for:\n"${hearingRecord.caseTitle}" on ${hearingRecord.date}?`)) {
      try {
        await deleteHearing(hearingRecord.id);
        navigate('/hearings');
      } catch (err) {
        alert(err.message || 'Failed to delete hearing.');
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-default)]">
        <Link
          to="/hearings"
          className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Hearings
        </Link>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              setCopyFeedback(true);
              setTimeout(() => setCopyFeedback(false), 2000);
            }}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            {copyFeedback ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" /> Link Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" /> Share
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-2xs"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" />
            {isEditing ? 'Cancel Edit' : 'Edit Hearing'}
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20"
            title="Delete this hearing record"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete
          </button>
        </div>
      </div>

      {/* Main Hearing Card */}
      <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[4px] bg-[var(--bg-subtle)] text-[var(--accent)] border border-[var(--border-default)]">
                {hearingRecord.caseNumber}
              </span>
              <StatusBadge status={hearingRecord.status} />
              <span className="text-xs text-[var(--text-secondary)]">{hearingRecord.court}</span>
            </div>

            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight pt-1">
              {hearingRecord.purpose}
            </h1>
            <p className="text-xs font-medium text-[var(--text-secondary)] font-serif italic">
              In Matter of: <strong className="text-[var(--text-primary)] not-italic">{hearingRecord.caseTitle}</strong>
            </p>
          </div>

          {/* Quick status buttons */}
          <div className="flex sm:flex-col items-center sm:items-end gap-1.5">
            <span className="text-[10px] text-[var(--text-secondary)] uppercase tracking-wider font-mono font-semibold">
              Update Status:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickStatusChange('Upcoming')}
                className={`px-2.5 py-1 text-xs rounded-[4px] border transition-all ${
                  hearingRecord.status === 'Upcoming'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--border-default)] font-medium shadow-2xs'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => handleQuickStatusChange('Completed')}
                className={`px-2.5 py-1 text-xs rounded-[4px] border transition-all ${
                  hearingRecord.status === 'Completed'
                    ? 'bg-[var(--success-solid)] text-[#FFFFFF] border-[var(--success-solid)] font-medium shadow-2xs'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                Completed
              </button>
              <button
                type="button"
                onClick={() => handleQuickStatusChange('Adjourned')}
                className={`px-2.5 py-1 text-xs rounded-[4px] border transition-all ${
                  hearingRecord.status === 'Adjourned'
                    ? 'bg-[var(--danger-solid)] text-[#FFFFFF] border-[var(--danger-solid)] font-medium shadow-2xs'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                Adjourned
              </button>
            </div>
          </div>
        </div>

        {/* Date / Time / Room Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t border-[var(--border-default)] text-xs">
          <div className="p-3.5 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)] space-y-1">
            <span className="text-[var(--text-secondary)] text-[10px] uppercase tracking-wider font-semibold font-mono flex items-center">
              <Calendar className="w-3.5 h-3.5 mr-1 text-[var(--danger)]" /> Hearing Date
            </span>
            <p className="font-semibold text-sm text-[var(--danger)] font-mono">{hearingRecord.date}</p>
          </div>

          <div className="p-3.5 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)] space-y-1">
            <span className="text-[var(--text-secondary)] text-[10px] uppercase tracking-wider font-semibold font-mono flex items-center">
              <Clock className="w-3.5 h-3.5 mr-1 text-[var(--text-secondary)]" /> Cause List Time
            </span>
            <p className="font-semibold text-sm text-[var(--text-primary)]">{hearingRecord.time}</p>
          </div>

          <div className="p-3.5 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)] space-y-1">
            <span className="text-[var(--text-secondary)] text-[10px] uppercase tracking-wider font-semibold font-mono flex items-center">
              <MapPin className="w-3.5 h-3.5 mr-1 text-[var(--text-secondary)]" /> Courtroom Venue
            </span>
            <p className="font-semibold text-sm text-[var(--text-primary)]">{hearingRecord.courtRoom}</p>
          </div>
        </div>

        {/* Proceedings Notes */}
        <div className="pt-2">
          <span className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider font-mono block mb-1">
            Court Proceedings Notes
          </span>
          <div className="p-4 bg-[var(--bg-subtle)]/50 rounded-[6px] border border-[var(--border-default)] text-xs text-[var(--text-primary)] leading-relaxed">
            {hearingRecord.notes || 'No specific courtroom instructions recorded.'}
          </div>
        </div>
      </div>

      {/* Edit Form Drawer */}
      {isEditing && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-md"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-default)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Edit Hearing Listing</h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Date</label>
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                required
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Time</label>
              <input
                type="text"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Court Room</label>
              <input
                type="text"
                value={editRoom}
                onChange={(e) => setEditRoom(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-primary)] font-medium mb-1">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
              >
                <option value="Upcoming">Upcoming</option>
                <option value="Completed">Completed</option>
                <option value="Adjourned">Adjourned</option>
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[var(--text-primary)] font-medium mb-1">Purpose</label>
            <input
              type="text"
              value={editPurpose}
              onChange={(e) => setEditPurpose(e.target.value)}
              required
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
            />
          </div>

          <div className="text-xs">
            <label className="block text-[var(--text-primary)] font-medium mb-1">Proceedings Notes</label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-default)]"
            />
          </div>

          <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[var(--border-default)]">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3.5 py-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] text-xs hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs hover:bg-[var(--btn-primary-hover)] font-medium shadow-2xs"
            >
              Save Changes
            </button>
          </div>
        </form>
      )}

      {/* Associated Case File Section */}
      <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-default)]">
          <div className="flex items-center space-x-2">
            <Briefcase className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
              Linked Case Matter
            </h3>
          </div>

          {linkedCase && (
            <Link
              to={`/cases/${linkedCase.id}`}
              className="inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:text-[var(--text-primary)] transition-colors"
            >
              Open Full Case File <ExternalLink className="w-3.5 h-3.5 ml-1" />
            </Link>
          )}
        </div>

        {linkedCase ? (
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)] font-editorial">{linkedCase.title}</h4>
                <p className="font-mono text-xs text-[var(--accent)] mt-0.5">{linkedCase.caseNumber}</p>
              </div>
              <StatusBadge status={linkedCase.status} />
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {linkedCase.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
                <span className="text-[var(--text-secondary)] text-[10px] uppercase font-mono block">Petitioner:</span>
                <span className="font-semibold text-[var(--text-primary)] text-xs">{linkedCase.petitioner}</span>
              </div>
              <div className="p-3 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
                <span className="text-[var(--text-secondary)] text-[10px] uppercase font-mono block">Respondent:</span>
                <span className="font-semibold text-[var(--text-primary)] text-xs">{linkedCase.respondent}</span>
              </div>
            </div>

            {/* Linked judgments count */}
            {linkedCase.associatedJudgments?.length > 0 && (
              <div className="pt-2 text-xs text-[var(--text-secondary)] flex items-center space-x-1.5">
                <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {linkedCase.associatedJudgments.length} precedent judgments cited in this matter.
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">Associated case record not found.</p>
        )}
      </div>
    </div>
  );
}
