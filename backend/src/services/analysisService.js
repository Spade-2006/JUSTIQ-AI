import { structuredCompletion, getGroqConfig } from '../lib/groq.js';
import Judgment from '../models/Judgment.js';
import { formatExtractedTextForAi, createPageAwareChunks } from './pdfService.js';

/**
 * Service orchestrating Advanced AI Legal Judgment Analysis via GroqCloud for Indian District Courts.
 * 
 * Guiding Principles & Non-Negotiable Constraints:
 * 1. Factual fidelity & Source Grounding: Information extracted ONLY from source judgment text.
 * 2. Deterministic Hallucination Defense: Citations, statutes, and legal points verified against source text.
 * 3. Traceability: Citations and findings attributed to exact source pages.
 * 4. Distinct Role Attribution: Strict separation between Court Findings, Party Arguments, and Legal Principles.
 * 5. Long Document Support: Multi-stage page-aware chunking preventing silent truncation or lost later pages.
 * 6. Concurrency & Reliability: Mutual exclusion for processing, stuck-job recovery, and previous analysis preservation on failed retries.
 */

const SYSTEM_LEGAL_PROMPT = `
You are JUSTIQ-AI, an expert legal analysis system specifically designed for Indian District Courts.
Analyze the provided judgment transcript with rigorous factual accuracy, strict source fidelity, and professional legal precision.

NON-NEGOTIABLE LEGAL CONSTRAINTS:
1. Ground your entire output STRICTLY in the provided judgment text.
2. DO NOT fabricate, guess, or invent citations, case names, statutory sections, dates, or outcomes.
3. If specific information is absent (e.g., defendant arguments, specific statutes, or clear citations), return "Not found in source document" or an empty list. Never guess.
4. Separate findings into their authentic categories:
   - "Court_Finding": Factual conclusions, rulings, or orders made directly by the Presiding Judge.
   - "Party_Argument": Contentions, submissions, or claims made by Plaintiff/Petitioner or Defendant/Respondent.
   - "Legal_Principle": Doctrinal rules or precedents applied to resolve the dispute.
   NEVER present a party's argument as a court finding.
5. For every citation and statute extracted, capture the exact page number from the [PAGE X] headers (return null if not attributable). Never invent page numbers.
6. Provide output strictly conforming to the requested JSON structure.
`;

/**
 * Deterministically validates citations, statutes, and legal points against source pages and full text.
 * Assigns verificationStatus: 'Source_Supported' | 'Partially_Supported' | 'Unverified' | 'Not_Found'.
 *
 * @param {Array<Object>} [pages=[]] - Structured page array from PDF extraction
 * @param {string} [fullText=''] - Full normalized text of judgment
 * @param {Object} analysisResult - Analysis payload containing citations, statutes, and legal points
 * @returns {Object} Analysis result enriched with deterministic verification statuses and corrected page links
 */
