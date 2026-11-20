import mongoose from 'mongoose';

/**
 * Page-level text extraction breakdown schema.
 */
const PageExtractionSchema = new mongoose.Schema(
  {
    pageNumber: { type: Number, required: true },
    text: { type: String, default: '' },
    characterCount: { type: Number, default: 0 },
    hasExtractableText: { type: Boolean, default: true },
    isEmpty: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * Diagnostic metrics and quality assessment for PDF document extraction.
 */
const ExtractionDiagnosticsSchema = new mongoose.Schema(
  {
    totalPages: { type: Number, default: 0 },
    extractedPages: { type: Number, default: 0 },
    emptyPages: { type: [Number], default: [] },
    unextractablePages: { type: [Number], default: [] },
    totalCharacters: { type: Number, default: 0 },
    qualityScore: { type: Number, default: 100 },
    qualityAssessment: {
      type: String,
      enum: ['High_Quality', 'Partial_Extraction', 'Scanned_OCR_Required', 'Empty_Document', 'Extraction_Failed'],
      default: 'High_Quality',
    },
    warnings: { type: [String], default: [] },
    extractedAt: { type: Date, default: null },
  },
  { _id: false }
);

/**
 * Metadata for uploaded PDF files.
 */
const DocumentMetadataSchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      trim: true,
      default: '',
    },
    originalFileName: {
      type: String,
      trim: true,
      default: '',
    },
    fileSize: {
      type: Number, // in bytes
      default: 0,
    },
    fileSizeFormatted: {
      type: String, // e.g., '1.8 MB'
      trim: true,
      default: '',
    },
    mimeType: {
      type: String,
      default: 'application/pdf',
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    sha256Checksum: {
      type: String,
      trim: true,
      default: '',
    },
    storageKey: {
      type: String,
      trim: true,
      default: '', // Relative storage path or S3/R2 object key
    },
    storageType: {
      type: String,
      enum: ['local', 'r2', 's3'],
      default: 'local',
    },
  },
  { _id: false }
);

/**
 * Parties involved in the litigation.
 */
