import { HttpStatus } from '@nestjs/common';
import { SLIDE_EXTENSIONS, SLIDE_MAX_BYTES, type SlideExtension } from '@neeti-bharat/shared';
import { AppException } from '../../core/common/app.exception';
import {
  extensionOf,
  sanitiseFileName,
  type UploadedFile,
} from '../../frameworks/utils/evidence-file';

export interface CheckedSlide {
  fileName: string;
  /** Set from the extension after the contents were checked, never taken from the client. */
  contentType: string;
}

const CONTENT_TYPES: Record<SlideExtension, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const startsWith = (file: Buffer, signature: string, offset = 0): boolean =>
  file.subarray(offset, offset + signature.length).toString('latin1') === signature;

const CONTENT_CHECKS: Record<SlideExtension, (file: Buffer) => boolean> = {
  png: (file) => startsWith(file, '\x89PNG\r\n\x1a\n'),
  jpg: (file) => startsWith(file, '\xff\xd8\xff'),
  jpeg: (file) => startsWith(file, '\xff\xd8\xff'),
  webp: (file) => startsWith(file, 'RIFF') && startsWith(file, 'WEBP', 8),
};

const isSlideType = (extension: string): extension is SlideExtension =>
  (SLIDE_EXTENSIONS as readonly string[]).includes(extension);

/** Refuses an empty, oversized or wrongly typed image. The contents are checked, not the client's word for them. */
export function checkSlideFile(file: UploadedFile): CheckedSlide {
  if (file.buffer.length === 0) throw new AppException('FILE_REQUIRED', HttpStatus.BAD_REQUEST);
  if (file.buffer.length > SLIDE_MAX_BYTES) {
    throw new AppException('FILE_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
  }
  const fileName = sanitiseFileName(file.originalname);
  const extension = extensionOf(fileName);
  if (!isSlideType(extension) || !CONTENT_CHECKS[extension](file.buffer)) {
    throw new AppException('FILE_TYPE_NOT_ALLOWED', HttpStatus.UNSUPPORTED_MEDIA_TYPE);
  }
  return { fileName, contentType: CONTENT_TYPES[extension] };
}

/** Where a slide lives in the bucket, under its organisation and training. The id keeps equal names apart. */
export function slideFileKey(
  organizationId: string,
  trainingId: string,
  id: string,
  fileName: string,
): string {
  const safeName = fileName.replace(/[^A-Za-z0-9._-]+/g, '-');
  return `organizations/${organizationId}/training/${trainingId}/${id}/${safeName}`;
}

/** Slide1, Slide2 … Slide10 in the order a person means, not the order letters sort. */
export const byNaturalName = (a: { fileName: string }, b: { fileName: string }): number =>
  a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
