import type {
  CreatedApiKeyResponse,
  OrganizationSummary,
  ProofOverviewResponse,
  SearchResponse,
} from '@neeti-bharat/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type Client, type TestApp } from './support/test-app';

const world = {} as { app: TestApp; agent: Client };

/** The proof for the independent audit sits on this control. */
const AUDIT_CONTROL = 'DPDP-R13-03';

beforeAll(async () => {
  world.app = await startTestApp();
  const alice = await world.app.signIn('alice@alpha.test');
  const org = (
    await alice.post<OrganizationSummary>('/v1/organizations', { name: 'Search Pvt Ltd' })
  ).body.id;
  const made = await alice.post<CreatedApiKeyResponse>(
    '/v1/api-keys',
    { name: 'Searcher', role: 'admin' },
    org,
  );
  world.agent = world.app.withKey(made.body.key);
});

afterAll(async () => {
  await world.app?.stop();
});

const proofHits = async (q: string) =>
  (await world.agent.get<SearchResponse>(`/v1/search?q=${encodeURIComponent(q)}`)).body.hits.filter(
    (hit) => hit.kind === 'proof',
  );

describe('search and archived controls', () => {
  it('stops finding the proof of an archived control, and finds it again once restored', async () => {
    expect(await proofHits('CD06')).toHaveLength(1);

    expect((await world.agent.post(`/v1/controls/${AUDIT_CONTROL}/archive`)).status).toBe(204);
    expect(await proofHits('CD06')).toHaveLength(0);

    expect((await world.agent.post(`/v1/controls/${AUDIT_CONTROL}/restore`)).status).toBe(204);
    expect(await proofHits('CD06')).toHaveLength(1);
  });
});

describe('the Proof page and a rule that does not apply', () => {
  const listed = async (q: string) =>
    (await world.agent.get<ProofOverviewResponse>(`/v1/proof?q=${q}`)).body.items.length;

  it('leaves out the proof of a rule the set-up answers switch off, and shows it once they switch it on', async () => {
    expect(await listed('CD09')).toBe(0);

    const on = await world.agent.put('/v1/profile/entries/isSignificantFiduciary', {
      value: 'yes',
    });
    expect(on.status).toBe(200);
    expect(await listed('CD09')).toBe(1);
  });
});
