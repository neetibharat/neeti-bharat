import { describe, expect, it } from 'vitest';
import {
  checkProofFile,
  fileExtension,
  listAllowedTypes,
  looksLikeDraft,
  pickerTypes,
} from './proof-file';

const rules = { maxBytes: 1000, allowedTypes: ['pdf', 'png', 'txt'] };

describe('checkProofFile', () => {
  it('accepts an allowed type within the limit, whatever the case', () => {
    expect(checkProofFile({ name: 'scan.pdf', size: 500 }, rules)).toBeNull();
    expect(checkProofFile({ name: 'SCAN.PDF', size: 1000 }, rules)).toBeNull();
  });

  it('turns back a file over the limit', () => {
    expect(checkProofFile({ name: 'scan.pdf', size: 1001 }, rules)).toBe('tooLarge');
  });

  it('turns back a type that is not allowed, or a name with no extension', () => {
    expect(checkProofFile({ name: 'setup.exe', size: 10 }, rules)).toBe('type');
    expect(checkProofFile({ name: 'README', size: 10 }, rules)).toBe('type');
    expect(checkProofFile({ name: '.pdf', size: 10 }, rules)).toBe('type');
  });

  it('turns back an empty file', () => {
    expect(checkProofFile({ name: 'scan.pdf', size: 0 }, rules)).toBe('empty');
  });
});

describe('type lists', () => {
  it('reads as capitals for people and with dots for the file picker', () => {
    expect(listAllowedTypes(['pdf', 'png'])).toBe('PDF, PNG');
    expect(pickerTypes(['pdf', 'png'])).toEqual(['.pdf', '.png']);
  });
});

describe('fileExtension', () => {
  it('is what follows the last dot, or nothing', () => {
    expect(fileExtension('Consent.v1.0.docx')).toBe('docx');
    expect(fileExtension('README')).toBe('');
    expect(fileExtension('.hidden')).toBe('');
  });
});

describe('looksLikeDraft', () => {
  it('spots a file named as a draft, in any case and beside any separator', () => {
    expect(looksLikeDraft('RQ02_Consent_records_Techdome_v1.0_draft.docx')).toBe(true);
    expect(looksLikeDraft('Draft policy.pdf')).toBe(true);
    expect(looksLikeDraft('plan-DRAFT-2.docx')).toBe(true);
  });

  it('leaves alone a name that only contains the letters', () => {
    expect(looksLikeDraft('drafting_notes.pdf')).toBe(false);
    expect(looksLikeDraft('Consent_records_final.docx')).toBe(false);
  });
});
