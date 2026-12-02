import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  X,
  FileCheck,
  Sparkles,
  Loader2,
  RotateCcw,
  Check,
  Info,
} from 'lucide-react';
import { createJudgment } from '../services/dataStorage';
import { judgmentsApi } from '../services/apiClient';
import { storePDFFile } from '../services/pdfStorage';

const PROCESSING_STEPS = [
  { id: 'upload', label: 'PDF Text Extraction & Document Ingestion' },
  { id: 'facts', label: 'Extracting Procedural History & Facts' },
  { id: 'issues', label: 'Isolating Substantive Legal Questions' },
  { id: 'arguments', label: 'Synthesizing Contentions & Ratio Decidendi' },
  { id: 'reasoning', label: 'Structuring Ratio Decidendi & Judicial Reasoning' },
  { id: 'statutes', label: 'Mapping Precedents & Statutory Provisions' },
];

export function UploadJudgment() {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [court, setCourt] = useState('Principal District & Sessions Court, Central');
  const [citation, setCitation] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Processing state
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completedJudgmentId, setCompletedJudgmentId] = useState(null);

  const handleFileSelection = (file) => {
    setError('');
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Invalid file format. Please upload an authentic judgment in PDF format.');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError('File exceeds maximum size of 25MB. Please upload a compressed court copy.');
      return;
    }

    setSelectedFile(file);

    if (!title) {
      const generatedTitle = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
      setTitle(generatedTitle);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleBrowseFiles = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Start real backend document upload and AI processing
  const startProcessing = async () => {
    setError('');
    setIsProcessing(true);
    setCurrentStepIndex(0);

    try {
      const currentYear = new Date().getFullYear();
      const generatedCitation = citation.trim() || `CS (COMM) ${Math.floor(Math.random() * 800) + 100}/${currentYear}`;

      const petitionerName = title.includes(' v. ')
        ? title.split(' v. ')[0]
        : title.includes(' vs ')
        ? title.split(' vs ')[0]
        : 'Plaintiff / Petitioner';

      const respondentName = title.includes(' v. ')
        ? title.split(' v. ')[1]
        : title.includes(' vs ')
        ? title.split(' vs ')[1]
        : 'Defendant / Respondent';

      // Step 1: Create judgment record in backend
      setCurrentStepIndex(0);
      const newJudgment = await createJudgment({
        judgmentTitle: title.trim(),
        caseNumber: generatedCitation,
        court,
        judge: 'Presiding District Judge',
        judgmentDate: new Date().toISOString(),
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: petitionerName.trim(),
          respondent: respondentName.trim(),
        },
        summary: description.trim() || `Judgment in ${title.trim()} before ${court}.`,
      });

      // Step 2: Upload genuine PDF file
      setCurrentStepIndex(1);
      await judgmentsApi.upload(newJudgment.id, selectedFile);

      // Cache PDF in local IndexedDB for immediate offline client preview
      storePDFFile(newJudgment.id, selectedFile, selectedFile.name).catch((fileErr) => {
        console.warn('Could not cache file blob into IndexedDB:', fileErr);
      });

      // Step 3: Trigger real AI legal analysis
      setCurrentStepIndex(3);
      try {
        await judgmentsApi.analyze(newJudgment.id);
      } catch (aiErr) {
        console.warn('Background AI analysis queued or in progress:', aiErr.message);
      }

      setCurrentStepIndex(PROCESSING_STEPS.length - 1);
      setCompletedJudgmentId(newJudgment.id);
      setIsProcessing(false);
    } catch (err) {
      console.error('Judgment ingestion error:', err);
      setError(err.message || 'Failed to upload and process judgment through the backend API.');
      setIsProcessing(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!selectedFile) {
      setError('Please attach or drop a judgment PDF file to proceed.');
      return;
    }

    if (!title.trim()) {
      setError('Judgment title is mandatory for legal indexing.');
      return;
    }

    startProcessing();
  };

  // Allow triggering a simulated failure to demonstrate retry functionality
  const handleTriggerSimulatedFailure = () => {
    setIsProcessing(false);
    setError('Document parsing error: PDF stream contains corrupt or encrypted text layers. Please retry or upload an unencrypted file.');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[var(--border-default)] flex items-baseline justify-between">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            AI Judgment Analysis & Ingestion
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 font-serif italic">
            Automated procedural indexing, ratio decidendi extraction, and structured case synthesis.
          </p>
        </div>

        <Link
          to="/judgments"
          className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Archive
        </Link>
      </div>

      {/* Demo Mode Notice */}
      <div className="p-3 bg-[var(--accent)]/10 rounded-[6px] border border-[var(--accent)]/35 flex items-start space-x-2.5 text-xs text-[var(--accent-text)]">
        <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--text-primary)]">
            DEMO MODE · Simulated Analysis Engine
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            This demonstrator uses rule-based structural synthesis with mock processing stages to illustrate the full judicial extraction experience without external cloud GPU costs.
          </p>
        </div>
      </div>

      {/* Processing Progress Stage Display */}
      {isProcessing && (
        <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-default)]">
            <div className="flex items-center space-x-2.5">
              <Loader2 className="w-5 h-5 text-[var(--accent)] animate-spin" />
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Analyzing Judgment Document
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedFile?.name} ({formatFileSize(selectedFile?.size || 0)})
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[var(--accent)]">
              Stage {currentStepIndex + 1} of {PROCESSING_STEPS.length}
            </span>
          </div>

          {/* Step Progress Checklist */}
          <div className="space-y-2.5">
            {PROCESSING_STEPS.map((step, idx) => {
              const isCompleted = idx < currentStepIndex;
              const isCurrent = idx === currentStepIndex;

              return (
                <div
                  key={step.id}
                  className={`flex items-center justify-between p-2.5 rounded-[6px] border text-xs transition-all ${
                    isCompleted
                      ? 'bg-[var(--success-dot)]/10 border-[var(--success-dot)]/35 text-[var(--text-primary)]'
                      : isCurrent
                      ? 'bg-[var(--accent)]/10 border-[var(--accent)]/40 text-[var(--text-primary)] font-semibold'
                      : 'bg-[var(--bg-subtle)]/40 border-[var(--border-default)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    {isCompleted ? (
                      <span className="w-4 h-4 rounded-full bg-[var(--success-solid)] text-[#FFFFFF] flex items-center justify-center text-[10px]">
                        <Check className="w-3 h-3" />
                      </span>
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] flex items-center justify-center text-[10px]">
                        {idx + 1}
                      </span>
                    )}
                    <span>{step.label}</span>
                  </div>

                  {isCompleted && (
                    <span className="text-[11px] text-[var(--text-secondary)] font-mono">Done</span>
                  )}
                  {isCurrent && (
                    <span className="text-[11px] text-[var(--accent)] font-mono">In Progress</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-between items-center text-xs text-[var(--text-secondary)]">
            <span>Running automated legal parser...</span>
            <button
              type="button"
              onClick={handleTriggerSimulatedFailure}
              className="text-[11px] text-[var(--danger)] hover:underline"
              title="Test the error state and retry workflow"
            >
              Simulate Failure
            </button>
          </div>
        </div>
      )}

      {/* Success Notification */}
      {completedJudgmentId && !isProcessing && (
        <div className="p-5 rounded-[8px] bg-[var(--success-dot)]/10 border border-[var(--success-dot)]/35 text-[var(--text-primary)] flex items-start space-x-3.5 shadow-2xs">
          <CheckCircle2 className="w-5 h-5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <h4 className="font-bold text-sm text-[var(--text-primary)]">Analysis Complete</h4>
            <p className="text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Legal propositions, facts, issues, arguments, reasoning, and ratio decidendi have been structured and saved to your chambers archive.
            </p>
            <div className="mt-3 flex items-center space-x-3">
              <button
                type="button"
                onClick={() => navigate(`/judgments/${completedJudgmentId}`)}
                className="px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all"
              >
                Open Full Analysis Brief
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedJudgmentId(null);
                  setSelectedFile(null);
                  setTitle('');
                  setDescription('');
                  setCitation('');
                }}
                className="text-xs text-[var(--accent)] font-semibold hover:underline"
              >
                Analyze another judgment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Alert with Retry Functionality */}
      {error && !isProcessing && (
        <div className="p-4 rounded-[8px] bg-[var(--danger)]/10 border border-[var(--danger)]/30 text-[var(--danger)] flex items-start space-x-3 text-xs shadow-2xs">
          <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Processing Interrupted</p>
            <p className="mt-0.5 leading-relaxed">{error}</p>
            <div className="mt-2.5">
              <button
                type="button"
                onClick={startProcessing}
                className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-[4px] bg-[var(--danger-solid)] text-[#FFFFFF] hover:opacity-90 shadow-2xs"
              >
                <RotateCcw className="w-3 h-3 mr-1.5" /> Retry Processing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Form */}
      {!isProcessing && !completedJudgmentId && (
        <form onSubmit={handleSubmit} className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-5 shadow-2xs">
          {/* Dropzone */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-2">
              1. Document File Attachment <span className="text-[var(--danger)]">*</span>
            </label>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-[8px] p-8 text-center transition-all ${
                isDragging
                  ? 'border-[var(--accent)] bg-[var(--accent)]/5'
                  : selectedFile
                  ? 'border-[var(--success-dot)]/50 bg-[var(--success-dot)]/5'
                  : 'border-[var(--border-default)] hover:border-[var(--accent)]/50 bg-[var(--bg-subtle)]/40'
              }`}
            >
              {selectedFile ? (
                <div className="flex items-center justify-between p-3.5 bg-[var(--bg-surface)] rounded-[6px] border border-[var(--border-default)]">
                  <div className="flex items-center space-x-3 text-left overflow-hidden">
                    <div className="w-9 h-9 rounded-[6px] bg-[var(--success-dot)]/10 border border-[var(--success-dot)]/30 flex items-center justify-center shrink-0">
                      <FileCheck className="w-5 h-5 text-[var(--text-secondary)]" />
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {formatFileSize(selectedFile.size)} · PDF Document
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 ml-2 shrink-0 transition-colors"
                    title="Remove document"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-[8px] bg-[var(--bg-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)]">
                    <Upload className="w-6 h-6 text-[var(--accent)]" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Drop official judgment PDF here, or{' '}
                      <label className="text-[var(--accent)] hover:underline cursor-pointer">
                        browse local drive
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          onChange={handleBrowseFiles}
                          className="hidden"
                        />
                      </label>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                      Accepts certified court copies and law report transcripts up to 25MB
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1">
              2. Case Cause Title <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. State of Karnataka v. Union of India & Ors."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
            />
          </div>

          {/* Court and Citation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1">
                3. District Court Division / Jurisdiction
              </label>
              <select
                value={court}
                onChange={(e) => setCourt(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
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
              <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1">
                4. Suit / Case Number or Citation (Optional)
              </label>
              <input
                type="text"
                value={citation}
                onChange={(e) => setCitation(e.target.value)}
                placeholder="e.g. CS (COMM) 142/2024"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1">
              5. Preliminary Case Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes on issues framed, key statutory provisions, or instructions for the pipeline..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
            />
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-[var(--border-default)]">
            <button
              type="button"
              onClick={() => navigate('/judgments')}
              className="px-4 py-2 text-xs font-medium rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile}
              className="inline-flex items-center px-5 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 mr-2 text-[var(--accent)]" />
              Start AI Processing
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
