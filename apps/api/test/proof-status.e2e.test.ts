import type {
  CreatedApiKeyResponse,
  EvidenceResponse,
  OrganizationSummary,
  ProofItemResponse,
  ProofOverviewResponse,
} from '@neeti-bharat/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type Client, type TestApp } from './support/test-app';

const world = {} as { app: TestApp; agent: Client; item: ProofItemResponse };

beforeAll(async () => {
  world.app = await startTestApp();
  const alice = await world.app.signIn('alice@alpha.test');
  const org = (
    await alice.post<OrganizationSummary>('/v1/organizations', { name: 'Drafts Pvt Ltd' })
  ).body.id;
  const made = await alice.post<CreatedApiKeyResponse>(
    '/v1/api-keys',
    { name: 'Collector', role: 'admin' },
    org,
  );
  world.agent = world.app.withKey(made.body.key);
  const first = await world.agent.get<ProofOverviewResponse>('/v1/proof?limit=1');
  world.item = first.body.items[0]!;
});

afterAll(async () => {
  await world.app?.stop();
});

const overview = async (tab = 'all') =>
  (await world.agent.get<ProofOverviewResponse>(`/v1/proof?q=${world.item.title}&tab=${tab}`)).body;
const statusNow = async () => (await overview()).items.find((i) => i.id === world.item.id)!.status;
const evidenceUrl = () => `/v1/controls/${world.item.controlId}/evidence`;

describe('a draft of the proof', () => {
  it('is kept but does not count as provided until it is marked final', async () => {
    expect(await statusNow()).toBe('missing');

    const added = await world.agent.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'First pass',
      note: 'Half filled in',
      proofRequirementId: world.item.id,
      status: 'draft',
    });
    expect(added.status).toBe(201);
    expect(added.body.status).toBe('draft');
    expect(await statusNow()).toBe('draft');
    expect((await overview('draft')).items.map((i) => i.id)).toEqual([world.item.id]);
    expect((await overview()).counts.draft).toBe(1);

    const marked = await world.agent.put<EvidenceResponse>(
      `${evidenceUrl()}/${added.body.id}/status`,
      { status: 'final' },
    );
    expect(marked.status).toBe(200);
    expect(marked.body.status).toBe('final');
    expect(await statusNow()).toBe('provided');
    expect((await overview('draft')).items).toHaveLength(0);
  });

  it('stays a draft while any draft is open, and proof added without a status is final', async () => {
    const [note] = (
      await world.agent.get<{ requirement: { evidence: EvidenceResponse[] } }>(
        `/v1/proof/${world.item.id}`,
      )
    ).body.requirement.evidence;
    await world.agent.put(`${evidenceUrl()}/${note!.id}/status`, { status: 'draft' });
    expect(await statusNow()).toBe('draft');

    const plain = await world.agent.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'Signed copy',
      note: 'Done',
      proofRequirementId: world.item.id,
    });
    expect(plain.body.status).toBe('final');
    // The first note is still a draft, so one draft holds the requirement even beside final proof.
    expect(await statusNow()).toBe('draft');

    await world.agent.put(`${evidenceUrl()}/${note!.id}/status`, { status: 'final' });
    expect(await statusNow()).toBe('provided');
  });

  it('refuses a status that does not exist', async () => {
    const [note] = (
      await world.agent.get<{ requirement: { evidence: EvidenceResponse[] } }>(
        `/v1/proof/${world.item.id}`,
      )
    ).body.requirement.evidence;
    const bad = await world.agent.put(`${evidenceUrl()}/${note!.id}/status`, { status: 'maybe' });
    expect(bad.status).toBe(400);
  });
});
