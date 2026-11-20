/**
 * Centralized Domain Constants & Enums for JUSTIQ-AI
 * Matches Mongoose schemas in src/models
 */

export const JUDGMENT_CASE_TYPES = [
  'Civil Suit',
  'Commercial Suit',
  'Criminal Matter',
  'Execution Petition',
  'Probate / Succession',
  'Family Matter',
  'Other',
];

export const CASE_TYPES = [
  'Civil Suit',
  'Commercial Suit',
  'Criminal Matter',
  'Execution Petition',
  'Probate / Succession',
  'Family Matter',
  'Summary Suit (Order 37)',
  'Other',
];

export const CASE_STATUSES = [
  'Active',
  'Pending',
  'Adjourned',
  'Disposed',
  'Closed',
];

export const HEARING_TYPES = [
  'First Appearance / Admission',
  'Notice & Service of Summons',
  'Written Statement / Pleadings',
  'Framing of Issues',
  'Plaintiff Evidence',
  'Defendant Evidence',
  'Final Arguments',
  'Judgment Pronouncement',
  'Interlocutory Application',
  'Miscellaneous',
];

export const HEARING_STATUSES = [
  'Upcoming',
  'Completed',
  'Adjourned',
  'Cancelled',
];

export const AI_ANALYSIS_STATUSES = [
  'Pending',
  'Processing',
  'Completed',
  'Failed',
  'OCR_Required',
];

export const USER_ROLES = [
  'Lawyer',
  'Court Official',
  'Admin',
];

export const ACCOUNT_STATUSES = [
  'Active',
  'Pending',
  'Suspended',
];
