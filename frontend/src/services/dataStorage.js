/**
 * Backend Data Service Integration Layer for JUSTIQ-AI
 * Replaces demo localStorage persistence with real backend API operations.
 * Preserves existing component contracts through transparent normalization.
 */

import {
  judgmentsApi,
  casesApi,
  hearingsApi,
  dashboardApi,
} from './apiClient';

// ---------------- NORMALIZERS ----------------

export function normalizeHearing(h) {
  if (!h) return null;
  const refCase = h.caseReference && typeof h.caseReference === 'object' ? h.caseReference : null;
  const caseId = refCase ? (refCase.id || refCase._id?.toString()) : (h.caseReference || h.caseId || '');
  const caseTitle = refCase ? (refCase.caseTitle || refCase.title) : (h.caseTitle || '');
  const caseNumber = refCase ? refCase.caseNumber : (h.caseNumber || '');
  const court = refCase ? refCase.court : (h.court || '');

  return {
    id: h.id || h._id?.toString(),
    _id: h.id || h._id?.toString(),
    caseId,
    caseReference: caseId,
    caseTitle,
    caseNumber,
    court,
    date: h.hearingDate ? new Date(h.hearingDate).toISOString().split('T')[0] : (h.date || ''),
    hearingDate: h.hearingDate ? new Date(h.hearingDate).toISOString().split('T')[0] : (h.date || ''),
    time: h.hearingTime || h.time || '10:30 AM',
    hearingTime: h.hearingTime || h.time || '10:30 AM',
    courtRoom: h.courtroom || h.courtRoom || 'Court Hall 4',
    courtroom: h.courtroom || h.courtRoom || 'Court Hall 4',
    presidingJudge: h.presidingJudge || 'Presiding District Judge',
    purpose: h.hearingType || h.purpose || 'Final Arguments',
    hearingType: h.hearingType || h.purpose || 'Final Arguments',
    status: h.status || 'Upcoming',
    notes: h.notes || '',
  };
}

export function normalizeCase(c) {
  if (!c) return null;
  const hearings = Array.isArray(c.hearings) ? c.hearings.map(normalizeHearing) : [];
  const nextUpcoming = hearings.find((h) => h.status === 'Upcoming') || hearings[0];

  return {
    id: c.id || c._id?.toString(),
    _id: c.id || c._id?.toString(),
    title: c.caseTitle || c.title || 'Untitled Case',
    caseTitle: c.caseTitle || c.title || 'Untitled Case',
    caseNumber: c.caseNumber || '',
    court: c.court || '',
    caseType: c.caseType || 'Commercial Suit',
    petitioner: c.plaintiff || c.petitioner || '',
    plaintiff: c.plaintiff || c.petitioner || '',
    respondent: c.defendant || c.respondent || '',
    defendant: c.defendant || c.respondent || '',
    status: c.caseStatus || c.status || 'Active',
    caseStatus: c.caseStatus || c.status || 'Active',
    description: c.description || '',
    nextHearing: nextUpcoming ? nextUpcoming.date : 'None scheduled',
    nextHearingTime: nextUpcoming ? nextUpcoming.time : '',
    courtRoom: nextUpcoming ? nextUpcoming.courtRoom : 'Court Hall 4',
    purpose: nextUpcoming ? nextUpcoming.purpose : 'Scheduled Hearing',
    assignedLawyer: c.assignedLawyer || null,
    relatedJudgments: Array.isArray(c.relatedJudgments) ? c.relatedJudgments.map(normalizeJudgment) : [],
    associatedJudgments: Array.isArray(c.relatedJudgments) ? c.relatedJudgments.map(normalizeJudgment) : [],
    hearings,
  };
}

