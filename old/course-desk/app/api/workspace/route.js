import { randomUUID } from 'node:crypto';
import { applyAction, refreshWorkspace } from '../../../lib/workspace.mjs';

const defaultWorkspaceId = '1d174396-0dbd-4739-9db7-f3adf325f054';
const headers = { 'Cache-Control': 'no-store' };
const idFormat = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sharedWorkspaceId = process.env.SUPABASE_WORKSPACE_ID?.trim() || defaultWorkspaceId;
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

function workspaceId() {
  if (!idFormat.test(sharedWorkspaceId)) throw new Error('SUPABASE_WORKSPACE_ID must be a UUID.');
  return sharedWorkspaceId.toLowerCase();
}

async function load(id) {
  const filter = '?id=eq.' + id + '&select=revision,snapshot';
  const [found] = await database(filter);
  if (found) return found;
  await database('?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ id, snapshot: { tickets: [] } }),
  });
  const [created] = await database(filter);
  if (!created) throw new Error('Workspace was not initialized');
  return created;
}

async function save(id, revision, state) {
  const result = await database('?id=eq.' + id + '&revision=eq.' + revision + '&select=revision', {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ snapshot: state, revision: revision + 1 }),
  });
  return result[0]?.revision;
}

async function importLegacyWorkspace(id, legacyId) {
  const [legacy] = await database('?id=eq.' + legacyId + '&select=snapshot');
  const oldTickets = legacy?.snapshot.tickets ?? [];
  for (let attempt = 0; attempt < 4; attempt++) {
    const shared = await load(id);
    const existing = new Set(shared.snapshot.tickets.map(ticket => ticket.id));
    const missing = oldTickets.filter(ticket => !existing.has(ticket.id));
    if (!missing.length) return shared;
    const snapshot = { ...shared.snapshot, tickets: [...shared.snapshot.tickets, ...missing] };
    const revision = await save(id, shared.revision, snapshot);
    if (revision !== undefined) return { revision, snapshot };
  }
  throw new Error('Could not import the previous workspace after concurrent updates.');
}

export async function GET(request) {
  if (!serviceUrl || !secret) return Response.json({ mode: 'browser' }, { headers });
  try {
    const id = workspaceId();
    const legacyId = request.cookies.get('coursedesk_workspace')?.value.toLowerCase();
    const migrate = legacyId && legacyId !== id && idFormat.test(legacyId);
    const workspace = migrate ? await importLegacyWorkspace(id, legacyId) : await load(id);
    const response = Response.json({
      mode: 'supabase',
      workspaceScope: 'shared',
      revision: workspace.revision,
      state: refreshWorkspace(workspace.snapshot),
    }, { headers });
    if (migrate) response.headers.append('Set-Cookie', 'coursedesk_workspace=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
    return response;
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
    const id = workspaceId();
    const context = { id: 'CD-' + randomUUID(), at: new Date().toISOString() };
    for (let attempt = 0; attempt < 4; attempt++) {
      const { revision, snapshot } = await load(id);
      let state;
      try {
        state = applyAction(snapshot, action, context);
      } catch (error) {
        return Response.json({ error: error.message }, { status: 400, headers });
      }
      if (state === snapshot) return Response.json({ state, revision }, { headers });
      const savedRevision = await save(id, revision, state);
      if (savedRevision !== undefined) return Response.json({ state, revision: savedRevision }, { headers });
    }
    return Response.json({ error: 'The ticket changed during this update. Try again.' }, { status: 409, headers });
  } catch (error) {
    console.error(error.message);
    return Response.json({ error: 'The update could not be saved. Try again.' }, { status: 503, headers });
  }
}