const PartiesInvolvedSchema = new mongoose.Schema(
  {
    petitioner: {
      type: String,
      required: [true, 'Petitioner / Plaintiff party is required'],
      trim: true,
    },
    respondent: {
      type: String,
      required: [true, 'Respondent / Defendant party is required'],
      trim: true,
    },
    advocatePetitioner: {
      type: String,
      trim: true,
      default: '',
    },
    advocateRespondent: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

/**
 * Citation entry schema with verifiable source attribution.
 */
const CitationSchema = new mongoose.Schema(
  {
    caseName: { type: String, trim: true, default: '' },
    citation: { type: String, trim: true, default: '' },
    court: { type: String, trim: true, default: '' },
    year: { type: String, trim: true, default: '' },
    reporter: { type: String, trim: true, default: '' },
    volume: { type: String, trim: true, default: '' },
    pageNumber: { type: Number, default: null }, // Reporter page or source page
    sourcePage: { type: Number, default: null }, // Page in uploaded judgment document
    context: { type: String, trim: true, default: '' },
    sourceText: { type: String, trim: true, default: '' },
    verificationStatus: {
      type: String,
      enum: ['Source_Supported', 'Partially_Supported', 'Unverified', 'Not_Found'],
      default: 'Unverified',
    },
  },
  { _id: false }
);

/**
 * Statute / Act entry schema with section and source attribution.
 */
const StatuteSchema = new mongoose.Schema(
  {
    act: { type: String, trim: true, default: '' },
    section: { type: String, trim: true, default: '' },
    article: { type: String, trim: true, default: '' },
    rules: { type: String, trim: true, default: '' },
    regulation: { type: String, trim: true, default: '' },
    pageNumber: { type: Number, default: null },
    sourcePage: { type: Number, default: null },
    context: { type: String, trim: true, default: '' },
    sourceText: { type: String, trim: true, default: '' },
    verificationStatus: {
      type: String,
      enum: ['Source_Supported', 'Partially_Supported', 'Unverified', 'Not_Found'],
      default: 'Unverified',
    },
  },
  { _id: false }
);

/**
 * Structured Legal Point entry schema with source grounding and point-type distinction.
 */
const StructuredLegalPointSchema = new mongoose.Schema(
  {
    point: { type: String, trim: true, default: '' },
    explanation: { type: String, trim: true, default: '' },
    statutoryProvision: { type: String, trim: true, default: '' },
    pageNumber: { type: Number, default: null },
    sourceExcerpt: { type: String, trim: true, default: '' },
    pointType: {
      type: String,
      enum: ['Court_Finding', 'Party_Argument', 'Background', 'Legal_Principle'],
      default: 'Court_Finding',
    },
    verificationStatus: {
      type: String,
      enum: ['Source_Supported', 'Partially_Supported', 'Unverified', 'Not_Found'],
      default: 'Unverified',
    },
  },
  { _id: false }
);

/**
 * Detailed Case Arguments & Reasoning.
 */
const CaseAnalysisSchema = new mongoose.Schema(
  {
    plaintiffArguments: { type: [String], default: [] },
    defendantArguments: { type: [String], default: [] },
    courtReasoning: { type: [String], default: [] },
    reliefGrantedOrDenied: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Executive Summary breakdown.
 */
const ExecutiveSummarySchema = new mongoose.Schema(
  {
    conciseSummary: { type: String, trim: true, default: '' },
    backgroundAndFacts: { type: String, trim: true, default: '' },
    mainLegalDispute: { type: String, trim: true, default: '' },
    courtReasoning: { type: String, trim: true, default: '' },
    finalDecision: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Discovered Related Judgment entry with verifiable comparison.
 */
const RelatedJudgmentMatchSchema = new mongoose.Schema(
  {
    judgmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Judgment',
      default: null,
    },
    caseNumber: { type: String, trim: true, default: '' },
    judgmentTitle: { type: String, trim: true, default: '' },
    relevanceReason: { type: String, trim: true, default: '' },
    matchingIssues: { type: [String], default: [] },
    matchingStatutes: { type: [String], default: [] },
  },
  { _id: false }
);

/**
 * Diagnostic metrics and token telemetry for AI analysis execution.
 */
const AnalysisMetricsSchema = new mongoose.Schema(
  {
    durationMs: { type: Number, default: 0 },
    chunkCount: { type: Number, default: 1 },
    tokenUsage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
    },
    chunkFailures: { type: Number, default: 0 },
  },
  { _id: false }
);

/**
 * Complete Structured AI Analysis Result.
 */
const AnalysisResultSchema = new mongoose.Schema(
  {
    executiveSummary: {
      type: ExecutiveSummarySchema,
      default: () => ({}),
    },
    legalPoints: {
      type: [String],
      default: [],
    },
    structuredLegalPoints: {
      type: [StructuredLegalPointSchema],
      default: [],
    },
    citations: {
      type: [CitationSchema],
      default: [],
    },
    statutes: {
      type: [StatuteSchema],
      default: [],
    },
    caseAnalysis: {
      type: CaseAnalysisSchema,
      default: () => ({}),
    },
    discoveredRelatedJudgments: {
      type: [RelatedJudgmentMatchSchema],
      default: [],
    },
    isIncomplete: {
      type: Boolean,
      default: false,
    },
    incompleteNotice: {
      type: String,
      default: '',
    },
    metrics: {
      type: AnalysisMetricsSchema,
      default: () => ({}),
    },
    isAiGenerated: {
      type: Boolean,
      default: true,
    },
    disclaimer: {
      type: String,
      default:
        'DISCLAIMER: This analysis was automatically generated by AI (GroqCloud) from the uploaded source document. It is intended solely for administrative and workflow support and does not constitute formal legal advice. All points, citations, and statutory references must be independently verified against the original certified judgment copy.',
    },
  },
  { _id: false }
);

const JudgmentSchema = new mongoose.Schema(
  {
    judgmentTitle: {
      type: String,
      required: [true, 'Judgment title is required'],
      trim: true,
      index: true,
    },
    caseNumber: {
      type: String,
      required: [true, 'Case number is required'],
      trim: true,
      index: true,
    },
    court: {
      type: String,
      required: [true, 'Court division is required'],
      trim: true,
      index: true,
    },
    judge: {
      type: String,
      required: [true, 'Presiding judge or bench is required'],
      trim: true,
      default: 'Presiding District Judge',
    },
    judgmentDate: {
      type: Date,
      required: [true, 'Judgment pronouncement date is required'],
      index: true,
    },
    caseType: {
      type: String,
      enum: {
        values: [
          'Civil Suit',
          'Commercial Suit',
          'Criminal Matter',
          'Execution Petition',
          'Probate / Succession',
          'Family Matter',
          'Other',
        ],
        message: '{VALUE} is not a valid case type',
      },
      default: 'Commercial Suit',
      index: true,
    },
    partiesInvolved: {
      type: PartiesInvolvedSchema,
      required: true,
    },
    documentMetadata: {
      type: DocumentMetadataSchema,
      default: () => ({}),
    },

    // PDF Text Extraction Fields
    extractedText: {
      type: String,
      default: '',
      select: false, // Omit in listings to conserve memory
    },
    extractedPages: {
      type: [PageExtractionSchema],
      default: [],
      select: false, // Omit in listings to conserve memory
    },
    extractionDiagnostics: {
      type: ExtractionDiagnosticsSchema,
      default: () => ({}),
    },
    extractionStatus: {
      type: String,
      enum: ['None', 'Extracted', 'Empty', 'OCR_Required', 'Failed'],
      default: 'None',
      index: true,
    },
    extractionError: {
      type: String,
      default: '',
    },
    extractedAt: {
      type: Date,
      default: null,
    },

    // AI Analysis Pipeline Fields
    aiAnalysisStatus: {
      type: String,
      enum: {
        values: ['Pending', 'Processing', 'Completed', 'Failed', 'OCR_Required'],
        message: '{VALUE} is not a valid analysis status',
      },
      default: 'Pending',
      index: true,
    },
    analysisResult: {
      type: AnalysisResultSchema,
      default: null,
    },
    analysisModel: {
      type: String,
      default: '',
    },
    analysisVersion: {
      type: String,
      default: '1.0',
    },
    analyzedAt: {
      type: Date,
      default: null,
    },
    analysisError: {
      type: String,
      default: '',
    },
    retryCount: {
      type: Number,
      default: 0,
    },

    // Backward compatible summary fields
    summary: {
      type: String,
      default: '',
      trim: true,
    },
    legalPoints: {
      type: [String],
      default: [],
    },
    citations: {
      type: [String],
      default: [],
    },
    statutes: {
      type: [String],
      default: [],
    },

    // References to existing database judgments
    relatedJudgments: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Judgment',
      },
    ],
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Uploader user ID is required'],
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Search and performance indexes
JudgmentSchema.index({ judgmentTitle: 'text', summary: 'text' });
JudgmentSchema.index({ court: 1, judgmentDate: -1 });
JudgmentSchema.index({ caseNumber: 1, judgmentDate: -1 });
JudgmentSchema.index({ 'documentMetadata.sha256Checksum': 1 });

const Judgment = mongoose.models.Judgment || mongoose.model('Judgment', JudgmentSchema);

export default Judgment;
