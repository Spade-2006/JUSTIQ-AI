import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  FileText,
  Plus,
  ExternalLink,
  AlertCircle,
  Bookmark,
  Share2,
  Trash2,
  X,
  Scale,
  Edit2,
  Check,
  Loader2,
} from 'lucide-react';
import {
  fetchCaseById,
  updateCase,
  deleteCase,
  fetchJudgments,
  createHearing,
} from '../services/dataStorage';
import { StatusBadge } from '../components/StatusBadge';

export function CaseDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [caseRecord, setCaseRecord] = useState(null);
  const [availableJudgments, setAvailableJudgments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal / Interaction states for adding judgment & hearing
  const [showAddHearingModal, setShowAddHearingModal] = useState(false);
  const [showAddJudgmentModal, setShowAddJudgmentModal] = useState(false);

  // New hearing form fields
  const [newHearingDate, setNewHearingDate] = useState(() => {
    const twoWeeksLater = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    return twoWeeksLater.toISOString().split('T')[0];
  });
  const [newHearingTime, setNewHearingTime] = useState('11:00 AM');
  const [newHearingRoom, setNewHearingRoom] = useState('Court Hall 4');
  const [newHearingPurpose, setNewHearingPurpose] = useState('Oral Arguments');
  const [newHearingNotes, setNewHearingNotes] = useState('');

  // Selected judgment to associate
  const [selectedJudgmentId, setSelectedJudgmentId] = useState('');

  // Case saved bookmark state
  const [isSaved, setIsSaved] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Edit Case Details Modal state
  const [showEditCaseModal, setShowEditCaseModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCourt, setEditCourt] = useState('');
  const [editPetitioner, setEditPetitioner] = useState('');
  const [editRespondent, setEditRespondent] = useState('');
  const [editStatus, setEditStatus] = useState('Active');
  const [editDescription, setEditDescription] = useState('');

  const loadCaseData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [caseData, judgmentsRes] = await Promise.all([
        fetchCaseById(id),
        fetchJudgments().catch(() => ({ items: [] })),
      ]);
      setCaseRecord(caseData);
      setAvailableJudgments(judgmentsRes.items || []);
      if (caseData) {
        setEditTitle(caseData.title || '');
        setEditCourt(caseData.court || '');
        setEditPetitioner(caseData.petitioner || '');
        setEditRespondent(caseData.respondent || '');
        setEditStatus(caseData.status || 'Active');
        setEditDescription(caseData.description || '');
      }
    } catch (err) {
      console.error('Failed to load case docket:', err);
      setError(err.message || 'Failed to load case docket.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      loadCaseData();
    }
  }, [id, loadCaseData]);

  if (loading) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <Loader2 className="w-8 h-8 mx-auto text-[var(--accent)] animate-spin" />
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Loading Case Docket...</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Retrieving court matters, cause list listings, and associated precedents.
        </p>
      </div>
    );
  }

  if (!caseRecord || error) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <AlertCircle className="w-8 h-8 mx-auto text-[var(--danger)]" />
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Case Record Not Found</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          {error || 'The requested case file does not exist or has been deleted from your workspace.'}
        </p>
        <Link
          to="/cases"
          className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Return to Docket
        </Link>
      </div>
    );
  }

  const handleToggleBookmark = () => {
    setIsSaved((prev) => !prev);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const handleUpdateCase = async (e) => {
    e.preventDefault();
    if (!editTitle.trim() || !editPetitioner.trim() || !editRespondent.trim()) return;

    try {
      const updated = await updateCase(caseRecord.id, {
        title: editTitle.trim(),
        court: editCourt,
        petitioner: editPetitioner.trim(),
        respondent: editRespondent.trim(),
        status: editStatus,
        description: editDescription.trim(),
      });
      setCaseRecord(updated);
      setShowEditCaseModal(false);
    } catch (err) {
      alert(err.message || 'Failed to update case file.');
    }
  };

  const handleSaveHearing = async (e) => {
    e.preventDefault();
    if (!newHearingDate) return;

    try {
      await createHearing({
        caseId: caseRecord.id,
        date: newHearingDate,
        time: newHearingTime,
        courtRoom: newHearingRoom,
        purpose: newHearingPurpose,
        status: 'Upcoming',
        notes: newHearingNotes.trim() || 'Next scheduled appearance.',
      });

      const refreshed = await fetchCaseById(caseRecord.id);
      setCaseRecord(refreshed);
      setShowAddHearingModal(false);
      alert('New hearing scheduled and recorded in case history.');
    } catch (err) {
      alert(err.message || 'Failed to schedule hearing.');
    }
  };

  const handleLinkJudgment = async (e) => {
    e.preventDefault();
    if (!selectedJudgmentId) return;

    const foundJud = availableJudgments.find((j) => j.id === selectedJudgmentId);
    if (!foundJud) return;

    const alreadyLinked = (caseRecord.associatedJudgments || []).some(
      (j) => j.id === selectedJudgmentId
    );

    if (alreadyLinked) {
      alert('This judgment is already associated with this case file.');
      return;
    }

    try {
      const currentIds = (caseRecord.associatedJudgments || []).map((j) => j.id || j._id);
      const updated = await updateCase(caseRecord.id, {
        relatedJudgments: [...currentIds, selectedJudgmentId],
      });
      setCaseRecord(updated);
      setShowAddJudgmentModal(false);
      setSelectedJudgmentId('');
      alert(`Linked "${foundJud.citation || foundJud.title}" to this case.`);
    } catch (err) {
      alert(err.message || 'Failed to link judgment.');
    }
  };

  const handleDelete = async () => {
    if (confirm(`Are you sure you want to delete case file:\n"${caseRecord.title}"?`)) {
      try {
        await deleteCase(caseRecord.id);
        navigate('/cases');
      } catch (err) {
        alert(err.message || 'Failed to delete case.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Action Controls */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-default)]">
        <Link
          to="/cases"
          className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Docket
        </Link>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleToggleBookmark}
            className={`inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border transition-colors ${
              isSaved
                ? 'bg-[var(--accent)]/15 text-[var(--accent-text)] border-[var(--accent)]/50 font-semibold'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 mr-1.5 ${isSaved ? 'fill-current text-[var(--accent)]' : ''}`} />
            {isSaved ? 'Bookmarked' : 'Save'}
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
            onClick={() => {
              setEditTitle(caseRecord.title);
              setEditCourt(caseRecord.court);
              setEditPetitioner(caseRecord.petitioner);
              setEditRespondent(caseRecord.respondent);
              setEditStatus(caseRecord.status);
              setEditDescription(caseRecord.description || '');
              setShowEditCaseModal(true);
            }}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" /> Edit Docket
          </button>

          <button
            type="button"
            onClick={() => setShowAddHearingModal(true)}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" /> Schedule Hearing
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20"
            title="Delete this case record"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5 text-[var(--danger)]" /> Delete
          </button>
        </div>
      </div>

      {/* Case Header & Overview Card */}
      <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[4px] bg-[var(--bg-subtle)] text-[var(--accent)] border border-[var(--border-default)]">
                {caseRecord.caseNumber}
              </span>
              <StatusBadge status={caseRecord.status} />
              <span className="text-xs text-[var(--text-secondary)] font-medium flex items-center">
                <Scale className="w-3 h-3 mr-1" />
                {caseRecord.court}
              </span>
            </div>

            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight pt-1">
              {caseRecord.title}
            </h1>

            <p className="text-xs sm:text-sm text-[var(--text-primary)]/80 pt-1 leading-relaxed">
              {caseRecord.description}
            </p>
          </div>
        </div>

        {/* Parties Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t border-[var(--border-default)] text-xs">
          <div className="p-3.5 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
            <span className="text-[var(--text-secondary)] block text-[10px] uppercase tracking-wider font-semibold font-mono">
              Petitioner / Plaintiff (Represented)
            </span>
            <span className="font-bold text-sm text-[var(--text-primary)] block mt-0.5 font-editorial">
              {caseRecord.petitioner}
            </span>
            <span className="text-[10px] text-[var(--text-secondary)] block mt-0.5">Appearing Counsel: Chambers Representation</span>
          </div>

          <div className="p-3.5 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
            <span className="text-[var(--text-secondary)] block text-[10px] uppercase tracking-wider font-semibold font-mono">
              Respondent / Defendant (Opposite)
            </span>
            <span className="font-bold text-sm text-[var(--text-primary)] block mt-0.5 font-editorial">
              {caseRecord.respondent}
            </span>
            <span className="text-[10px] text-[var(--text-secondary)] block mt-0.5">Opposite Party</span>
          </div>
        </div>
      </div>

      {/* Main Content: Left (Upcoming Hearing & Hearing Timeline) | Right (Associated Judgments) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Hearing Schedule & Timeline */}
        <div className="lg:col-span-2 space-y-6">
          {/* Upcoming Hearing Banner Card */}
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-5 space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-default)]">
              <div className="flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-[var(--danger)]" />
                <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
                  Upcoming Hearing Listing
                </h3>
              </div>
              <StatusBadge status={caseRecord.status === 'Closed' ? 'Completed' : 'Upcoming'} />
            </div>

            {caseRecord.status === 'Closed' || !caseRecord.nextHearing || caseRecord.nextHearing === 'None' ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No pending appearance date scheduled. Click "Schedule Hearing" above to log a new listing date.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                <div className="space-y-0.5">
                  <span className="text-[var(--text-secondary)] text-[10px] block font-mono uppercase tracking-wider">Date & Time:</span>
                  <div className="flex items-center font-semibold text-[var(--danger)]">
                    <Clock className="w-3.5 h-3.5 mr-1" />
                    <span>{caseRecord.nextHearing} ({caseRecord.nextHearingTime || '10:30 AM'})</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[var(--text-secondary)] text-[10px] block font-mono uppercase tracking-wider">Courtroom Venue:</span>
                  <div className="flex items-center font-medium text-[var(--text-primary)]">
                    <MapPin className="w-3.5 h-3.5 mr-1 text-[var(--text-secondary)]" />
                    <span>{caseRecord.courtRoom || 'Main Bench'}</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[var(--text-secondary)] text-[10px] block font-mono uppercase tracking-wider">Purpose:</span>
                  <span className="font-semibold text-[var(--accent)] block">
                    {caseRecord.purpose || 'Oral Arguments'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Hearing History Timeline */}
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-5 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-default)]">
              <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
                Proceedings & Hearing History ({caseRecord.hearings?.length || 0})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddHearingModal(true)}
                className="inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Entry
              </button>
            </div>

            {caseRecord.hearings && caseRecord.hearings.length > 0 ? (
              <div className="space-y-3">
                {caseRecord.hearings.map((h, idx) => (
                  <div
                    key={h.id || idx}
                    className="p-3.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-xs text-[var(--text-primary)]">
                          {h.date}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">at {h.time}</span>
                        <span className="text-[11px] text-[var(--text-secondary)]">({h.courtRoom})</span>
                      </div>
                      <StatusBadge status={h.status} />
                    </div>

                    <p className="text-xs font-medium text-[var(--accent)]">{h.purpose}</p>

                    {h.notes && (
                      <p className="text-xs text-[var(--text-primary)]/80 pt-1 border-t border-[var(--border-default)]/70">
                        {h.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">No hearing history recorded for this matter yet.</p>
            )}
          </div>
        </div>

        {/* Right Column (1 Col): Associated Precedents & Judgments */}
        <div className="space-y-6">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-5 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-default)]">
              <div className="flex items-center space-x-1.5">
                <FileText className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
                  Cited Judgments ({caseRecord.associatedJudgments?.length || 0})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddJudgmentModal(true)}
                className="inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> Link
              </button>
            </div>

            {caseRecord.associatedJudgments && caseRecord.associatedJudgments.length > 0 ? (
              <div className="space-y-2.5">
                {caseRecord.associatedJudgments.map((jud) => (
                  <div
                    key={jud.id}
                    onClick={() => navigate(`/judgments/${jud.id}`)}
                    className="p-3 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--accent)] bg-[var(--bg-subtle)]/40 hover:bg-[var(--bg-elevated)] transition-all cursor-pointer space-y-1 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[var(--text-primary)] line-clamp-1">
                        {jud.title}
                      </p>
                      <ExternalLink className="w-3 h-3 text-[var(--text-secondary)] shrink-0 ml-1" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>{jud.court}</span>
                      <span className="font-mono text-[var(--accent)] font-medium">{jud.citation}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-5 text-center rounded-[6px] border border-dashed border-[var(--border-default)] text-xs text-[var(--text-secondary)] space-y-2">
                <p>No judgments linked to this case file yet.</p>
                <button
                  type="button"
                  onClick={() => setShowAddJudgmentModal(true)}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="w-3 h-3 mr-1 text-[var(--accent)]" /> Link Precedent Judgment
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Edit Case Details */}
      {showEditCaseModal && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Edit Case Docket</h3>
              <button
                type="button"
                onClick={() => setShowEditCaseModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateCase} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Case Title *</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">District Court Division</label>
                  <select
                    value={editCourt}
                    onChange={(e) => setEditCourt(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  >
                    <option value="Principal District & Sessions Court, Central">Principal District & Sessions Court, Central</option>
                    <option value="District Court Tis Hazari, West">District Court Tis Hazari, West</option>
                    <option value="District Court Saket, South">District Court Saket, South</option>
                    <option value="District Court Patiala House, New Delhi">District Court Patiala House, New Delhi</option>
                    <option value="District Court Karkardooma, East">District Court Karkardooma, East</option>
                    <option value="District Court Rohini, North">District Court Rohini, North</option>
                    <option value="District Commercial Court, Central">District Commercial Court, Central</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Matter Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Adjourned">Adjourned</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Petitioner *</label>
                  <input
                    type="text"
                    value={editPetitioner}
                    onChange={(e) => setEditPetitioner(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Respondent *</label>
                  <input
                    type="text"
                    value={editRespondent}
                    onChange={(e) => setEditRespondent(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Summary / Matter Notes</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[var(--border-default)]">
                <button
                  type="button"
                  onClick={() => setShowEditCaseModal(false)}
                  className="px-3.5 py-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] font-medium shadow-2xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Hearing */}
      {showAddHearingModal && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Schedule / Record Hearing</h3>
              <button
                type="button"
                onClick={() => setShowAddHearingModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHearing} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Hearing Date</label>
                <input
                  type="date"
                  value={newHearingDate}
                  onChange={(e) => setNewHearingDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Time</label>
                  <input
                    type="text"
                    value={newHearingTime}
                    onChange={(e) => setNewHearingTime(e.target.value)}
                    placeholder="10:30 AM"
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Court Room</label>
                  <input
                    type="text"
                    value={newHearingRoom}
                    onChange={(e) => setNewHearingRoom(e.target.value)}
                    placeholder="Hall 4"
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Purpose / Listing Item</label>
                <input
                  type="text"
                  value={newHearingPurpose}
                  onChange={(e) => setNewHearingPurpose(e.target.value)}
                  placeholder="e.g. Evidence / Arguments / Admission"
                  required
                  className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Proceedings Notes</label>
                <textarea
                  rows={2}
                  value={newHearingNotes}
                  onChange={(e) => setNewHearingNotes(e.target.value)}
                  placeholder="Notes from court or preparation directions..."
                  className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[var(--border-default)]">
                <button
                  type="button"
                  onClick={() => setShowAddHearingModal(false)}
                  className="px-3.5 py-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] font-medium shadow-2xs"
                >
                  Save Hearing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Judgment */}
      {showAddJudgmentModal && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Link Precedent Judgment</h3>
              <button
                type="button"
                onClick={() => setShowAddJudgmentModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLinkJudgment} className="space-y-3.5 text-xs">
              {availableJudgments.length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--text-secondary)]">
                  No judgments available in your library yet.{' '}
                  <Link to="/judgments/upload" className="text-[var(--accent)] font-semibold underline">
                    Upload a judgment first
                  </Link>.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[var(--text-primary)] font-medium mb-1">
                      Select Judgment from Library
                    </label>
                    <select
                      value={selectedJudgmentId}
                      onChange={(e) => setSelectedJudgmentId(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">-- Choose Judgment --</option>
                      {availableJudgments.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.citation} · {j.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Linking associates the judgment summary and ratio decidendi to this case file for courtroom preparation.
                  </p>

                  <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[var(--border-default)]">
                    <button
                      type="button"
                      onClick={() => setShowAddJudgmentModal(false)}
                      className="px-3.5 py-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!selectedJudgmentId}
                      className="px-4 py-1.5 rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] font-medium disabled:opacity-50 shadow-2xs"
                    >
                      Link Judgment
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
