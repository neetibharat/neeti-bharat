import { describe, expect, it } from 'vitest';
import { SLIDE_MAX_BYTES } from '@neeti-bharat/shared';
import { byNaturalName, checkSlideFile, slideFileKey } from './slide-file';

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(8)]);
const JPEG = Buffer.concat([Buffer.from('\xff\xd8\xff', 'latin1'), Buffer.alloc(8)]);
const upload = (originalname: string, buffer: Buffer) => ({
  originalname,
  buffer,
  size: buffer.length,
});

describe('checkSlideFile', () => {
  it('takes a png and a jpeg, and sets the type from the contents', () => {
    expect(checkSlideFile(upload('Slide1.PNG', PNG))).toEqual({
      fileName: 'Slide1.PNG',
      contentType: 'image/png',
    });
    expect(checkSlideFile(upload('a.jpg', JPEG)).contentType).toBe('image/jpeg');
  });

  it('refuses a file whose contents are not the image its name says', () => {
    expect(() => checkSlideFile(upload('Slide1.png', JPEG))).toThrowError();
    expect(() => checkSlideFile(upload('Slide1.png', Buffer.from('<svg/>')))).toThrowError();
  });

  it('refuses a type that is not an image', () => {
    expect(() => checkSlideFile(upload('deck.pptx', Buffer.from('PK\x03\x04')))).toThrowError();
  });

  it('refuses an empty file and one that is too large', () => {
    expect(() => checkSlideFile(upload('a.png', Buffer.alloc(0)))).toThrowError();
    const big = Buffer.concat([PNG, Buffer.alloc(SLIDE_MAX_BYTES)]);
    expect(() => checkSlideFile(upload('a.png', big))).toThrowError();
  });
});

describe('byNaturalName', () => {
  it('puts Slide2 before Slide10', () => {
    const names = ['Slide10.png', 'Slide2.png', 'Slide1.png'].map((fileName) => ({ fileName }));
    expect(names.sort(byNaturalName).map((slide) => slide.fileName)).toEqual([
      'Slide1.png',
      'Slide2.png',
      'Slide10.png',
    ]);
  });
});

describe('slideFileKey', () => {
  it('keeps the file under its organisation and training, with a safe name', () => {
    expect(slideFileKey('o1', 't1', 'u1', 'My slide (1).png')).toBe(
      'organizations/o1/training/t1/u1/My-slide-1-.png',
    );
  });
});
