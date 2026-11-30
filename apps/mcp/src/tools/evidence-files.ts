import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  EVIDENCE_FILE_MAX_BYTES,
  type EvidenceDownloadResponse,
  type EvidenceListResponse,
  type EvidenceResponse,
  type ProofOverviewResponse,
  type ProofRequirementDetailResponse,
} from '@neeti-bharat/shared';
import { z } from 'zod';
import type { Api } from '../client.js';
import {
  MANIFEST_NAME,
  exists,
  freePath,
  layoutPath,
  readManifest,
  requireFolder,
  resolveInside,
  sha256Of,
  writeManifest,
  type Manifest,
} from '../proof-folder.js';
import { defineTool } from '../tool.js';
import { readUpload } from './evidence.js';
import { id } from './fields.js';

const controlId = id('The control id from get_rule');
const folder = z
  .string()
  .min(1)
  .describe(
    'The full path of the folder to work in, as the person gave it. Never choose one yourself.',
  );

/** The proof of one control, by the requirement it answers. Loose proof has no requirement. */
interface Group {
  requirementId: string | null;
  requirementTitle: string | null;
  evidence: EvidenceResponse[];
}

interface Found {
  control: { id: string; title: string };
  groups: Group[];
}

const groupOf = ({ requirement }: ProofRequirementDetailResponse): Group => ({
  requirementId: requirement.id,
  requirementTitle: requirement.title,
  evidence: requirement.evidence,
});

/** One requirement, or every requirement of the control with its loose proof. */
async function findProof(api: Api, control: string, requirementId?: string): Promise<Found> {
  if (requirementId) {
    const detail = await api.get<ProofRequirementDetailResponse>(`/proof/${requirementId}`);
    if (detail.control.id !== control) {
      throw new Error('That proof requirement belongs to a different control.');
    }
    return { control: detail.control, groups: [groupOf(detail)] };
  }
  const overview = await api.get<ProofOverviewResponse>('/proof', {
    controlId: control,
    limit: 100,
  });
  const groups: Group[] = [];
  for (const item of overview.items) {
    groups.push(groupOf(await api.get<ProofRequirementDetailResponse>(`/proof/${item.id}`)));
  }
  const loose = await api.get<EvidenceListResponse>(`/controls/${control}/evidence`);
  groups.push({ requirementId: null, requirementTitle: null, evidence: loose.other });
  return { control: overview.control ?? { id: control, title: '' }, groups };
}

interface Result {
  path: string;
  proof: string;
  status: string;
  result: 'downloaded' | 'skipped';
  reason?: string;
}

/** Where a file goes: where it went before if this folder already holds it, otherwise a free place in the layout. */
async function placeFor(
  folderPath: string,
  manifest: Manifest,
  where: { found: Found; group: Group; item: EvidenceResponse },
  taken: Set<string>,
): Promise<string> {
  const { found, group, item } = where;
  const known = Object.entries(manifest).find(([, entry]) => entry.evidenceId === item.id);
  if (known) return known[0];
  const wanted = layoutPath(found.control, group.requirementTitle, item.fileName ?? item.title);
  const place = await freePath(wanted, async (candidate) => {
    const full = resolveInside(folderPath, candidate);
    return taken.has(candidate) || candidate in manifest || (full !== null && (await exists(full)));
  });
  taken.add(place);
  return place;
}

/** True when the file on this computer is no longer what was downloaded, so saving over it would lose an edit. */
async function editedHere(path: string, entry: Manifest[string] | undefined): Promise<boolean> {
  if (!entry || !(await exists(path))) return false;
  return sha256Of(await readFile(path)) !== entry.sha256;
}