export function verifySourceGrounding(pages = [], fullText = '', analysisResult = {}) {
  const normFullText = (fullText || '').toLowerCase();
  const totalPages = pages.length;

  // Helper: Get text for a specific 1-based page number
  const getPageText = (pageNum) => {
    if (!pageNum || pageNum < 1 || pageNum > totalPages) return null;
    const pageObj = pages.find((p) => p.pageNumber === pageNum);
    return pageObj ? pageObj.text.toLowerCase() : null;
  };

  // 1. Verify Citations
  const verifiedCitations = (analysisResult.citations || []).map((citation) => {
    const rawCaseName = (citation.caseName || '').trim();
    const rawCitation = (citation.citation || '').trim();
    const rawSourceText = (citation.sourceText || '').trim();
    const rawCourt = (citation.court || '').trim();

    const normCase = rawCaseName.toLowerCase();
    const normCit = rawCitation.toLowerCase();
    const normExcerpt = rawSourceText.toLowerCase();

    let reportedPage = typeof citation.sourcePage === 'number'
      ? citation.sourcePage
      : typeof citation.pageNumber === 'number'
        ? citation.pageNumber
        : null;

    // Validate page bounds
    if (reportedPage && (reportedPage < 1 || reportedPage > totalPages)) {
      reportedPage = null;
    }

    let status = 'Unverified';
    let confirmedPage = reportedPage;

    // Check if present on the specified source page
    const pageText = reportedPage ? getPageText(reportedPage) : null;
    const matchesOnReportedPage =
      pageText &&
      ((normCit && pageText.includes(normCit)) ||
        (normCase && normCase.length > 4 && pageText.includes(normCase)) ||
        (normExcerpt && normExcerpt.length > 10 && pageText.includes(normExcerpt)));

    if (matchesOnReportedPage) {
      status = 'Source_Supported';
    } else {
      // Search across all pages to find if it exists on a different page
      let foundOnOtherPage = null;
      for (const p of pages) {
        const pText = p.text.toLowerCase();
        if (
          (normCit && pText.includes(normCit)) ||
          (normCase && normCase.length > 4 && pText.includes(normCase)) ||
          (normExcerpt && normExcerpt.length > 10 && pText.includes(normExcerpt))
        ) {
          foundOnOtherPage = p.pageNumber;
          break;
        }
      }

      if (foundOnOtherPage) {
        confirmedPage = foundOnOtherPage;
        status = reportedPage ? 'Partially_Supported' : 'Source_Supported';
      } else if (
        (normCit && normFullText.includes(normCit)) ||
        (normCase && normCase.length > 4 && normFullText.includes(normCase)) ||
        (normExcerpt && normExcerpt.length > 10 && normFullText.includes(normExcerpt))
      ) {
        status = 'Partially_Supported';
      } else if (normCit || normCase) {
        // Neither citation text nor case name found anywhere in the source document
        status = 'Not_Found';
      }
    }

    return {
      caseName: rawCaseName,
      citation: rawCitation,
      court: rawCourt,
      year: citation.year || '',
      reporter: citation.reporter || '',
      volume: citation.volume || '',
      pageNumber: citation.pageNumber || null,
      sourcePage: confirmedPage,
      context: citation.context || '',
      sourceText: rawSourceText,
      verificationStatus: status,
    };
  });

  // 2. Verify Statutes
  const verifiedStatutes = (analysisResult.statutes || []).map((statute) => {
    const rawAct = (statute.act || '').trim();
    const rawSection = (statute.section || '').trim();
    const rawArticle = (statute.article || '').trim();
    const rawSourceText = (statute.sourceText || '').trim();

    const normAct = rawAct.toLowerCase();
    const normSection = rawSection.toLowerCase();
    const normArticle = rawArticle.toLowerCase();
    const normExcerpt = rawSourceText.toLowerCase();

    let reportedPage = typeof statute.sourcePage === 'number'
      ? statute.sourcePage
      : typeof statute.pageNumber === 'number'
        ? statute.pageNumber
        : null;

    if (reportedPage && (reportedPage < 1 || reportedPage > totalPages)) {
      reportedPage = null;
    }

    let status = 'Unverified';
    let confirmedPage = reportedPage;

    const pageText = reportedPage ? getPageText(reportedPage) : null;
    const matchesOnPage =
      pageText &&
      ((normSection && pageText.includes(normSection)) ||
        (normArticle && pageText.includes(normArticle)) ||
        (normAct && normAct.length > 5 && pageText.includes(normAct)) ||
        (normExcerpt && normExcerpt.length > 10 && pageText.includes(normExcerpt)));

    if (matchesOnPage) {
      status = 'Source_Supported';
    } else {
      let foundOnOtherPage = null;
      for (const p of pages) {
        const pText = p.text.toLowerCase();
        if (
          (normSection && pText.includes(normSection)) ||
          (normArticle && pText.includes(normArticle)) ||
          (normAct && normAct.length > 5 && pText.includes(normAct)) ||
          (normExcerpt && normExcerpt.length > 10 && pText.includes(normExcerpt))
        ) {
          foundOnOtherPage = p.pageNumber;
          break;
        }
      }

      if (foundOnOtherPage) {
        confirmedPage = foundOnOtherPage;
        status = reportedPage ? 'Partially_Supported' : 'Source_Supported';
      } else if (
        (normSection && normFullText.includes(normSection)) ||
        (normArticle && normFullText.includes(normArticle)) ||
        (normAct && normAct.length > 5 && normFullText.includes(normAct))
      ) {
        status = 'Partially_Supported';
      } else if (normAct || normSection || normArticle) {
        status = 'Not_Found';
      }
    }

    return {
      act: rawAct,
      section: rawSection,
      article: rawArticle,
      rules: statute.rules || '',
      regulation: statute.regulation || '',
      pageNumber: statute.pageNumber || null,
      sourcePage: confirmedPage,
      context: statute.context || '',
      sourceText: rawSourceText,
      verificationStatus: status,
    };
  });

  // 3. Verify Structured Legal Points
  const verifiedLegalPoints = (analysisResult.structuredLegalPoints || []).map((point) => {
    const rawPoint = (point.point || '').trim();
    const rawExcerpt = (point.sourceExcerpt || '').trim();
    const rawStatutory = (point.statutoryProvision || '').trim();
    const normExcerpt = rawExcerpt.toLowerCase();
    const normPoint = rawPoint.toLowerCase();

    let pageNum = typeof point.pageNumber === 'number' ? point.pageNumber : null;
    if (pageNum && (pageNum < 1 || pageNum > totalPages)) {
      pageNum = null;
    }

    let status = 'Unverified';
    if (pageNum && normExcerpt && normExcerpt.length > 10) {
      const pageText = getPageText(pageNum);
      if (pageText && pageText.includes(normExcerpt)) {
        status = 'Source_Supported';
      } else if (normFullText.includes(normExcerpt)) {
        status = 'Partially_Supported';
      } else {
        status = 'Not_Found';
      }
    } else if (normExcerpt && normExcerpt.length > 10) {
      status = normFullText.includes(normExcerpt) ? 'Source_Supported' : 'Not_Found';
    } else if (normPoint && normFullText.includes(normPoint.slice(0, 30))) {
      status = 'Partially_Supported';
    }

    return {
      point: rawPoint,
      explanation: point.explanation || '',
      statutoryProvision: rawStatutory,
      pageNumber: pageNum,
      sourceExcerpt: rawExcerpt,
      pointType: ['Court_Finding', 'Party_Argument', 'Background', 'Legal_Principle'].includes(point.pointType)
        ? point.pointType
        : 'Court_Finding',
      verificationStatus: status,
    };
  });

  return {
    ...analysisResult,
    citations: verifiedCitations,
    statutes: verifiedStatutes,
    structuredLegalPoints: verifiedLegalPoints,
  };
}

