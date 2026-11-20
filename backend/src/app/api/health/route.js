import { NextResponse } from 'next/server';
import { isConnected, connectDB } from '@/lib/db';
import { testGroqConnection } from '@/lib/groq';

/**
 * GET /api/health
 *
 * Reports:
 * - Backend operational status
 * - MongoDB connection status (attempting active connection check if idle)
 * - Groq provider configuration status
 * - Groq live reachability ONLY when requested via query param (?probe=true),
 *   avoiding expensive or rate-limited external calls on routine uptime polling.
 *
 * Never exposes credentials, API keys, or raw connection strings.
 */
export async function GET(request) {
  // Check or ensure MongoDB connection
  let dbStatus = isConnected() ? 'connected' : 'disconnected';
  if (dbStatus === 'disconnected') {
    try {
      await connectDB();
      dbStatus = isConnected() ? 'connected' : 'disconnected';
    } catch {
      dbStatus = 'unavailable';
    }
  }

  const isConfigured = Boolean(process.env.GROQ_API_KEY);
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

  // Only perform network probe to Groq if explicitly requested via ?probe=true
  const { searchParams } = new URL(request.url);
  const shouldProbe = searchParams.get('probe') === 'true';

  let isReachable = null;
  if (shouldProbe && isConfigured) {
    try {
      isReachable = await testGroqConnection();
    } catch {
      isReachable = false;
    }
  }

  const responsePayload = {
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    service: 'JUSTIQ-AI District Court Backend API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
    },
    aiProvider: {
      provider: 'GroqCloud',
      configured: isConfigured,
      model,
      reachable: isReachable !== null ? isReachable : 'not_probed',
    },
  };

  return NextResponse.json(responsePayload, {
    status: dbStatus === 'connected' ? 200 : 503,
  });
}
