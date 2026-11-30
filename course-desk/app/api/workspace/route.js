import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { applyAction, refreshWorkspace, seedWorkspace } from '../../../lib/workspace.mjs';

const cookieName = 'coursedesk_workspace';
const headers = { 'Cache-Control': 'no-store' };
const idFormat = /^[a-f0-9-]{36}$/;
const serviceUrl = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;

async function database(query, options = {}) {
  const result = await fetch(new URL('/rest/v1/demo_workspaces' + query, serviceUrl), {
    ...options,
    cache: 'no-store',
    headers: {
      apikey: secret,
      'Content-Type': 'application/json',
      ...(secret.startsWith('eyJ') ? { Authorization: 'Bearer ' + secret } : {}),
      ...options.headers,
    },
  });
  if (!result.ok) throw new Error('Supabase request failed with status ' + result.status);
  if (result.status === 204) return null;
  const body = await result.text();
  return body ? JSON.parse(body) : null;
}

async function session() {
  const jar = await cookies();
  const existing = jar.get(cookieName)?.value;
  if (existing && idFormat.test(existing)) return existing;
  const id = randomUUID();
  jar.set(cookieName, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_HTTP_DEMO !== '1', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return id;
}

async function load(id) {
  const filter = '?id=eq.' + id + '&select=revision,snapshot';
  const [found] = await database(filter);
  if (found) return found;
  await database('?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ id, snapshot: seedWorkspace() }),
  });
  const [created] = await database(filter);
  if (!created) throw new Error('Workspace was not initialized');
  return created;
}

export async function GET() {
  if (!serviceUrl || !secret) return Response.json({ mode: 'browser' }, { headers });
  try {
    const workspace = await load(await session());
    return Response.json({ mode: 'supabase', state: refreshWorkspace(workspace.snapshot) }, { headers });
  } catch (error) {
    console.error(error.message);
    return Response.json({ error: 'The shared database could not be reached. Check the Supabase configuration.' }, { status: 503, headers });
  }
}

export async function POST(request) {
  if (!serviceUrl || !secret) return Response.json({ error: 'Supabase is unavailable.' }, { status: 503, headers });
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || new URL(origin).host !== host) return Response.json({ error: 'Invalid request origin.' }, { status: 403, headers });
  try {
    const action = await request.json();
    if (!action || typeof action !== 'object') return Response.json({ error: 'Invalid action.' }, { status: 400, headers });
    const workspaceId = await session();
    const context = { id: 'CD-' + randomUUID(), at: new Date().toISOString() };
    for (let attempt = 0; attempt < 4; attempt++) {
      const { revision, snapshot } = await load(workspaceId);
      let state;
      try {
        state = applyAction(snapshot, action, context);
      } catch (error) {
        return Response.json({ error: error.message }, { status: 400, headers });
      }
      const result = await database('?id=eq.' + workspaceId + '&revision=eq.' + revision + '&select=revision', {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ snapshot: state, revision: revision + 1 }),
      });
      if (result.length) return Response.json({ state }, { headers });
    }
    return Response.json({ error: 'The ticket changed during this update. Try again.' }, { status: 409, headers });
  } catch (error) {
    console.error(error.message);
    return Response.json({ error: 'The update could not be saved. Try again.' }, { status: 503, headers });
  }
}
