import type {
  ApiKeyRole,
  CreatedApiKeyResponse,
  EvidenceResponse,
  OrganizationSummary,
  ProofItemResponse,
  ProofOverviewResponse,
} from '@neeti-bharat/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type Client, type TestApp } from './support/test-app';

const world = {} as {
  app: TestApp;
  admin: Client;
  member: Client;
  auditor: Client;
  item: ProofItemResponse;
};

async function keyFor(owner: Client, org: string, role: ApiKeyRole, app: TestApp): Promise<Client> {
  const made = await owner.post<CreatedApiKeyResponse>(
    '/v1/api-keys',
    { name: `${role} key`, role },
    org,
  );
  return app.withKey(made.body.key);
}

beforeAll(async () => {
  world.app = await startTestApp();
  const alice = await world.app.signIn('alice@alpha.test');
  const org = (
    await alice.post<OrganizationSummary>('/v1/organizations', { name: 'Approvals Pvt Ltd' })
  ).body.id;
  world.admin = await keyFor(alice, org, 'admin', world.app);
  world.member = await keyFor(alice, org, 'member', world.app);
  world.auditor = await keyFor(alice, org, 'auditor', world.app);
  const first = await world.admin.get<ProofOverviewResponse>('/v1/proof?limit=1');
  world.item = first.body.items[0]!;
});

afterAll(async () => {
  await world.app?.stop();
});

const evidenceUrl = () => `/v1/controls/${world.item.controlId}/evidence`;
const statusNow = async () =>
  (await world.admin.get<ProofOverviewResponse>(`/v1/proof?q=${world.item.title}`)).body.items.find(
    (i) => i.id === world.item.id,
  )!.status;

describe('approving proof', () => {
  it('lets an auditor approve final proof, names them, and counts it as provided', async () => {
    const added = await world.member.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'Log review',
      note: 'Done',
      proofRequirementId: world.item.id,
    });
    expect(added.body.status).toBe('final');

    const approved = await world.auditor.put<EvidenceResponse>(
      `${evidenceUrl()}/${added.body.id}/approval`,
      { approved: true },
    );
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('approved');
    expect(approved.body.approvedByName).toBeTruthy();
    expect(approved.body.approvedAt).toBeTruthy();
    expect(await statusNow()).toBe('provided');

    const tab = await world.admin.get<ProofOverviewResponse>('/v1/proof?tab=approved');
    expect(tab.body.items.map((i) => i.id)).toEqual([world.item.id]);
    expect(tab.body.counts).toMatchObject({ approved: 1, provided: 1 });
  });

  it('keeps a member from approving, and an auditor from any other change', async () => {
    const added = await world.admin.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'Second note',
      note: 'Done',
      proofRequirementId: world.item.id,
    });
    const path = `${evidenceUrl()}/${added.body.id}`;
    expect((await world.member.put(`${path}/approval`, { approved: true })).status).toBe(403);
    expect((await world.auditor.put(`${path}/status`, { status: 'draft' })).status).toBe(403);
    expect((await world.auditor.post(evidenceUrl(), { kind: 'note' })).status).toBe(403);
  });

  it('refuses to approve a draft, and to change approved proof until the approval is taken back', async () => {
    const draft = await world.admin.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'Half done',
      note: 'Draft',
      proofRequirementId: world.item.id,
      status: 'draft',
    });
    const path = `${evidenceUrl()}/${draft.body.id}`;
    const early = await world.auditor.put<{ code: string }>(`${path}/approval`, { approved: true });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('EVIDENCE_NOT_FINAL');

    await world.member.put(`${path}/status`, { status: 'final' });
    await world.auditor.put(`${path}/approval`, { approved: true });
    const locked = await world.member.put<{ code: string }>(`${path}/status`, { status: 'draft' });
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('EVIDENCE_APPROVED');

    const back = await world.admin.put<EvidenceResponse>(`${path}/approval`, { approved: false });
    expect(back.body).toMatchObject({ status: 'final', approvedByName: null, approvedAt: null });
    const again = await world.member.put<EvidenceResponse>(`${path}/status`, { status: 'draft' });
    expect(again.body.status).toBe('draft');
  });
});

describe('reviewing several pieces of proof at once', () => {
  const noteOf = async (title: string) =>
    (
      await world.admin.post<EvidenceResponse>(evidenceUrl(), {
        kind: 'note',
        title,
        note: 'Done',
        proofRequirementId: world.item.id,
      })
    ).body;
  const reviewUrl = () => `${evidenceUrl()}/review`;

  it('lets an auditor approve a batch with a comment, and keeps a member out', async () => {
    const [a, b] = [await noteOf('Batch A'), await noteOf('Batch B')];
    const body = { decision: 'approve', evidenceIds: [a.id, b.id], comment: 'All good' };
    expect((await world.member.post(reviewUrl(), body)).status).toBe(403);
    const done = await world.auditor.post<EvidenceResponse[]>(reviewUrl(), body);
    expect(done.status).toBe(201);
    expect(done.body.map((item) => item.status)).toEqual(['approved', 'approved']);
    expect(done.body[0]).toMatchObject({ reviewNote: 'All good' });
    expect(done.body[0]!.approvedByName).toBeTruthy();
  });

  it('sends proof back as drafts with a comment, which the author clears by marking it final', async () => {
    const note = await noteOf('Needs work');
    const asked = await world.auditor.post<EvidenceResponse[]>(reviewUrl(), {
      decision: 'request_changes',
      evidenceIds: [note.id],
      comment: 'Cover the whole year',
    });
    expect(asked.body[0]).toMatchObject({
      status: 'draft',
      reviewNote: 'Cover the whole year',
      approvedByName: null,
    });
    expect(asked.body[0]!.reviewedByName).toBeTruthy();

    const settled = await world.member.put<EvidenceResponse>(`${evidenceUrl()}/${note.id}/status`, {
      status: 'final',
    });
    expect(settled.body).toMatchObject({ status: 'final', reviewNote: null, reviewedByName: null });
  });

  it('needs a comment to ask for changes, and changes nothing when one item cannot be reviewed', async () => {
    const good = await noteOf('Fine');
    const draft = await world.admin.post<EvidenceResponse>(evidenceUrl(), {
      kind: 'note',
      title: 'Not ready',
      note: 'Draft',
      proofRequirementId: world.item.id,
      status: 'draft',
    });
    const noComment = await world.auditor.post(reviewUrl(), {
      decision: 'request_changes',
      evidenceIds: [good.id],
    });
    expect(noComment.status).toBe(400);

    const mixed = await world.auditor.post<{ code: string }>(reviewUrl(), {
      decision: 'approve',
      evidenceIds: [good.id, draft.body.id],
    });
    expect(mixed.status).toBe(409);
    const after = await world.admin.get<{ requirement: { evidence: EvidenceResponse[] } }>(
      `/v1/proof/${world.item.id}`,
    );
    expect(after.body.requirement.evidence.find((item) => item.id === good.id)!.status).toBe(
      'final',
    );
  });
});
