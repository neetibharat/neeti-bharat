import type { StorageStatusResponse } from '@neeti-bharat/shared';

export type FileProblem = 'empty' | 'tooLarge' | 'type';

/** The part of a file name after its last dot, such as `docx`, or nothing when there is none. */
export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot + 1) : '';
}

/**
 * A courtesy check before sending, so a wrong file is turned back at once. The API checks again,
 * and looks at the contents, which the browser cannot.
 */
export function checkProofFile(
  file: { name: string; size: number },
  rules: Pick<StorageStatusResponse, 'maxBytes' | 'allowedTypes'>,
): FileProblem | null {
  if (!rules.allowedTypes.includes(fileExtension(file.name).toLowerCase())) return 'type';
  if (file.size === 0) return 'empty';
  return file.size > rules.maxBytes ? 'tooLarge' : null;
}

/** Whether the file name says it is a draft, as in `Consent_records_v1.0_draft.docx`. */
export const looksLikeDraft = (fileName: string): boolean =>
  /(^|[^a-z0-9])draft([^a-z0-9]|$)/i.test(fileName);

/** The types as people read them: PDF, PNG, JPG. */
export function listAllowedTypes(allowedTypes: string[]): string {
  return allowedTypes.map((type) => type.toUpperCase()).join(', ');
}

/** The types as the file picker wants them: `.pdf`, `.png`. */
export const pickerTypes = (allowedTypes: string[]): string[] =>
  allowedTypes.map((type) => `.${type}`);
