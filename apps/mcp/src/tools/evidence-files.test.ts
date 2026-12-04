import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Api } from '../client.js';
import { MANIFEST_NAME, readManifest } from '../proof-folder.js';
import { createServer } from '../server.js';

const CONTROL = { id: 'DPDP-R6-01', title: 'Encryption' };
const FILE = { id: 'e1', kind: 'file', title: 'scan.pdf', fileName: 'scan.pdf', status: 'final' };
const NOTE = { id: 'e2', kind: 'note', title: 'Reviewed', status: 'final' };
const REQUIREMENT = { id: 'r1', title: 'TLS scan', evidence: [FILE, NOTE] };

interface Call {
  method: string;
  url: string;
  key: string | undefined;
  form: FormData | null;
}

/** A fake API and a fake file server behind one fetch. */
function fakeFetch(calls: Call[]): typeof fetch {
  return (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const form = init?.body instanceof FormData ? init.body : null;
    calls.push({
      method: String(init?.method),
      url: url.toString(),
      key: headers['x-api-key'],
      form,
    });
    const path = url.host === 'files.test' ? url.pathname : url.pathname.replace('/v1', '');
    return answer(`${init?.method} ${path}`, form);
  }) as typeof fetch;
}

function answer(route: string, form: FormData | null): Response {
  const json = (body: unknown) => new Response(JSON.stringify(body));
  if (route === 'GET /proof') return json({ items: [{ id: 'r1' }], control: CONTROL });
  if (route === 'GET /proof/r1') return json({ requirement: REQUIREMENT, control: CONTROL });
  if (route === `GET /controls/${CONTROL.id}/evidence`) return json({ archived: [], other: [] });
  if (route === `GET /controls/${CONTROL.id}/evidence/e1/download`) {
    return json({ url: 'https://files.test/e1', expiresAt: 'x' });
  }
  if (route === 'GET /e1') return new Response('original');
  if (route === `POST /controls/${CONTROL.id}/evidence/files`) {
    return json({ id: 'e9', title: String(form?.get('title')), status: 'draft' });
  }
  return new Response('{}', { status: 404 });
}

async function connect(calls: Call[]) {
  const api = new Api({ apiUrl: 'https://api.test', apiKey: 'secret-key' }, fakeFetch(calls));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer(api).connect(serverSide);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(clientSide);
  return client;
}

const run = async (client: Client, name: string, args: Record<string, unknown>) => {
  const result = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { text: string }[];
  };
  const text = result.content[0]!.text;
  return { isError: result.isError ?? false, data: result.isError ? text : JSON.parse(text) };
};

let folder: string;
const saved = () => join(folder, 'DPDP-R6-01 Encryption', 'TLS scan', 'scan.pdf');

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'neeti-proof-'));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe('download_evidence', () => {
  it('saves each file under its control and requirement, and remembers where it came from', async () => {
    const client = await connect([]);
    const { data } = await run(client, 'download_evidence', { folder, controlId: CONTROL.id });
    expect(data).toMatchObject({
      files: [{ path: 'DPDP-R6-01 Encryption/TLS scan/scan.pdf', result: 'downloaded' }],
      linksAndNotesNotSaved: 1,
    });
    expect(await readFile(saved(), 'utf8')).toBe('original');
    expect(Object.values(await readManifest(folder))[0]).toMatchObject({
      controlId: CONTROL.id,
      evidenceId: 'e1',
      proofRequirementId: 'r1',
      status: 'final',
    });
  });

  it('does not send the API key to the file server', async () => {
    const calls: Call[] = [];
    await run(await connect(calls), 'download_evidence', { folder, controlId: CONTROL.id });
    const toFiles = calls.filter((call) => new URL(call.url).origin === 'https://files.test');
    const toApi = calls.filter((call) => new URL(call.url).origin === 'https://api.test');
    expect(toFiles.length).toBeGreaterThan(0);
    expect(toFiles.every((call) => !call.key)).toBe(true);
    expect(toApi.every((call) => call.key === 'secret-key')).toBe(true);
  });

  it('leaves a file edited on this computer as it is', async () => {
    const client = await connect([]);
    await run(client, 'download_evidence', { folder, controlId: CONTROL.id });
    await writeFile(saved(), 'my edit');
    const { data } = await run(client, 'download_evidence', { folder, controlId: CONTROL.id });
    expect(data).toMatchObject({ files: [{ result: 'skipped' }] });
    expect(await readFile(saved(), 'utf8')).toBe('my edit');
  });

  it('refuses a folder that is not a full path', async () => {
    const { isError } = await run(await connect([]), 'download_evidence', {
      folder: 'proof',
      controlId: CONTROL.id,
    });
    expect(isError).toBe(true);
  });
});

describe('upload_evidence_changes', () => {
  it('lists what would go up and uploads nothing until it is confirmed', async () => {
    const calls: Call[] = [];
    const client = await connect(calls);
    await run(client, 'download_evidence', { folder, controlId: CONTROL.id });

    const none = await run(client, 'upload_evidence_changes', { folder });
    expect(none.data).toMatchObject({ willUpload: [], unchanged: 1 });

    await writeFile(saved(), 'edited');
    const preview = await run(client, 'upload_evidence_changes', { folder });
    expect(preview.data).toMatchObject({
      willUpload: [{ title: 'scan.pdf (edited)', proofRequirementId: 'r1' }],
    });
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('uploads an edited file as a new draft once confirmed, and never replaces or removes the original', async () => {
    const calls: Call[] = [];
    const client = await connect(calls);
    await run(client, 'download_evidence', { folder, controlId: CONTROL.id });
    await writeFile(saved(), 'edited');

    const { data } = await run(client, 'upload_evidence_changes', { folder, confirmed: true });
    expect(data).toMatchObject({ uploaded: ['DPDP-R6-01 Encryption/TLS scan/scan.pdf'] });
    const writes = calls.filter((call) => !['GET', 'undefined'].includes(call.method));
    expect(writes.map((call) => call.method)).toEqual(['POST']);
    const upload = writes[0]!;
    expect(upload.url).toContain('/evidence/files');
    expect(upload.form?.get('status')).toBe('draft');
    expect(upload.form?.get('title')).toBe('scan.pdf (edited)');
    expect(upload.form?.get('proofRequirementId')).toBe('r1');

    const after = await run(client, 'upload_evidence_changes', { folder, confirmed: true });
    expect(after.data).toMatchObject({ uploaded: [], unchanged: 1 });
    expect(Object.values(await readManifest(folder))[0]).toMatchObject({
      evidenceId: 'e9',
      status: 'draft',
    });
  });

  it('uploads only the files the person chose', async () => {
    const calls: Call[] = [];
    const client = await connect(calls);
    await run(client, 'download_evidence', { folder, controlId: CONTROL.id });
    await writeFile(saved(), 'edited');
    const { data } = await run(client, 'upload_evidence_changes', {
      folder,
      only: ['DPDP-R6-01 Encryption/TLS scan/other.pdf'],
      confirmed: true,
    });
    expect(data).toMatchObject({ uploaded: [], unchanged: 0 });
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('keeps its index file in the folder', async () => {
    await run(await connect([]), 'download_evidence', { folder, controlId: CONTROL.id });
    expect(await readFile(join(folder, MANIFEST_NAME), 'utf8')).toContain('evidenceId');
  });
});
