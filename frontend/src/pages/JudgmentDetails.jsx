import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Sparkles,
  Bookmark,
  Share2,
  Download,
  AlertCircle,
  ExternalLink,
  Scale,
  BookOpen,
  Trash2,
  ShieldCheck,
  Copy,
  Check,
  RotateCcw,
  Info,
  HelpCircle,
  Gavel,
  BookMarked,
  ScrollText,
  Edit2,
  Eye,
  X,
  Loader2,
} from 'lucide-react';
import { fetchJudgmentById, updateJudgment, deleteJudgment } from '../services/dataStorage';
import { judgmentsApi } from '../services/apiClient';
import { getPDFFile } from '../services/pdfStorage';
import { StatusBadge } from '../components/StatusBadge';

export function JudgmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [judgment, setJudgment] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('summary');
  const [isSaved, setIsSaved] = useState(false);
  const [copiedSection, setCopiedSection] = useState(null);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // PDF Preview and Download states from IndexedDB
  const [pdfRecord, setPdfRecord] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [showPdfModal, setShowPdfModal] = useState(false);

  // Edit Metadata Modal states
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCitation, setEditCitation] = useState('');
  const [editCourt, setEditCourt] = useState('');
  const [editBench, setEditBench] = useState('');
  const [editStatus, setEditStatus] = useState('Completed');

  // Load real judgment from backend
  useEffect(() => {
    let mounted = true;
    if (id) {
      setIsLoading(true);
      fetchJudgmentById(id)
        .then((doc) => {
          if (mounted && doc) {
            setJudgment(doc);
            setEditTitle(doc.title);
            setEditCitation(doc.citation);
            setEditCourt(doc.court);
            setEditBench(doc.bench);
            setEditStatus(doc.status);
            const savedList = JSON.parse(localStorage.getItem('justiq_saved_judgments') || '[]');
            setIsSaved(savedList.includes(doc.id));
          }
        })
        .catch((err) => {
          console.error('Error loading judgment details:', err);
        })
        .finally(() => {
          if (mounted) setIsLoading(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, [id]);

  // Load physical PDF from IndexedDB
  useEffect(() => {
    let activeUrl = null;
    if (id) {
      getPDFFile(id).then((record) => {
        if (record && record.blob) {
          setPdfRecord(record);
          activeUrl = URL.createObjectURL(record.blob);
          setPdfBlobUrl(activeUrl);
        }
      });
    }

    return () => {
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <Loader2 className="w-8 h-8 text-[var(--accent)] mx-auto animate-spin" />
        <p className="text-xs text-[var(--text-secondary)] font-serif italic">Loading judgment and judicial analysis...</p>
      </div>
    );
  }

  if (!judgment) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] text-center space-y-3 shadow-xs">
        <AlertCircle className="w-8 h-8 mx-auto text-[var(--danger)]" />
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Record Not Found</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          This judgment does not exist in your workspace or has been removed.
        </p>
        <Link
          to="/judgments"
          className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Return to Archive
        </Link>
      </div>
    );
  }

  
  const facts = judgment.facts || [
    `The plaintiff instituted civil recovery proceedings before the District Court based on unpaid commercial invoices and acknowledged ledger statements.`,
    `The defendant entered appearance, resisted the suit on grounds of delayed delivery, and disputed calculation of interest in their written statement.`,
    `Following conclusion of plaintiff and defendant evidence, the matter was heard for final arguments on liability and entitlement to decree.`,
  ];

  const legalIssues = judgment.legalIssues || [
    `Whether the suit is filed within prescribed limitation under the Limitation Act, 1963.`,
    `Whether the plaintiff has proved delivery and consideration under the contested invoices in accordance with the Indian Evidence Act.`,
    `Whether the plaintiff is entitled to pendente lite and future commercial interest as claimed in the plaint.`,
  ];

  const argumentsData = judgment.arguments || {
    petitioner: [
      `Goods and consignments were delivered against acknowledged challans with contemporaneous proof of receipt.`,
      `The defendant accepted partial billing without protest and raised disputes solely after receipt of legal demand notice.`,
      `Audited books of account maintained in ordinary course of business corroborated by bank certificates establish liability.`,
    ],
    respondent: [
      `The District Court lacked territorial jurisdiction since invoices were delivered outside district limits.`,
      `Defects in consignments were communicated verbally to the plaintiff's sales representative.`,
      `Claimed interest at commercial rate is penal and without express contractual consensus between the parties.`,
    ],
  };

  const courtsReasoning = judgment.courtsReasoning || [
    `The Court examined delivery receipts and electronic billing records complying with evidentiary certifications.`,
    `Bare denials in written statements without leading positive rebuttal evidence cannot dislodge documented commercial ledger entries.`,
    `The defendant failed to prove any formal rejection or return of consignments within a reasonable timeline.`,
  ];

  const ratioDecidendi = judgment.ratioDecidendi || (judgment.keyPoints?.[0] || 'In civil commercial recovery suits before the District Court, duly verified delivery acknowledgements and ledger entries shift the evidentiary burden onto the defendant to prove discharge or defect.');

  const finalJudgment = judgment.finalJudgment || 'Suit of the plaintiff is decreed with costs. The defendant is directed to satisfy the principal claim along with 9% per annum interest from date of institution until realization.';

  const keyPrinciples = judgment.keyPoints || [
    'Evidentiary Burden of Proof in District Civil Suits',
    'Admissibility of Verified Commercial Ledger Statements',
    'Specific Denial Requirements under Order VIII Rule 5 CPC',
  ];

  const citationsList = judgment.citations || [
    judgment.citation,
    'Civil Suit No. 412/2021 (Tis Hazari District Court)',
    'Commercial Suit No. 19/2022 (Patiala House District Court)',
  ];

  const statutesList = judgment.relevantStatutes || [
    'Code of Civil Procedure, 1908 — Order VII & Order VIII',
    'Indian Contract Act, 1872 — Section 73',
    'Commercial Courts Act, 2015 — Section 2(1)(c)',
  ];

  const handleDownloadOriginalPdf = () => {
    if (pdfBlobUrl && pdfRecord) {
      const link = document.createElement('a');
      link.href = pdfBlobUrl;
      link.download = pdfRecord.fileName || judgment.fileName || 'judgment.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert('Original PDF file is not stored in this browser session. You can re-upload the document in the Upload Judgment section.');
    }
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) return;

    try {
      const updated = await updateJudgment(judgment.id, {
        title: editTitle.trim(),
        citation: editCitation.trim() || judgment.citation,
        court: editCourt,
        judge: editBench.trim() || judgment.bench,
      });
      setJudgment(updated);
      setShowEditModal(false);
    } catch (err) {
      alert(err.message || 'Failed to update judgment details.');
    }
  };
  const handleCopyText = (text, sectionName) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionName);
    setTimeout(() => setCopiedSection(null), 2500);
  };

  // Downloadable legal brief generator (.txt formatted legal brief)
  const handleDownloadLegalBrief = () => {
    const briefContent = `================================================================================
JUSTIQ LEGAL BRIEF: ${judgment.title.toUpperCase()}
================================================================================
CITATION: ${judgment.citation}
COURT: ${judgment.court}
DATE OF PRONOUNCEMENT: ${judgment.judgmentDate}
BENCH: ${judgment.bench || 'Presiding District Judge'}
PETITIONER: ${judgment.parties?.petitioner || 'Petitioner'}
RESPONDENT: ${judgment.parties?.respondent || 'Respondent'}
STATUS: ${judgment.status}
--------------------------------------------------------------------------------
1. EXECUTIVE SUMMARY:
${judgment.summary || 'Summary unavailable.'}

--------------------------------------------------------------------------------
2. FACTS OF THE CASE:
${facts.map((f, i) => `[${i + 1}] ${f}`).join('\n')}

--------------------------------------------------------------------------------
3. LEGAL ISSUES FRAMED:
${legalIssues.map((issue, i) => `[Issue ${i + 1}] ${issue}`).join('\n')}

--------------------------------------------------------------------------------
4. ARGUMENTS OF THE PARTIES:
PETITIONER / APPELLANT:
${argumentsData.petitioner.map((arg) => `  * ${arg}`).join('\n')}

RESPONDENT / OPPONENT:
${argumentsData.respondent.map((arg) => `  * ${arg}`).join('\n')}

--------------------------------------------------------------------------------
5. COURT'S REASONING:
${courtsReasoning.map((r, i) => `[${i + 1}] ${r}`).join('\n')}

--------------------------------------------------------------------------------
6. RATIO DECIDENDI:
${ratioDecidendi}

--------------------------------------------------------------------------------
7. FINAL JUDGMENT / OPERATIVE ORDER:
${finalJudgment}

--------------------------------------------------------------------------------
8. IMPORTANT LEGAL PRINCIPLES:
${keyPrinciples.map((p) => `  * ${p}`).join('\n')}

--------------------------------------------------------------------------------
9. CITED PRECEDENTS:
${citationsList.map((c, i) => `  [${i + 1}] ${c}`).join('\n')}

--------------------------------------------------------------------------------
10. RELEVANT STATUTES:
${statutesList.map((s) => `  * ${s}`).join('\n')}
================================================================================
Generated via JUSTIQ AI Chambers Ingestion Pipeline.
[DEMO MODE: Generated for research demonstration purposes]
================================================================================`;

    const blob = new Blob([briefContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Legal_Brief_${judgment.citation.replace(/[^a-zA-Z0-9]/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Reprocess / Retry AI analysis via backend
  const handleReprocess = async () => {
    setIsReprocessing(true);
    try {
      await judgmentsApi.analyze(judgment.id);
      const reloaded = await fetchJudgmentById(judgment.id);
      setJudgment(reloaded);
      alert('AI Legal Synthesis refreshed successfully.');
    } catch (err) {
      alert(err.message || 'Failed to trigger AI legal analysis.');
    } finally {
      setIsReprocessing(false);
    }
  };

  const handleToggleBookmark = () => {
    const savedList = JSON.parse(localStorage.getItem('justiq_saved_judgments') || '[]');
    let updatedList;
    if (isSaved) {
      updatedList = savedList.filter((savedId) => savedId !== judgment.id);
    } else {
      updatedList = [...savedList, judgment.id];
    }
    localStorage.setItem('justiq_saved_judgments', JSON.stringify(updatedList));
    setIsSaved(!isSaved);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const handleDelete = async () => {
    if (confirm(`Permanently remove judgment record:\n"${judgment.title}"?`)) {
      try {
        await deleteJudgment(judgment.id);
        navigate('/judgments');
      } catch (err) {
        alert(err.message || 'Failed to delete judgment.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-default)]">
        <Link
          to="/judgments"
          className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Archive
        </Link>

        {/* Action Controls */}
        <div className="flex items-center space-x-2">
          {pdfBlobUrl && (
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--accent)]/10 text-[var(--accent-text)] border border-[var(--accent)]/40 hover:bg-[var(--accent)]/20 transition-colors"
              title="Preview actual uploaded PDF"
            >
              <Eye className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" /> Preview PDF
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditTitle(judgment.title);
              setEditCitation(judgment.citation);
              setEditCourt(judgment.court);
              setEditBench(judgment.bench || '');
              setEditStatus(judgment.status);
              setShowEditModal(true);
            }}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" /> Edit Record
          </button>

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
            onClick={handleDownloadLegalBrief}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-2xs transition-all"
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" /> Download Legal Brief
          </button>

          <button
            type="button"
            onClick={handleReprocess}
            disabled={isReprocessing}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            title="Refresh AI Extraction"
          >
            <RotateCcw className={`w-3.5 h-3.5 mr-1 text-[var(--text-secondary)] ${isReprocessing ? 'animate-spin' : ''}`} />
            {isReprocessing ? 'Refreshing...' : 'Re-analyze'}
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20"
            title="Delete this record"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
          </button>
        </div>
      </div>

      {/* Demo Mode Banner */}
      <div className="p-3 bg-[var(--accent)]/10 rounded-[6px] border border-[var(--accent)]/35 flex items-start space-x-2.5 text-xs text-[var(--accent-text)]">
        <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--text-primary)]">
            DEMO MODE · Automated Legal Synthesis
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            The brief below is rendered using structured mock extraction. Cross-check against the official certified transcript before filing in court.
          </p>
        </div>
      </div>

      {/* Metadata Overview Card */}
      <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-6 space-y-4 shadow-2xs">
        <div className="space-y-1.5">
          <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-[4px] bg-[var(--bg-subtle)] text-[var(--accent)] border border-[var(--border-default)]">
              {judgment.citation}
            </span>
            <StatusBadge status={judgment.status} />
            <span className="text-xs text-[var(--text-secondary)]">
              Pronounced: {judgment.judgmentDate}
            </span>
          </div>

          <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight pt-1">
            {judgment.title}
          </h1>

          <p className="text-xs text-[var(--text-primary)] flex items-center pt-0.5 font-medium">
            <Scale className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)] shrink-0" />
            {judgment.court}
          </p>
        </div>

        {/* Detailed Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t border-[var(--border-default)] text-xs">
          <div className="p-3 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
            <span className="text-[var(--text-secondary)] block text-[11px] uppercase tracking-wider font-semibold">
              Bench Composition
            </span>
            <span className="font-semibold text-[var(--text-primary)] mt-0.5 block">
              {judgment.bench || 'Division / Single Bench'}
            </span>
          </div>

          <div className="p-3 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
            <span className="text-[var(--text-secondary)] block text-[11px] uppercase tracking-wider font-semibold">
              Petitioner / Appellant
            </span>
            <span className="font-semibold text-[var(--text-primary)] mt-0.5 block">
              {judgment.parties?.petitioner || 'Not Specified'}
            </span>
          </div>

          <div className="p-3 bg-[var(--bg-subtle)]/60 rounded-[6px] border border-[var(--border-default)]">
            <span className="text-[var(--text-secondary)] block text-[11px] uppercase tracking-wider font-semibold">
              Respondent / Opponent
            </span>
            <span className="font-semibold text-[var(--text-primary)] mt-0.5 block">
              {judgment.parties?.respondent || 'Not Specified'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Comprehensive Tabs Navigation */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] shadow-2xs overflow-hidden">
            {/* Nav Tabs */}
            <div className="flex border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/60 text-xs font-medium overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'summary'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" />
                Summary
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('facts')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'facts'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Facts
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('issues')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'issues'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Legal Issues
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('arguments')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'arguments'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Scale className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Arguments
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('reasoning')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'reasoning'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Gavel className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Reasoning & Ratio
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('principles')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'principles'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Principles
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('authorities')}
                className={`px-4 py-3 border-b-2 transition-all whitespace-nowrap flex items-center ${
                  activeTab === 'authorities'
                    ? 'border-[var(--accent)] text-[var(--text-primary)] bg-[var(--bg-surface)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" />
                Authorities
              </button>
            </div>

            {/* Tab Body */}
            <div className="p-6">
              {/* 1. EXECUTIVE SUMMARY */}
              {activeTab === 'summary' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Executive Brief
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(judgment.summary || '', 'summary')}
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'summary' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Summary
                        </>
                      )}
                    </button>
                  </div>

                  <div className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed font-serif space-y-3">
                    <p className="text-justify">{judgment.summary}</p>
                  </div>

                  {/* Operative Order Quick Box */}
                  <div className="mt-4 p-4 rounded-[6px] bg-[var(--bg-subtle)]/70 border border-[var(--border-default)] space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] block">
                      Operative Order / Final Judgment
                    </span>
                    <p className="text-xs text-[var(--text-primary)] font-medium leading-relaxed">
                      {finalJudgment}
                    </p>
                  </div>
                </div>
              )}

              {/* 2. FACTS OF THE CASE */}
              {activeTab === 'facts' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Facts of the Case ({facts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(facts.join('\n\n'), 'facts')}
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'facts' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Facts
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-3">
                    {facts.map((fact, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] text-xs text-[var(--text-primary)] flex items-start space-x-3"
                      >
                        <span className="w-5 h-5 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-[10px] font-semibold shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="leading-relaxed">{fact}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. LEGAL ISSUES */}
              {activeTab === 'issues' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Substantive Legal Issues Framed ({legalIssues.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(legalIssues.join('\n\n'), 'issues')}
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'issues' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Issues
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-3">
                    {legalIssues.map((issue, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] text-xs text-[var(--text-primary)] space-y-1"
                      >
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent)] font-bold">
                          Issue {idx + 1}
                        </span>
                        <p className="font-semibold leading-relaxed">{issue}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. ARGUMENTS */}
              {activeTab === 'arguments' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Arguments from Both Parties
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `PETITIONER:\n${argumentsData.petitioner.join('\n')}\n\nRESPONDENT:\n${argumentsData.respondent.join('\n')}`,
                          'arguments'
                        )
                      }
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'arguments' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Arguments
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Petitioner Contentions */}
                    <div className="p-4 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] space-y-3">
                      <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wide block pb-1 border-b border-[var(--border-default)]">
                        Petitioner / Appellant Submissions
                      </span>
                      <ul className="space-y-2.5 text-xs text-[var(--text-primary)]">
                        {argumentsData.petitioner.map((arg, i) => (
                          <li key={i} className="flex items-start space-x-2">
                            <span className="text-[var(--accent)] font-bold">•</span>
                            <span className="leading-relaxed">{arg}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Respondent Contentions */}
                    <div className="p-4 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] space-y-3">
                      <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wide block pb-1 border-b border-[var(--border-default)]">
                        Respondent / Opponent Submissions
                      </span>
                      <ul className="space-y-2.5 text-xs text-[var(--text-primary)]">
                        {argumentsData.respondent.map((arg, i) => (
                          <li key={i} className="flex items-start space-x-2">
                            <span className="text-[var(--danger)] font-bold">•</span>
                            <span className="leading-relaxed">{arg}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. REASONING & RATIO DECIDENDI */}
              {activeTab === 'reasoning' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Judicial Reasoning & Ratio Decidendi
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `RATIO DECIDENDI:\n${ratioDecidendi}\n\nCOURT'S REASONING:\n${courtsReasoning.join('\n')}`,
                          'reasoning'
                        )
                      }
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'reasoning' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Ratio & Reasoning
                        </>
                      )}
                    </button>
                  </div>

                  {/* Ratio Decidendi Highlight Box */}
                  <div className="p-4 rounded-[6px] bg-[var(--accent)]/10 border border-[var(--accent)]/40 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center">
                      <Gavel className="w-3.5 h-3.5 mr-1" />
                      Ratio Decidendi (Binding Legal Principle)
                    </span>
                    <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                      "{ratioDecidendi}"
                    </p>
                  </div>

                  {/* Court's Reasoning Points */}
                  <div className="space-y-3 pt-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wide block">
                      Steps of Legal Reasoning:
                    </span>
                    {courtsReasoning.map((step, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] text-xs text-[var(--text-primary)] flex items-start space-x-3"
                      >
                        <span className="w-5 h-5 rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-[10px] font-semibold shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="leading-relaxed">{step}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 6. IMPORTANT LEGAL PRINCIPLES */}
              {activeTab === 'principles' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Established Principles & Jurisprudence ({keyPrinciples.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(keyPrinciples.join('\n'), 'principles')}
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'principles' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Principles
                        </>
                      )}
                    </button>
                  </div>

                  <ul className="space-y-2.5">
                    {keyPrinciples.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start text-xs text-[var(--text-primary)] bg-[var(--bg-subtle)]/60 p-3 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--accent)]/40 transition-colors"
                      >
                        <span className="w-5 h-5 rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-[10px] font-semibold shrink-0 mr-3 mt-0.5">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 7. CITED PRECEDENTS & STATUTES */}
              {activeTab === 'authorities' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--border-default)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Precedents & Statutory Provisions
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `CITED PRECEDENTS:\n${citationsList.join('\n')}\n\nRELEVANT STATUTES:\n${statutesList.join('\n')}`,
                          'authorities'
                        )
                      }
                      className="inline-flex items-center text-xs text-[var(--accent)] hover:underline"
                    >
                      {copiedSection === 'authorities' ? (
                        <>
                          <Check className="w-3 h-3 mr-1 text-emerald-600" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" /> Copy Citations & Statutes
                        </>
                      )}
                    </button>
                  </div>

                  {/* Cited Precedents */}
                  <div className="space-y-2.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wide block">
                      Cited Judgments ({citationsList.length}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {citationsList.map((cite, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] text-xs flex items-center justify-between"
                        >
                          <span className="text-[var(--accent)] font-semibold">{cite}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Relevant Statutes */}
                  <div className="space-y-2.5 pt-3 border-t border-[var(--border-default)]">
                    <span className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wide block">
                      Relevant Statutes & Provisions ({statutesList.length}):
                    </span>
                    <div className="space-y-2">
                      {statutesList.map((statute, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-[6px] bg-[var(--bg-subtle)]/60 border border-[var(--border-default)] text-xs text-[var(--text-primary)] font-medium flex items-center space-x-2"
                        >
                          <BookMarked className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span>{statute}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (1 Col): Document Preview & Export Quick Panel */}
        <div className="space-y-6">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-5 space-y-4 shadow-2xs">
            <div className="flex items-center space-x-2 pb-2 border-b border-[var(--border-default)]">
              <FileText className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="font-editorial text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
                Document File & Actions
              </h3>
            </div>

            <div className="p-4 bg-[var(--bg-subtle)]/70 rounded-[6px] border border-[var(--border-default)] text-center space-y-2">
              <FileText className="w-8 h-8 text-[var(--accent)] mx-auto" />
              <p className="text-xs font-semibold text-[var(--text-primary)] break-all">
                {judgment.fileName || 'judgment_copy.pdf'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {judgment.fileSize || '1.8 MB'} · PDF Document
              </p>

              <div className="space-y-1.5 pt-2">
                {pdfBlobUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowPdfModal(true)}
                      className="w-full inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-[6px] bg-[var(--accent)]/15 text-[var(--accent-text)] border border-[var(--accent)]/40 hover:bg-[var(--accent)]/25 transition-all"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" /> Preview Stored PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadOriginalPdf}
                      className="w-full inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-all"
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5 text-[var(--text-secondary)]" /> Download Original PDF
                    </button>
                  </>
                ) : (
                  <p className="text-[11px] text-[var(--text-secondary)] italic py-1">
                    Original document file not found in local IndexedDB store.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleDownloadLegalBrief}
                  className="w-full inline-flex items-center justify-center px-3 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-2xs transition-all"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5 text-[var(--accent)]" /> Download Full Legal Brief (.txt)
                </button>
              </div>
            </div>

            <div className="text-xs text-[var(--text-secondary)] space-y-2 pt-2 border-t border-[var(--border-default)]">
              <div className="flex items-center space-x-1.5 text-[var(--text-secondary)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Court certified transcript on record</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]/80 leading-relaxed">
                Synthesis sections can be copied directly to clipboard for pleadings, research notes, and case strategy briefs.
              </p>
            </div>
          </div>
        </div>
      </div>
      {/* Modal: Edit Judgment Metadata */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Edit Judgment Record</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMetadata} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[var(--text-primary)] font-medium mb-1">Case Cause Title *</label>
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
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Suit / Case No. or Citation</label>
                  <input
                    type="text"
                    value={editCitation}
                    onChange={(e) => setEditCitation(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Bench Composition</label>
                  <input
                    type="text"
                    value={editBench}
                    onChange={(e) => setEditBench(e.target.value)}
                    placeholder="e.g. Presiding District Judge"
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  />
                </div>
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
                  <label className="block text-[var(--text-primary)] font-medium mb-1">Analysis Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Processing">Processing</option>
                    <option value="Failed">Failed</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[var(--border-default)]">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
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

      {/* Modal: PDF Viewer Preview */}
      {showPdfModal && pdfBlobUrl && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/80">
              <div className="flex items-center space-x-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {pdfRecord?.fileName || judgment.fileName || 'Judgment_Document.pdf'}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] bg-[var(--bg-surface)] px-2 py-0.5 rounded border border-[var(--border-default)] shrink-0">
                  IndexedDB Stored
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleDownloadOriginalPdf}
                  className="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                >
                  <Download className="w-3 h-3 mr-1 text-[var(--accent)]" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-default)]/50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 w-full bg-[var(--bg-sidebar-active)]">
              <iframe
                src={pdfBlobUrl}
                title="Judgment Document PDF Viewer"
                className="w-full h-full border-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
