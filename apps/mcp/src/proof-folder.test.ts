import { describe, expect, it } from 'vitest';
import {
  freePath,
  layoutPath,
  requireFolder,
  resolveInside,
  safeFileName,
  safeName,
} from './proof-folder.js';

describe('safeName', () => {
  it('takes out what a computer would not accept in a name', () => {
    expect(safeName('Logs: 2026/11 <draft>?')).toBe('Logs_ 2026_11 _draft__');
    expect(safeName('  ..hidden. ')).toBe('hidden');
    expect(safeName('///')).toBe('___');
    expect(safeName('...')).toBe('untitled');
  });

  it('keeps a name to a sensible length', () => {
    expect(safeName('a'.repeat(200))).toHaveLength(80);
  });

  it('keeps the extension of a file name', () => {
    expect(safeFileName('RQ05: Logs v1.0.docx')).toBe('RQ05_ Logs v1.0.docx');
    expect(safeFileName('README')).toBe('README');
  });
});

describe('layoutPath', () => {
  const control = { id: 'DPDP-R6-01', title: 'Encryption' };

  it('puts a file under its control and the requirement it answers', () => {
    expect(layoutPath(control, 'TLS scan', 'scan.pdf')).toBe(
      'DPDP-R6-01 Encryption/TLS scan/scan.pdf',
    );
  });

  it('puts loose proof under General proof', () => {
    expect(layoutPath(control, null, 'x.pdf')).toBe('DPDP-R6-01 Encryption/General proof/x.pdf');
  });
});

describe('resolveInside', () => {
  const folder = process.platform === 'win32' ? 'C:\\Proof' : '/proof';

  it('gives the full path of a file inside the folder', () => {
    expect(resolveInside(folder, 'a/b.pdf')).not.toBeNull();
  });

  it('refuses a path that steps outside the folder', () => {
    expect(resolveInside(folder, '../secret.txt')).toBeNull();
    expect(resolveInside(folder, 'a/../../secret.txt')).toBeNull();
  });
});

describe('freePath', () => {
  it('numbers a name that is taken, before the extension', async () => {
    const taken = new Set(['a/b.pdf', 'a/b (2).pdf']);
    expect(await freePath('a/b.pdf', async (path) => taken.has(path))).toBe('a/b (3).pdf');
    expect(await freePath('a/c.pdf', async (path) => taken.has(path))).toBe('a/c.pdf');
  });
});

describe('requireFolder', () => {
  it('needs the full path', () => {
    expect(() => requireFolder('proof')).toThrow('full path');
  });
});
