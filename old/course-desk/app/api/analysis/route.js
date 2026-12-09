import { analyzeWithPython } from '../../../lib/analysis/python-worker.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const input = await request.json().catch(() => null);
  const text = input?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 12000) {
    return Response.json({ error: 'Invalid text for analysis.' }, { status: 400 });
  }
  try {
    return Response.json({ analysis: await analyzeWithPython(text) });
  } catch {
    return Response.json({ error: 'Python analysis is unavailable.' }, { status: 503 });
  }
}