async function saveOne(
  api: Api,
  folderPath: string,
  manifest: Manifest,
  where: { found: Found; group: Group; item: EvidenceResponse; place: string },
): Promise<Result> {
  const { found, group, item, place } = where;
  const base = { path: place, proof: item.title, status: item.status };
  const target = resolveInside(folderPath, place);
  if (!target) return { ...base, result: 'skipped', reason: 'The path is outside the folder.' };
  if (await editedHere(target, manifest[place])) {
    return {
      ...base,
      result: 'skipped',
      reason: 'Edited on this computer, so it was left as it is.',
    };
  }
  const link = await api.get<EvidenceDownloadResponse>(
    `/controls/${found.control.id}/evidence/${item.id}/download`,
  );
  const bytes = await api.fetchFile(link.url);
  if (bytes.length > EVIDENCE_FILE_MAX_BYTES) {
    return { ...base, result: 'skipped', reason: 'The file is over the 25 MB limit.' };
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  manifest[place] = {
    controlId: found.control.id,
    evidenceId: item.id,
    proofRequirementId: group.requirementId,
    title: item.title,
    status: item.status,
    sha256: sha256Of(bytes),
  };
  return { ...base, result: 'downloaded' };
}

async function download(
  args: { folder: string; controlId: string; proofRequirementId?: string },
  api: Api,
) {
  const folderPath = requireFolder(args.folder);
  const found = await findProof(api, args.controlId, args.proofRequirementId);
  const manifest = await readManifest(folderPath);
  const taken = new Set<string>();
  const results: Result[] = [];
  let notFiles = 0;
  for (const group of found.groups) {
    for (const item of group.evidence) {
      if (item.kind !== 'file') {
        notFiles += 1;
        continue;
      }
      const place = await placeFor(folderPath, manifest, { found, group, item }, taken);
      results.push(await saveOne(api, folderPath, manifest, { found, group, item, place }));
    }
  }
  await writeManifest(folderPath, manifest);
  return { folder: folderPath, files: results, linksAndNotesNotSaved: notFiles };
}

/** A file that differs from what was downloaded, and what it would go up as. */
interface Change {
  path: string;
  title: string;
  controlId: string;
  proofRequirementId: string | null;
}

interface Problem {
  path: string;
  reason: string;
}

const editedTitle = (title: string): string =>
  /\(edited\)$/.test(title) ? title : `${title} (edited)`;

/** The files to look at: those of the control asked for, and only the ones the person picked, when they picked. */
const chosenPlaces = (
  manifest: Manifest,
  args: { controlId?: string; only?: string[] },
): string[] =>
  Object.keys(manifest).filter(
    (place) =>
      (!args.controlId || manifest[place]!.controlId === args.controlId) &&
      (!args.only || args.only.includes(place)),
  );

/** Compares each file with what was downloaded. Nothing is sent. */
async function scan(folderPath: string, manifest: Manifest, places: string[]) {
  const changes: Change[] = [];
  const problems: Problem[] = [];
  let unchanged = 0;
  for (const place of places) {
    const entry = manifest[place]!;
    const target = resolveInside(folderPath, place);
    if (!target) problems.push({ path: place, reason: 'The path is outside the folder.' });
    else if (!(await exists(target))) problems.push({ path: place, reason: 'The file is gone.' });
    else if (sha256Of(await readFile(target)) === entry.sha256) unchanged += 1;
    else {
      const { controlId, proofRequirementId, title } = entry;
      changes.push({ path: place, title: editedTitle(title), controlId, proofRequirementId });
    }
  }
  return { changes, problems, unchanged };
}

/** Sends one edited file as new proof, a draft, and remembers it as the file's new starting point. */
async function uploadOne(api: Api, folderPath: string, manifest: Manifest, change: Change) {
  const target = resolveInside(folderPath, change.path)!;
  const bytes = await readFile(target);
  const { blob, name } = await readUpload(target);
  const form = new FormData();
  form.set('file', blob, name);
  form.set('title', change.title);
  form.set('status', 'draft');
  if (change.proofRequirementId) form.set('proofRequirementId', change.proofRequirementId);
  const added = await api.upload<EvidenceResponse>(
    `/controls/${change.controlId}/evidence/files`,
    form,
  );
  manifest[change.path] = {
    ...manifest[change.path]!,
    evidenceId: added.id,
    title: added.title,
    status: 'draft',
    sha256: sha256Of(bytes),
  };
}

const NOTHING_UPLOADED =
  'Nothing was uploaded. Show the person this list and ask if it is okay. Only if they say yes, call this again with confirmed true.';

const AFTER_UPLOAD =
  'Each file went up as a new draft. The originals were not touched. Tell the person to compare the two in the app, mark the edit final and remove the old one.';

async function uploadChanges(
  args: { folder: string; controlId?: string; only?: string[]; confirmed: boolean },
  api: Api,
) {
  const folderPath = requireFolder(args.folder);
  const manifest = await readManifest(folderPath);
  const { changes, problems, unchanged } = await scan(
    folderPath,
    manifest,
    chosenPlaces(manifest, args),
  );
  if (!args.confirmed) {
    return { folder: folderPath, willUpload: changes, unchanged, problems, next: NOTHING_UPLOADED };
  }
  const uploaded: string[] = [];
  for (const change of changes) {
    try {
      await uploadOne(api, folderPath, manifest, change);
      uploaded.push(change.path);
    } catch (error) {
      problems.push({ path: change.path, reason: (error as Error).message });
    }
  }
  await writeManifest(folderPath, manifest);
  return { folder: folderPath, uploaded, unchanged, problems, next: AFTER_UPLOAD };
}

const WRITES_FILES =
  'It does not change anything in the company’s records; it only writes files into the folder.';

export const evidenceFileTools = [
  defineTool({
    name: 'download_evidence',
    title: 'Download proof files to a folder',
    description: `Saves the proof files of a control, or of one proof requirement, into a folder the person names, so you can read and check them. Files are laid out as <control>/<requirement>/<file>, with a ${MANIFEST_NAME} file that remembers where each came from. ${WRITES_FILES} A file edited on this computer is never overwritten. Links and notes are not files: read them with get_proof_requirement. The contents of proof can be sensitive, so only do this when the person asks.`,
    kind: 'change',
    input: {
      folder,
      controlId,
      proofRequirementId: id('Only this proof requirement, from list_proof').optional(),
    },
    run: download,
  }),
  defineTool({
    name: 'upload_evidence_changes',
    title: 'Upload edited proof files back',
    description: `Finds files in a folder made by download_evidence that were changed on this computer, and uploads each as NEW proof, titled "(edited)" and marked as a draft. It never replaces or removes the original. Always call it first without confirmed: it only lists what would be uploaded. Show the person that list, ask if it is okay, and call it again with confirmed true only after they say yes (use only to upload just the files they chose). A draft does not count as proof until a person marks it final in the app. Never mark proof final yourself. Files that did not change are left alone. ${WRITES_FILES}`,
    kind: 'change',
    input: {
      folder,
      controlId: controlId.optional(),
      only: z
        .array(z.string())
        .optional()
        .describe(
          'Only these files, as the paths shown in the list. Leave out for every changed file.',
        ),
      confirmed: z
        .boolean()
        .default(false)
        .describe('True only after the person has seen the list and said it is okay to upload.'),
    },
    run: uploadChanges,
  }),
];