export function normalizeJudgment(j) {
  if (!j) return null;
  const analysis = j.analysisResult || {};
  const exec = analysis.executiveSummary || {};
  const caseAnalysis = analysis.caseAnalysis || {};
  const metadata = j.documentMetadata || {};

  return {
    id: j.id || j._id?.toString(),
    _id: j.id || j._id?.toString(),
    title: j.judgmentTitle || j.title || 'Untitled Judgment',
    judgmentTitle: j.judgmentTitle || j.title || 'Untitled Judgment',
    citation: j.caseNumber || j.citation || '',
    caseNumber: j.caseNumber || j.citation || '',
    court: j.court || '',
    bench: j.judge || j.bench || 'Presiding District Judge',
    judge: j.judge || j.bench || 'Presiding District Judge',
    judgmentDate: j.judgmentDate ? new Date(j.judgmentDate).toISOString().split('T')[0] : '',
    caseType: j.caseType || 'Commercial Suit',
    status: j.aiAnalysisStatus || j.status || 'Pending',
    aiAnalysisStatus: j.aiAnalysisStatus || j.status || 'Pending',
    extractionStatus: j.extractionStatus || 'None',
    parties: {
      petitioner: j.partiesInvolved?.petitioner || j.parties?.petitioner || '',
      respondent: j.partiesInvolved?.respondent || j.parties?.respondent || '',
      advocatePetitioner: j.partiesInvolved?.advocatePetitioner || '',
      advocateRespondent: j.partiesInvolved?.advocateRespondent || '',
    },
    partiesInvolved: j.partiesInvolved || j.parties || {},
    fileName: metadata.fileName || metadata.originalFileName || j.fileName || '',
    fileSize: metadata.fileSizeFormatted || j.fileSize || '',
    pageCount: metadata.pageCount || 0,
    storageKey: metadata.storageKey || '',
    documentMetadata: metadata,

    // AI Analysis Content
    summary: j.summary || exec.conciseSummary || '',
    facts: exec.backgroundAndFacts
      ? [exec.backgroundAndFacts]
      : Array.isArray(j.facts) ? j.facts : [],
    legalIssues: exec.mainLegalDispute
      ? [exec.mainLegalDispute]
      : Array.isArray(j.legalIssues) ? j.legalIssues : (j.legalPoints || []),
    arguments: {
      petitioner: caseAnalysis.plaintiffArguments || j.arguments?.petitioner || [],
      respondent: caseAnalysis.defendantArguments || j.arguments?.respondent || [],
    },
    courtsReasoning: caseAnalysis.courtReasoning || (exec.courtReasoning ? [exec.courtReasoning] : []),
    ratioDecidendi: exec.finalDecision || caseAnalysis.reliefGrantedOrDenied || j.summary || '',
    finalJudgment: caseAnalysis.reliefGrantedOrDenied || exec.finalDecision || '',
    keyPoints: j.legalPoints || analysis.legalPoints || [],
    legalPoints: j.legalPoints || analysis.legalPoints || [],
    citations: j.citations || analysis.citations?.map((c) => (typeof c === 'string' ? c : c.citation || c.caseName)) || [],
    relevantStatutes: j.statutes || analysis.statutes?.map((s) => (typeof s === 'string' ? s : `${s.act} - ${s.section}`)) || [],
    statutes: j.statutes || [],
    structuredLegalPoints: analysis.structuredLegalPoints || [],
    discoveredRelatedJudgments: analysis.discoveredRelatedJudgments || [],
    analysisResult: j.analysisResult || null,
  };
}

// ---------------- USER PROFILE ----------------

export const DEFAULT_USER_PROFILE = {
  name: 'Adv. Rajesh Sharma',
  email: 'sharma.legal@delhibar.in',
  phone: '+91 98102 34567',
  barNumber: 'D/1482/2012',
  barAssociation: 'Tis Hazari District Court Bar Association',
  primaryPractice: 'Civil & Criminal Litigation',
  role: 'Advocate',
};

export function getUserProfile() {
  try {
    const raw = localStorage.getItem('justiq_ui_profile');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return DEFAULT_USER_PROFILE;
}

export function saveUserProfile(profile) {
  try {
    localStorage.setItem('justiq_ui_profile', JSON.stringify(profile));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('justiq_profile_updated'));
  return profile;
}

// ---------------- JUDGMENTS ASYNC CRUD ----------------

export async function fetchJudgments(params = {}) {
  const res = await judgmentsApi.list(params);
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    items: items.map(normalizeJudgment),
    totalRecords: res.totalRecords || items.length,
    currentPage: res.currentPage || 1,
    totalPages: res.totalPages || 1,
  };
}

