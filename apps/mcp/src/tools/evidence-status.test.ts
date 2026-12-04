import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { Api } from '../client.js';
import { createServer } from '../server.js';

interface Call {
  method: string;
  path: string;
  body: unknown;
}

async function connect(reply: { status?: number; json?: unknown } = {}) {
  const calls: Call[] = [];
  const send = (async (input: string | URL, init?: RequestInit) => {
    calls.push({
      method: String(init?.method),
      path: new URL(String(input)).pathname.replace('/v1', ''),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify(reply.json ?? { id: 'e1', status: 'final' }), {
      status: reply.status ?? 200,
    });
  }) as typeof fetch;
  const api = new Api({ apiUrl: 'https://api.test', apiKey: 'secret-key' }, send);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer(api).connect(serverSide);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(clientSide);
  return { client, calls };
}

const call = async (client: Client, name: string, args: Record<string, unknown>) => {
  const result = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { text: string }[];
  };
  return { isError: result.isError ?? false, text: result.content[0]!.text };
};

describe('set_evidence_status', () => {
  it('only says what it would do until the person has said yes', async () => {
    const { client, calls } = await connect();
    const { text } = await call(client, 'set_evidence_status', {
      controlId: 'c1',
      evidenceId: 'e1',
      status: 'final',
    });
    expect(JSON.parse(text)).toMatchObject({ willMark: { evidenceId: 'e1', as: 'final' } });
    expect(calls).toHaveLength(0);
  });

  it('marks the proof once confirmed', async () => {
    const { client, calls } = await connect();
    await call(client, 'set_evidence_status', {
      controlId: 'c1',
      evidenceId: 'e1',
      status: 'draft',
      confirmed: true,
    });
    expect(calls).toEqual([
      { method: 'PUT', path: '/controls/c1/evidence/e1/status', body: { status: 'draft' } },
    ]);
  });

  it('cannot be used to approve', async () => {
    const { client, calls } = await connect();
    const { isError } = await call(client, 'set_evidence_status', {
      controlId: 'c1',
      evidenceId: 'e1',
      status: 'approved',
      confirmed: true,
    });
    expect(isError).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe('approve_evidence', () => {
  it('only says what it would do until the person has said yes', async () => {
    const { client, calls } = await connect();
    const { text } = await call(client, 'approve_evidence', { controlId: 'c1', evidenceId: 'e1' });
    expect(JSON.parse(text)).toMatchObject({ willDo: { action: 'approve' } });
    expect(calls).toHaveLength(0);
  });

  it('approves once confirmed, and takes an approval back when asked', async () => {
    const { client, calls } = await connect();
    await call(client, 'approve_evidence', { controlId: 'c1', evidenceId: 'e1', confirmed: true });
    await call(client, 'approve_evidence', {
      controlId: 'c1',
      evidenceId: 'e1',
      approved: false,
      confirmed: true,
    });
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['PUT', '/controls/c1/evidence/e1/approval', { approved: true }],
      ['PUT', '/controls/c1/evidence/e1/approval', { approved: false }],
    ]);
  });

  it('tells the person when the key is not allowed to approve', async () => {
    const { client } = await connect({ status: 403, json: { statusCode: 403, code: 'FORBIDDEN' } });
    const { isError } = await call(client, 'approve_evidence', {
      controlId: 'c1',
      evidenceId: 'e1',
      confirmed: true,
    });
    expect(isError).toBe(true);
  });
});

describe('review_evidence', () => {
  const review = { controlId: 'c1', evidenceIds: ['e1', 'e2'], decision: 'approve' };

  it('only says what it would do until the person has said yes', async () => {
    const { client, calls } = await connect();
    const { text } = await call(client, 'review_evidence', { ...review, comment: 'Fine' });
    expect(JSON.parse(text)).toMatchObject({
      willDo: { decision: 'approve', evidenceIds: ['e1', 'e2'], comment: 'Fine' },
    });
    expect(calls).toHaveLength(0);
  });

  it('sends the whole review in one request once confirmed', async () => {
    const { client, calls } = await connect({ json: [] });
    await call(client, 'review_evidence', { ...review, comment: 'Fine', confirmed: true });
    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/controls/c1/evidence/review',
        body: { decision: 'approve', evidenceIds: ['e1', 'e2'], comment: 'Fine' },
      },
    ]);
  });

  it('needs a comment to ask for changes, and sends nothing without one', async () => {
    const { client, calls } = await connect();
    const { isError } = await call(client, 'review_evidence', {
      ...review,
      decision: 'request_changes',
      confirmed: true,
    });
    expect(isError).toBe(true);
    expect(calls).toHaveLength(0);
  });
});
