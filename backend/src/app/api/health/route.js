import { NextResponse } from 'next/server';
import { isConnected, connectDB } from '@/lib/db';
import { testGroqConnection } from '@/lib/groq';

// GET /api/health - Reports backend operational status, DB connectivity, and Groq status
export async function GET(request)
{
  let dbStatus = isConnected() ? 'connected' : 'disconnected';
  if (dbStatus === 'disconnected')
  {
    try
    {
      await connectDB();
      dbStatus = isConnected() ? 'connected' : 'disconnected';
    }
    catch
    {
      dbStatus = 'unavailable';
    }
  }

  const isConfigured = Boolean(process.env.GROQ_API_KEY);
  const shouldProbe = new URL(request.url).searchParams.get('probe') === 'true';
  const isReachable = shouldProbe && isConfigured ? await testGroqConnection().catch(() => false) : 'not_probed';

  return NextResponse.json(
    {
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      service: 'JUSTIQ-AI District Court Backend API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      database: { status: dbStatus },
      aiProvider: {
        provider: 'GroqCloud',
        configured: isConfigured,
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        reachable: isReachable,
      },
    },
    { status: dbStatus === 'connected' ? 200 : 503 }
  );
}