export async function fetchJudgmentById(id) {
  const raw = await judgmentsApi.get(id);
  return normalizeJudgment(raw);
}

export async function createJudgment(data) {
  const payload = {
    judgmentTitle: data.title || data.judgmentTitle,
    caseNumber: data.caseNumber || data.citation,
    court: data.court,
    judge: data.judge || data.bench || 'Presiding District Judge',
    judgmentDate: data.judgmentDate || new Date().toISOString(),
    caseType: data.caseType || 'Commercial Suit',
    partiesInvolved: {
      petitioner: data.parties?.petitioner || data.partiesInvolved?.petitioner || 'Petitioner',
      respondent: data.parties?.respondent || data.partiesInvolved?.respondent || 'Respondent',
      advocatePetitioner: data.parties?.advocatePetitioner || '',
      advocateRespondent: data.parties?.advocateRespondent || '',
    },
    summary: data.summary || '',
    legalPoints: data.legalPoints || data.keyPoints || [],
    citations: data.citations || [],
    statutes: data.statutes || data.relevantStatutes || [],
    relatedJudgments: data.relatedJudgments || [],
  };
  const created = await judgmentsApi.create(payload);
  return normalizeJudgment(created);
}

export async function updateJudgment(id, data) {
  const payload = {};
  if (data.title || data.judgmentTitle) payload.judgmentTitle = data.title || data.judgmentTitle;
  if (data.citation || data.caseNumber) payload.caseNumber = data.citation || data.caseNumber;
  if (data.court) payload.court = data.court;
  if (data.judge || data.bench) payload.judge = data.judge || data.bench;
  if (data.caseType) payload.caseType = data.caseType;
  if (data.summary !== undefined) payload.summary = data.summary;
  if (data.parties || data.partiesInvolved) payload.partiesInvolved = data.parties || data.partiesInvolved;
  if (data.legalPoints || data.keyPoints) payload.legalPoints = data.legalPoints || data.keyPoints;
  if (data.citations) payload.citations = data.citations;
  if (data.statutes || data.relevantStatutes) payload.statutes = data.statutes || data.relevantStatutes;

  const updated = await judgmentsApi.update(id, payload);
  return normalizeJudgment(updated);
}

export async function deleteJudgment(id) {
  return await judgmentsApi.delete(id);
}

// ---------------- CASES ASYNC CRUD ----------------

export async function fetchCases(params = {}) {
  const res = await casesApi.list(params);
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    items: items.map(normalizeCase),
    totalRecords: res.totalRecords || items.length,
    currentPage: res.currentPage || 1,
    totalPages: res.totalPages || 1,
  };
}

export async function fetchCaseById(id) {
  const raw = await casesApi.get(id);
  return normalizeCase(raw);
}

export async function createCase(data) {
  const payload = {
    caseTitle: data.title || data.caseTitle,
    caseNumber: data.caseNumber,
    court: data.court,
    caseType: data.caseType || 'Commercial Suit',
    plaintiff: data.petitioner || data.plaintiff,
    defendant: data.respondent || data.defendant,
    caseStatus: data.status || data.caseStatus || 'Active',
    description: data.description || '',
    relatedJudgments: data.relatedJudgments || data.associatedJudgments || [],
  };
  const created = await casesApi.create(payload);
  return normalizeCase(created);
}

export async function updateCase(id, data) {
  const payload = {};
  if (data.title || data.caseTitle) payload.caseTitle = data.title || data.caseTitle;
  if (data.court) payload.court = data.court;
  if (data.caseType) payload.caseType = data.caseType;
  if (data.petitioner || data.plaintiff) payload.plaintiff = data.petitioner || data.plaintiff;
  if (data.respondent || data.defendant) payload.defendant = data.respondent || data.defendant;
  if (data.status || data.caseStatus) payload.caseStatus = data.status || data.caseStatus;
  if (data.description !== undefined) payload.description = data.description;
  if (data.relatedJudgments) payload.relatedJudgments = data.relatedJudgments;

  const updated = await casesApi.update(id, payload);
  return normalizeCase(updated);
}