/**
 * Analyzes a single context slice or chunk of a legal judgment using GroqCloud.
 *
 * @param {string} sourceContext - Page-delimited text of the judgment or chunk
 * @param {Object} judgmentMeta - Document metadata
 * @param {Array<Object>} candidateJudgmentsInfo - Real candidate judgments from DB
 * @param {Object} [options]
 * @returns {Promise<{ result: Object, model: string, usage: Object }>}
 */
async function analyzeJudgmentChunk(sourceContext, judgmentMeta, candidateJudgmentsInfo = [], options = {}) {
  const isChunk = Boolean(options.isChunk);
  const chunkHeader = isChunk
    ? `[CHUNK ${options.chunkIndex + 1} OF ${options.totalChunks} (Pages ${options.startPage} to ${options.endPage})]`
    : '[COMPLETE DOCUMENT]';

  const userPrompt = `
Analyze the following District Court judgment transcript (${chunkHeader}):

--- METADATA ---
Case Number: ${judgmentMeta.caseNumber || 'Unknown'}
Title: ${judgmentMeta.judgmentTitle || 'Unknown'}
Court: ${judgmentMeta.court || 'District Court'}
Judge: ${judgmentMeta.judge || 'Presiding District Judge'}
Pronouncement Date: ${judgmentMeta.judgmentDate ? new Date(judgmentMeta.judgmentDate).toLocaleDateString() : 'N/A'}

--- SOURCE TRANSCRIPT ---
${sourceContext}

--- CANDIDATE DATABASE JUDGMENTS FOR RELATION MATCHING ---
${JSON.stringify(candidateJudgmentsInfo, null, 2)}

Provide your response strictly in the following JSON structure:
{
  "executiveSummary": {
    "conciseSummary": "A concise 3-4 sentence overview of the judgment.",
    "backgroundAndFacts": "Background facts leading to the litigation.",
    "mainLegalDispute": "Primary question of law or core dispute.",
    "courtReasoning": "Key rationale, findings, and doctrine applied by the judge.",
    "finalDecision": "Final outcome, order, decree, or relief granted/dismissed."
  },
  "legalPoints": [
    "Important legal issues, court observations, and points of law decided."
  ],
  "structuredLegalPoints": [
    {
      "point": "Clear concise legal principle or finding",
      "explanation": "Detailed legal reasoning applied",
      "statutoryProvision": "Specific section, order, or rule referenced (or empty)",
      "pageNumber": 1,
      "sourceExcerpt": "Short supporting quote or excerpt directly from the source text",
      "pointType": "Court_Finding"
    }
  ],
  "citations": [
    {
      "caseName": "Official name of cited precedent",
      "citation": "Official citation (e.g. (2021) 3 SCC 450 or AIR 2018 SC 12)",
      "court": "Court of precedent",
      "year": "Year of citation",
      "reporter": "Reporter name (e.g. SCC, AIR, DHC)",
      "volume": "Volume number",
      "pageNumber": 1,
      "sourcePage": 1,
      "context": "How the citation was applied or distinguished",
      "sourceText": "Exact quote from source transcript"
    }
  ],
  "statutes": [
    {
      "act": "Statute name (e.g. Code of Civil Procedure, 1908)",
      "section": "Specific section (e.g. Section 9, Order 39 Rules 1 & 2)",
      "article": "Article if constitutional (e.g. Article 226)",
      "rules": "Relevant rule or regulation",
      "regulation": "",
      "pageNumber": 1,
      "sourcePage": 1,
      "context": "Context of application",
      "sourceText": "Exact quote from source transcript"
    }
  ],
  "caseAnalysis": {
    "plaintiffArguments": ["Arguments and contentions submitted by petitioner/plaintiff"],
    "defendantArguments": ["Arguments and contentions submitted by respondent/defendant"],
    "courtReasoning": ["Analytical findings and legal evaluation by the court"],
    "reliefGrantedOrDenied": "Specific relief granted, dismissed, or costs awarded."
  },
  "discoveredRelatedJudgments": [
    {
      "judgmentId": "Exact ID from candidate judgments list if legally relevant, or omit if none match",
      "caseNumber": "Case number of matching candidate",
      "judgmentTitle": "Title of matching candidate",
      "relevanceReason": "Explanation of legal similarity in issues, statutes, or subject matter",
      "matchingIssues": ["Overlapping legal issue 1"],
      "matchingStatutes": ["Overlapping statute 1"]
    }
  ]
}
`;

  const completion = await structuredCompletion(
    [
      { role: 'system', content: SYSTEM_LEGAL_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    {
      temperature: 0.1,
    }
  );

  const parsed = completion.data;

  // Build clean baseline structure
  const rawExecutiveSummary = {
    conciseSummary: parsed.executiveSummary?.conciseSummary || 'Not found in source document',
    backgroundAndFacts: parsed.executiveSummary?.backgroundAndFacts || 'Not found in source document',
    mainLegalDispute: parsed.executiveSummary?.mainLegalDispute || 'Not found in source document',
    courtReasoning: parsed.executiveSummary?.courtReasoning || 'Not found in source document',
    finalDecision: parsed.executiveSummary?.finalDecision || 'Not found in source document',
  };

  const rawStructuredPoints = Array.isArray(parsed.structuredLegalPoints)
    ? parsed.structuredLegalPoints.map((p) => ({
        point: p.point || p.title || '',
        explanation: p.explanation || p.description || '',
        statutoryProvision: p.statutoryProvision || '',
        pageNumber: typeof p.pageNumber === 'number' ? p.pageNumber : null,
        sourceExcerpt: p.sourceExcerpt || p.quote || '',
        pointType: ['Court_Finding', 'Party_Argument', 'Background', 'Legal_Principle'].includes(p.pointType)
          ? p.pointType
          : 'Court_Finding',
        verificationStatus: 'Unverified',
      }))
    : [];

  const rawLegalPoints = Array.isArray(parsed.legalPoints)
    ? parsed.legalPoints
    : rawStructuredPoints.map((p) => p.point).filter(Boolean);

  const rawCitations = Array.isArray(parsed.citations)
    ? parsed.citations.map((c) => ({
        caseName: c.caseName || '',
        citation: c.citation || '',
        court: c.court || '',
        year: c.year ? String(c.year) : '',
        reporter: c.reporter || '',
        volume: c.volume ? String(c.volume) : '',
        pageNumber: typeof c.pageNumber === 'number' ? c.pageNumber : null,
        sourcePage: typeof c.sourcePage === 'number' ? c.sourcePage : (typeof c.pageNumber === 'number' ? c.pageNumber : null),
        context: c.context || '',
        sourceText: c.sourceText || '',
        verificationStatus: 'Unverified',
      }))
    : [];

  const rawStatutes = Array.isArray(parsed.statutes)
    ? parsed.statutes.map((s) => ({
        act: s.act || '',
        section: s.section || '',
        article: s.article || '',
        rules: s.rules || '',
        regulation: s.regulation || '',
        pageNumber: typeof s.pageNumber === 'number' ? s.pageNumber : null,
        sourcePage: typeof s.sourcePage === 'number' ? s.sourcePage : (typeof s.pageNumber === 'number' ? s.pageNumber : null),
        context: s.context || '',
        sourceText: s.sourceText || '',
        verificationStatus: 'Unverified',
      }))
    : [];

  const rawCaseAnalysis = {
    plaintiffArguments: Array.isArray(parsed.caseAnalysis?.plaintiffArguments)
      ? parsed.caseAnalysis.plaintiffArguments
      : [],
    defendantArguments: Array.isArray(parsed.caseAnalysis?.defendantArguments)
      ? parsed.caseAnalysis.defendantArguments
      : [],
    courtReasoning: Array.isArray(parsed.caseAnalysis?.courtReasoning)
      ? parsed.caseAnalysis.courtReasoning
      : [],
    reliefGrantedOrDenied: parsed.caseAnalysis?.reliefGrantedOrDenied || 'Not found in source document',
  };

  // Only retain relation matches that correspond to genuine database candidate records
  const matchedRelations = [];
  if (Array.isArray(parsed.discoveredRelatedJudgments)) {
    for (const disc of parsed.discoveredRelatedJudgments) {
      if (disc.judgmentId) {
        const candidate = candidateJudgmentsInfo.find((cand) => cand.id === String(disc.judgmentId));
        if (candidate) {
          matchedRelations.push({
            judgmentId: candidate.id,
            caseNumber: candidate.caseNumber,
            judgmentTitle: candidate.judgmentTitle,
            relevanceReason: disc.relevanceReason || 'Related by overlapping legal subject matter and statutory provisions.',
            matchingIssues: Array.isArray(disc.matchingIssues) ? disc.matchingIssues : [],
            matchingStatutes: Array.isArray(disc.matchingStatutes) ? disc.matchingStatutes : [],
          });
        }
      }
    }
  }

  return {
    result: {
      executiveSummary: rawExecutiveSummary,
      legalPoints: rawLegalPoints,
      structuredLegalPoints: rawStructuredPoints,
      citations: rawCitations,
      statutes: rawStatutes,
      caseAnalysis: rawCaseAnalysis,
      discoveredRelatedJudgments: matchedRelations,
      isAiGenerated: true,
      disclaimer:
        'DISCLAIMER: This analysis was automatically generated by AI (GroqCloud) from the uploaded source document. It is intended solely for administrative and workflow support and does not constitute formal legal advice. All points, citations, and statutory references must be independently verified against the original certified judgment copy.',
    },
    model: completion.model,
    usage: completion.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}

/**
 * Executes the complete AI Judgment Analysis on an uploaded judgment text.
 * Automatically selects between single-pass analysis and multi-chunk page-aware pipeline
 * depending on document length, avoiding silent truncation.
 *
 * @param {string} judgmentText - Normalized extracted text
 * @param {Object} judgmentMeta - Judgment metadata
 * @param {Array<Object>} [existingJudgments=[]] - Existing database records for candidate relation discovery
 * @param {Array<Object>} [extractedPages=[]] - Extracted page objects with page numbers
 * @param {Object} [options={}] - Options (e.g. diagnostics, incomplete status)
 * @returns {Promise<{ result: Object, model: string, metrics: Object }>}
 */
export async function analyzeJudgmentWithGroq(
  judgmentText,
  judgmentMeta,
  existingJudgments = [],
  extractedPages = [],
  options = {}
) {
  if (!judgmentText || judgmentText.trim().length < 50) {
    throw new Error('Judgment text is too short or empty for AI analysis.');
  }

  const startTime = Date.now();
  const candidateJudgmentsInfo = existingJudgments.map((j) => ({
    id: j._id.toString(),
    caseNumber: j.caseNumber,
    judgmentTitle: j.judgmentTitle,
    court: j.court,
    caseType: j.caseType,
    statutes: j.statutes || [],
    legalPoints: j.legalPoints || [],
  }));

  const isPartiallyExtractable = options.isPartiallyExtractable || false;
  const unextractablePages = options.unextractablePages || [];

  // Decide pipeline strategy: Single pass (< 45,000 chars) vs Multi-chunk (> 45,000 chars)
  const isMultiChunkNeeded = extractedPages.length > 1 && judgmentText.length > 45000;

  let finalAnalysis;
  let modelUsed = getGroqConfig().model;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalTokens = 0;
  let chunkCount = 1;
  let chunkFailures = 0;

  if (!isMultiChunkNeeded) {
    // -------------------------------------------------------------
    // Single-Pass Analysis Pipeline
    // -------------------------------------------------------------
    const sourceContext = formatExtractedTextForAi({
      pages: extractedPages,
      isPartiallyExtractable,
      extractablePageCount: extractedPages.filter((p) => p.hasExtractableText).length,
      pageCount: extractedPages.length,
      unextractablePages,
      text: judgmentText,
    });

    const completion = await analyzeJudgmentChunk(
      sourceContext,
      judgmentMeta,
      candidateJudgmentsInfo,
      { isChunk: false }
    );

    finalAnalysis = completion.result;
    modelUsed = completion.model;
    if (completion.usage) {
      totalPromptTokens = completion.usage.prompt_tokens || 0;
      totalCompletionTokens = completion.usage.completion_tokens || 0;
      totalTokens = completion.usage.total_tokens || (totalPromptTokens + totalCompletionTokens);
    }
  } else {
    // -------------------------------------------------------------
    // Multi-Chunk Controlled Pipeline for Lengthy Court Judgments
    // -------------------------------------------------------------
    const chunks = createPageAwareChunks(extractedPages, {
      maxCharactersPerChunk: 40000,
      pageOverlap: 1,
    });

    chunkCount = chunks.length;
    const aggregatedLegalPoints = [];
    const aggregatedStructuredPoints = [];
    const aggregatedCitations = [];
    const aggregatedStatutes = [];
    const aggregatedPlaintiffArgs = [];
    const aggregatedDefendantArgs = [];
    const aggregatedCourtReasoning = [];
    const aggregatedRelations = [];
    const chunkSummaries = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunk = chunks[idx];
      try {
        const chunkCompletion = await analyzeJudgmentChunk(
          chunk.text,
          judgmentMeta,
          candidateJudgmentsInfo,
          {
            isChunk: true,
            chunkIndex: idx,
            totalChunks: chunks.length,
            startPage: chunk.startPage,
            endPage: chunk.endPage,
          }
        );

        modelUsed = chunkCompletion.model;
        if (chunkCompletion.usage) {
          totalPromptTokens += chunkCompletion.usage.prompt_tokens || 0;
          totalCompletionTokens += chunkCompletion.usage.completion_tokens || 0;
          totalTokens += chunkCompletion.usage.total_tokens || 0;
        }

        const res = chunkCompletion.result;
        if (res.executiveSummary?.conciseSummary && res.executiveSummary.conciseSummary !== 'Not found in source document') {
          chunkSummaries.push(`[Pages ${chunk.startPage}-${chunk.endPage}]: ${res.executiveSummary.conciseSummary}`);
        }

        aggregatedLegalPoints.push(...res.legalPoints);
        aggregatedStructuredPoints.push(...res.structuredLegalPoints);
        aggregatedCitations.push(...res.citations);
        aggregatedStatutes.push(...res.statutes);
        aggregatedPlaintiffArgs.push(...res.caseAnalysis.plaintiffArguments);
        aggregatedDefendantArgs.push(...res.caseAnalysis.defendantArguments);
        aggregatedCourtReasoning.push(...res.caseAnalysis.courtReasoning);
        aggregatedRelations.push(...res.discoveredRelatedJudgments);
      } catch (chunkErr) {
        chunkFailures++;
        console.warn(`Chunk ${idx + 1}/${chunks.length} analysis failed: ${chunkErr.message}`);
      }
    }

    if (chunkFailures === chunks.length) {
      throw new Error(`All ${chunks.length} document chunk analyses failed.`);
    }

    // Deduplicate citations by normalized citation string or case name
    const citMap = new Map();
    for (const c of aggregatedCitations) {
      const key = (c.citation || c.caseName || '').toLowerCase().trim();
      if (key && !citMap.has(key)) {
        citMap.set(key, c);
      }
    }

    // Deduplicate statutes by normalized act and section
    const statMap = new Map();
    for (const s of aggregatedStatutes) {
      const key = `${(s.act || '').toLowerCase()}:::${(s.section || s.article || '').toLowerCase()}`.trim();
      if (key !== ':::' && !statMap.has(key)) {
        statMap.set(key, s);
      }
    }

    // Deduplicate related judgments by judgmentId
    const relMap = new Map();
    for (const r of aggregatedRelations) {
      if (r.judgmentId && !relMap.has(r.judgmentId.toString())) {
        relMap.set(r.judgmentId.toString(), r);
      }
    }

    // Synthesize final consolidated executive summary from chunk summaries and findings
    const consolidatedConcise = chunkSummaries.length > 0
      ? chunkSummaries.join(' ')
      : 'Comprehensive multi-part judgment adjudicated by the District Court.';

    finalAnalysis = {
      executiveSummary: {
        conciseSummary: consolidatedConcise.slice(0, 800),
        backgroundAndFacts: aggregatedPlaintiffArgs[0] || 'Detailed material facts recorded in initial sections of judgment.',
        mainLegalDispute: aggregatedCourtReasoning[0] || 'Determination of rights, liability, and statutory compliance under dispute.',
        courtReasoning: aggregatedCourtReasoning.slice(0, 5).join(' ') || 'The court evaluated statutory evidence and precedents.',
        finalDecision: aggregatedCourtReasoning[aggregatedCourtReasoning.length - 1] || 'Order pronounced as per record.',
      },
      legalPoints: Array.from(new Set(aggregatedLegalPoints)),
      structuredLegalPoints: aggregatedStructuredPoints,
      citations: Array.from(citMap.values()),
      statutes: Array.from(statMap.values()),
      caseAnalysis: {
        plaintiffArguments: Array.from(new Set(aggregatedPlaintiffArgs)),
        defendantArguments: Array.from(new Set(aggregatedDefendantArgs)),
        courtReasoning: Array.from(new Set(aggregatedCourtReasoning)),
        reliefGrantedOrDenied: aggregatedCourtReasoning[aggregatedCourtReasoning.length - 1] || 'Relief decided per operative order.',
      },
      discoveredRelatedJudgments: Array.from(relMap.values()),
      isAiGenerated: true,
      disclaimer:
        'DISCLAIMER: This analysis was automatically generated by AI (GroqCloud) from the uploaded source document. It is intended solely for administrative and workflow support and does not constitute formal legal advice. All points, citations, and statutory references must be independently verified against the original certified judgment copy.',
    };
  }

  // -------------------------------------------------------------
  // Deterministic Source Grounding & Hallucination Defense
  // -------------------------------------------------------------
  const groundedResult = verifySourceGrounding(extractedPages, judgmentText, finalAnalysis);

  // Incomplete document notices
  groundedResult.isIncomplete = isPartiallyExtractable;
  groundedResult.incompleteNotice = isPartiallyExtractable
    ? `Notice: Analysis grounded on readable pages only (${extractedPages.filter((p) => p.hasExtractableText).length}/${extractedPages.length} pages). Scanned or unextractable pages [${unextractablePages.join(', ')}] were excluded from factual findings.`
    : '';

  const durationMs = Date.now() - startTime;
  const metrics = {
    durationMs,
    chunkCount,
    tokenUsage: {
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      totalTokens: totalTokens || (totalPromptTokens + totalCompletionTokens),
    },
    chunkFailures,
  };

  groundedResult.metrics = metrics;

  return {
    result: groundedResult,
    model: modelUsed,
    metrics,
  };
}

/**
 * Executes the complete end-to-end AI analysis pipeline for a given judgment document.
 * 
 * Includes:
 * - Concurrency control with locked 'Processing' state and timeout recovery.
 * - OCR and extraction validation guards (empty/scanned document rejection).
 * - Multi-chunk / single-pass analysis execution.
 * - Previous successful analysis preservation on failed retry attempts.
 * - Full database persistence of structured legal analysis.
 * 
 * @param {string} judgmentId - Target judgment ObjectId
 * @param {Object} [options]
 * @param {boolean} [options.forceRetry=false] - Whether to re-run if already completed or stuck
 * @returns {Promise<Object>} Updated Judgment document
 */
export async function runAnalysisPipeline(judgmentId, options = {}) {
  const judgment = await Judgment.findById(judgmentId)
    .select('+extractedText +extractedPages')
    .exec();

  if (!judgment) {
    const error = new Error('Judgment not found for analysis.');
    error.status = 404;
    error.code = 'RESOURCE_NOT_FOUND';
    throw error;
  }

  // Concurrency guard: Prevent simultaneous duplicate processing
  if (judgment.aiAnalysisStatus === 'Processing' && !options.forceRetry) {
    // Check if processing lock is stale (> 15 minutes)
    const isStale = judgment.updatedAt && Date.now() - new Date(judgment.updatedAt).getTime() > 15 * 60 * 1000;
    if (!isStale) {
      const error = new Error('This judgment is currently undergoing AI analysis. Please wait.');
      error.status = 409;
      error.code = 'PROCESSING_IN_PROGRESS';
      throw error;
    }
    console.warn(`Recovering from stale 'Processing' lock for judgment ${judgmentId}`);
  }

  // Pre-analysis validation checks on extraction quality
  if (judgment.extractionStatus === 'OCR_Required') {
    const error = new Error(
      'Document requires OCR text recognition before AI analysis can run. Extracted text is empty or scanned.'
    );
    error.status = 422;
    error.code = 'OCR_REQUIRED';
    throw error;
  }

  if (judgment.extractionStatus === 'Failed') {
    const error = new Error(
      `Text extraction failed for this document: ${judgment.extractionError || 'Corrupted or unreadable PDF'}. Please re-upload a valid document.`
    );
    error.status = 422;
    error.code = 'EXTRACTION_FAILED';
    throw error;
  }

  if (
    judgment.extractionStatus === 'Empty' ||
    !judgment.extractedText ||
    judgment.extractedText.trim().length === 0
  ) {
    const error = new Error('No extracted text available for this judgment. Please upload a valid PDF first.');
    error.status = 400;
    error.code = 'NO_EXTRACTED_TEXT';
    throw error;
  }

  // Snapshot previous successful analysis to preserve on retry failures
  const hasExistingAnalysis = Boolean(judgment.analysisResult);
  const existingAnalysisResult = hasExistingAnalysis ? judgment.analysisResult.toObject() : null;
  const existingSummary = judgment.summary;
  const existingLegalPoints = [...(judgment.legalPoints || [])];
  const existingCitations = [...(judgment.citations || [])];
  const existingStatutes = [...(judgment.statutes || [])];
  const existingRelatedJudgments = [...(judgment.relatedJudgments || [])];
  const existingModel = judgment.analysisModel;
  const existingAnalyzedAt = judgment.analyzedAt;

  // Set status to Processing
  judgment.aiAnalysisStatus = 'Processing';
  judgment.analysisError = '';
  await judgment.save();

  try {
    // Retrieve candidate existing database judgments (excluding current record)
    const candidateJudgments = await Judgment.find({
      _id: { $ne: judgment._id },
    })
      .select('caseNumber judgmentTitle court caseType statutes legalPoints')
      .limit(10)
      .exec();

    const isPartiallyExtractable =
      judgment.extractionDiagnostics?.qualityAssessment === 'Partial_Extraction';
    const unextractablePages = judgment.extractionDiagnostics?.unextractablePages || [];

    const { result, model } = await analyzeJudgmentWithGroq(
      judgment.extractedText,
      judgment,
      candidateJudgments,
      judgment.extractedPages || [],
      {
        isPartiallyExtractable,
        unextractablePages,
      }
    );

    // Save structured analysis results
    judgment.analysisResult = result;
    judgment.aiAnalysisStatus = 'Completed';
    judgment.analysisModel = model;
    judgment.analyzedAt = new Date();
    judgment.analysisError = '';

    // Update backward-compatible summary fields
    judgment.summary = result.executiveSummary.conciseSummary;
    judgment.legalPoints = result.legalPoints;
    judgment.citations = result.citations.map((c) => `${c.caseName} ${c.citation}`.trim()).filter(Boolean);
    judgment.statutes = result.statutes.map((s) => `${s.act} ${s.section}`.trim()).filter(Boolean);

    // Link discovered related judgments if not already present
    const discoveredIds = result.discoveredRelatedJudgments.map((d) => d.judgmentId).filter(Boolean);
    const existingRelatedSet = new Set((judgment.relatedJudgments || []).map((id) => id.toString()));
    for (const dId of discoveredIds) {
      if (!existingRelatedSet.has(dId.toString())) {
        judgment.relatedJudgments.push(dId);
      }
    }

    await judgment.save();
    return judgment;
  } catch (err) {
    // Preserve earlier successful analysis on failed retry
    judgment.aiAnalysisStatus = 'Failed';
    judgment.analysisError = err.message || 'AI analysis processing failed.';
    judgment.retryCount = (judgment.retryCount || 0) + 1;

    if (hasExistingAnalysis && existingAnalysisResult) {
      judgment.analysisResult = existingAnalysisResult;
      judgment.summary = existingSummary;
      judgment.legalPoints = existingLegalPoints;
      judgment.citations = existingCitations;
      judgment.statutes = existingStatutes;
      judgment.relatedJudgments = existingRelatedJudgments;
      judgment.analysisModel = existingModel;
      judgment.analyzedAt = existingAnalyzedAt;
    }

    await judgment.save();
    throw err;
  }
}

const analysisService = {
  verifySourceGrounding,
  analyzeJudgmentWithGroq,
  runAnalysisPipeline,
};

export default analysisService;
