import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, resolve, sep } from 'node:path';
import type { EvidenceStatus } from '@neeti-bharat/shared';

/** Where the folder remembers what each file came from, so an edited file can go back as the same proof. */
export const MANIFEST_NAME = '.neeti-bharat-proof.json';

/** What a downloaded file is: the proof it came from, and its contents as they were when it was saved. */
export interface ManifestEntry {
  controlId: string;
  evidenceId: string;
  proofRequirementId: string | null;
  title: string;
  status: EvidenceStatus;
  sha256: string;
}

/** The files of a folder by their path inside it, written with `/` whatever the computer. */
export type Manifest = Record<string, ManifestEntry>;

export const sha256Of = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');

const UNSAFE_CHARACTERS = '<>:"/\\|?*';
const isUnsafe = (character: string): boolean =>
  UNSAFE_CHARACTERS.includes(character) || character.charCodeAt(0) < 32;
const withoutUnsafe = (text: string): string =>
  Array.from(text, (character) => (isUnsafe(character) ? '_' : character)).join('');
const NAME_MAX = 80;

/** A name that is safe as a folder or file name on any computer: no separators, no trailing dots or spaces. */
export function safeName(name: string): string {
  const cleaned = withoutUnsafe(name)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, NAME_MAX)
    .replace(/[. ]+$/, '');
  return cleaned || 'untitled';
}

/** A file name with its extension kept, and the rest made safe. */
export function safeFileName(fileName: string): string {
  const extension = extname(fileName).replace(/[^A-Za-z0-9.]/g, '');
  return safeName(fileName.slice(0, fileName.length - extname(fileName).length)) + extension;
}

/** Where a proof file goes: the control, then the requirement it answers (or general proof), then the file. */
export function layoutPath(
  control: { id: string; title: string },
  requirementTitle: string | null,
  fileName: string,
): string {
  const controlFolder = safeName(`${control.id} ${control.title}`);
  const requirementFolder =
    requirementTitle === null ? 'General proof' : safeName(requirementTitle);
  return [controlFolder, requirementFolder, safeFileName(fileName)].join('/');
}

/** The full path of a file inside the folder, or null when the path would step outside it. */
export function resolveInside(folder: string, relativePath: string): string | null {
  const root = resolve(folder);
  const full = resolve(root, ...relativePath.split('/'));
  return full.startsWith(root + sep) ? full : null;
}

/** The same path with ` (2)`, ` (3)` and so on before the extension, until `isTaken` says it is free. */
export async function freePath(
  relativePath: string,
  isTaken: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const extension = extname(relativePath);
  const stem = relativePath.slice(0, relativePath.length - extension.length);
  let candidate = relativePath;
  for (let n = 2; await isTaken(candidate); n += 1) candidate = `${stem} (${n})${extension}`;
  return candidate;
}

export async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** A folder to work in must be given in full, so a file never lands somewhere nobody chose. */
export function requireFolder(folder: string): string {
  if (!isAbsolute(folder)) throw new Error('Give the full path of the folder, such as C:\\Proof.');
  return resolve(folder);
}

export async function readManifest(folder: string): Promise<Manifest> {
  try {
    return JSON.parse(await readFile(resolve(folder, MANIFEST_NAME), 'utf8')) as Manifest;
  } catch {
    return {};
  }
}

export async function writeManifest(folder: string, manifest: Manifest): Promise<void> {
  const path = resolve(folder, MANIFEST_NAME);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(manifest, null, 2));
}