export async function deleteCase(id) {
  return await casesApi.delete(id);
}

// ---------------- HEARINGS ASYNC CRUD ----------------

export async function fetchHearings(params = {}) {
  const res = await hearingsApi.list(params);
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    items: items.map(normalizeHearing),
    totalRecords: res.totalRecords || items.length,
    currentPage: res.currentPage || 1,
    totalPages: res.totalPages || 1,
  };
}

export async function fetchHearingById(id) {
  const raw = await hearingsApi.get(id);
  return normalizeHearing(raw);
}

export async function createHearing(data) {
  const payload = {
    caseReference: data.caseId || data.caseReference,
    hearingDate: data.date || data.hearingDate,
    hearingTime: data.time || data.hearingTime || '10:30 AM',
    courtroom: data.courtRoom || data.courtroom || 'Court Hall 4',
    presidingJudge: data.presidingJudge || 'Presiding District Judge',
    hearingType: data.purpose || data.hearingType || 'Final Arguments',
    status: data.status || 'Upcoming',
    notes: data.notes || '',
  };
  const created = await hearingsApi.create(payload);
  return normalizeHearing(created);
}

export async function updateHearing(id, data) {
  const payload = {};
  if (data.date || data.hearingDate) payload.hearingDate = data.date || data.hearingDate;
  if (data.time || data.hearingTime) payload.hearingTime = data.time || data.hearingTime;
  if (data.courtRoom || data.courtroom) payload.courtroom = data.courtRoom || data.courtroom;
  if (data.presidingJudge) payload.presidingJudge = data.presidingJudge;
  if (data.purpose || data.hearingType) payload.hearingType = data.purpose || data.hearingType;
  if (data.status) payload.status = data.status;
  if (data.notes !== undefined) payload.notes = data.notes;
  if (data.caseId || data.caseReference) payload.caseReference = data.caseId || data.caseReference;

  const updated = await hearingsApi.update(id, payload);
  return normalizeHearing(updated);
}

export async function deleteHearing(id) {
  return await hearingsApi.delete(id);
}

// ---------------- DASHBOARD DYNAMIC METRICS ----------------

export async function fetchDashboardMetrics() {
  try {
    const raw = await dashboardApi.getStats();
    const summary = raw.summary || {};
    const recentJudgments = Array.isArray(raw.recentJudgments) ? raw.recentJudgments.map(normalizeJudgment) : [];
    const upcomingSchedule = Array.isArray(raw.upcomingSchedule) ? raw.upcomingSchedule.map(normalizeHearing) : [];

    return {
      stats: {
        totalJudgments: summary.totalJudgments || 0,
        activeCases: summary.activeCases || 0,
        upcomingHearings: summary.upcomingHearings || 0,
        completedSummaries: summary.completedSummaries || summary.totalJudgments || 0,
      },
      recentJudgments,
      upcomingHearingsList: upcomingSchedule,
    };
  } catch (err) {
    console.error('Failed to load dashboard statistics from backend:', err);
    return {
      stats: { totalJudgments: 0, activeCases: 0, upcomingHearings: 0, completedSummaries: 0 },
      recentJudgments: [],
      upcomingHearingsList: [],
    };
  }
}

// ---------------- SYNCHRONOUS FALLBACK SHIMS ----------------

export function getJudgments() {
  return [];
}
export function getJudgmentById() {
  return null;
}
export function saveJudgment(judgment) {
  return judgment;
}

export function getCases() {
  return [];
}
export function getCaseById() {
  return null;
}
export function saveCase(caseItem) {
  return caseItem;
}

export function getHearings() {
  return [];
}
export function getHearingById() {
  return null;
}
export function saveHearing(hearing) {
  return hearing;
}

export function getDashboardMetrics() {
  return {
    stats: { totalJudgments: 0, activeCases: 0, upcomingHearings: 0, completedSummaries: 0 },
    recentJudgments: [],
    upcomingHearingsList: [],
  };
}
