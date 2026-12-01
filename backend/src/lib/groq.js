// Centralized GroqCloud Client Service for JUSTIQ-AI
const GROQ_BASE_URL = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
const DEFAULT_TIMEOUT_MS = 60000;
const DEFAULT_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

// Validates and retrieves required Groq configurations
export function getGroqConfig()
{
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL;
  const baseUrl = process.env.GROQ_BASE_URL || GROQ_BASE_URL;

  if (!apiKey && (process.env.MOCK_GROQ === 'true' || process.env.NODE_ENV === 'test'))
  {
    return { apiKey: 'mock-groq-key', model, baseUrl };
  }

  if (!apiKey)
  {
    const error = new Error('Missing GROQ_API_KEY environment variable. Groq API calls require a valid API key.');
    error.status = 500;
    error.code = 'CONFIG_MISSING_API_KEY';
    throw error;
  }

  return { apiKey, model, baseUrl };
}

// Executes a chat completion request against GroqCloud with controlled retries and exponential backoff
export async function chatCompletion(messages, options = {})
{
  const { apiKey, model: defaultModel, baseUrl } = getGroqConfig();
  const model = options.model || defaultModel;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries !== undefined ? options.maxRetries : 2;

  if (!Array.isArray(messages) || messages.length === 0)
  {
    throw new Error('Groq chatCompletion requires a non-empty array of messages.');
  }

  const payload = {
    model,
    messages,
    temperature: options.temperature !== undefined ? options.temperature : 0.1,
  };

  if (options.max_tokens)
  {
    payload.max_tokens = options.max_tokens;
  }
  if (options.response_format)
  {
    payload.response_format = options.response_format;
  }

  if (process.env.MOCK_GROQ === 'true')
  {
    return {
      content: JSON.stringify({
        executiveSummary: {
          conciseSummary: 'Commercial suit for breach of contract and recovery of damages under Section 73 of Indian Contract Act.',
          backgroundAndFacts: 'Plaintiff entered into a contract with Defendant for supply and construction materials.',
          mainLegalDispute: 'Whether the delay constitutes a material breach entitling liquidated damages.',
          courtReasoning: 'The court applied the doctrine established in cited precedent to grant interim protection.',
          finalDecision: 'Interim relief granted in favour of Plaintiff; Defendant restrained from encashing bank guarantee.',
        },
        legalPoints: [
          'Order 39 Rules 1 & 2 of CPC application for interim injunction',
          'Breach of contract damages under Section 73 Indian Contract Act',
        ],
        citations: [
          {
            caseName: 'Apex Infra vs Metro Rail',
            citation: '(2020) 2 SCC 55',
            court: 'Supreme Court of India',
            pageNumber: 1,
            sourceText: 'As per citation (2020) 2 SCC 55, interim relief is granted.',
          },
        ],
        statutes: [
          {
            act: 'Indian Contract Act, 1872',
            section: 'Section 73',
            rules: '',
            pageNumber: 1,
            sourceText: 'claims damages under Section 73 of the Indian Contract Act, 1872',
          },
        ],
        caseAnalysis: {
          plaintiffArguments: ['Plaintiff fulfilled obligations within stipulated timeline.'],
          defendantArguments: ['Delay was caused due to force majeure site constraints.'],
          courtReasoning: ['Prima facie balance of convenience tilts in favor of the plaintiff.'],
          reliefGrantedOrDenied: 'Interim injunction granted.',
        },
        discoveredRelatedJudgments: [],
      }),
      role: 'assistant',
      model,
      usage: { prompt_tokens: 150, completion_tokens: 300, total_tokens: 450 },
    };
  }

  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  const url = `${cleanBaseUrl}/chat/completions`;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++)
  {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try
    {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok)
      {
        let errorDetail = '';
        let errorCode = 'GROQ_API_ERROR';
        try
        {
          const errJson = await response.json();
          errorDetail = errJson.error?.message || JSON.stringify(errJson);
          errorCode = errJson.error?.code || errJson.error?.type || errorCode;
        }
        catch
        {
          errorDetail = await response.text();
        }

        const isTransient = response.status === 429 || (response.status >= 500 && response.status < 600);
        const error = new Error(`GroqCloud API error (status ${response.status}): ${errorDetail || response.statusText}`);
        error.status = response.status;
        error.code = errorCode;

        if (!isTransient || attempt === maxRetries)
        {
          throw error;
        }

        lastError = error;
        const backoffMs = 1000 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }

      const data = await response.json();
      const message = data.choices?.[0]?.message;

      return {
        content: message?.content || '',
        role: message?.role || 'assistant',
        model: data.model || model,
        usage: data.usage || null,
      };
    }
    catch (err)
    {
      clearTimeout(timer);
      if (err.name === 'AbortError')
      {
        const timeoutError = new Error(`Groq API request timed out after ${timeoutMs}ms.`);
        timeoutError.status = 504;
        timeoutError.code = 'GROQ_TIMEOUT';
        throw timeoutError;
      }

      if (err.status && err.status !== 429 && err.status < 500)
      {
        throw err;
      }

      lastError = err;
      if (attempt < maxRetries)
      {
        const backoffMs = 1000 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }
  }

  throw lastError;
}

// Resilient JSON extractor that parses valid JSON directly, handles markdown code fences, and extracts JSON objects/arrays
export function extractAndParseJson(rawText)
{
  if (!rawText || typeof rawText !== 'string')
  {
    throw new Error('Raw response is empty or non-string.');
  }

  const trimmed = rawText.trim();
  try
  {
    return JSON.parse(trimmed);
  }
  catch {}

  const cleaned = trimmed.replace(/^```(?:json)?\s*/im, '').replace(/\s*```$/im, '').trim();
  try
  {
    return JSON.parse(cleaned);
  }
  catch {}

  const match = cleaned.match(/[{\[][\s\S]*[}\]]/);
  if (match)
  {
    try
    {
      return JSON.parse(match[0]);
    }
    catch {}
  }

  throw new Error('Unable to extract valid JSON from response.');
}

// Convenience helper to request structured JSON output from GroqCloud
export async function structuredCompletion(messages, options = {})
{
  const result = await chatCompletion(messages, {
    ...options,
    response_format: { type: 'json_object' },
  });

  try
  {
    const parsed = extractAndParseJson(result.content);
    return {
      data: parsed,
      raw: result.content,
      model: result.model,
      usage: result.usage,
    };
  }
  catch (err)
  {
    const parseError = new Error(`Failed to parse Groq structured JSON response: ${err.message}. Content: ${result.content.slice(0, 200)}...`);
    parseError.status = 502;
    parseError.code = 'MALFORMED_AI_RESPONSE';
    throw parseError;
  }
}

// Live connectivity probe for health-check
export async function testGroqConnection()
{
  try
  {
    const { apiKey, baseUrl, model } = getGroqConfig();
    const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(`${cleanBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  }
  catch
  {
    return false;
  }
}

const groqService = {
  getGroqConfig,
  chatCompletion,
  structuredCompletion,
  testGroqConnection,
};

export default groqService;
