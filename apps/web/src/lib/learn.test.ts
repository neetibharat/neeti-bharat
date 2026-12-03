import { describe, expect, it } from 'vitest';
import { allAnswered, looksLikeEmail, slidePercent } from './learn';

describe('slidePercent', () => {
  it('is the share seen, rounded, and never over 100', () => {
    expect(slidePercent(0, 13)).toBe(0);
    expect(slidePercent(1, 13)).toBe(8);
    expect(slidePercent(13, 13)).toBe(100);
    expect(slidePercent(20, 13)).toBe(100);
  });

  it('is nothing for a course with no slides', () => {
    expect(slidePercent(0, 0)).toBe(0);
  });
});

describe('looksLikeEmail', () => {
  it('takes an address and refuses a typo', () => {
    expect(looksLikeEmail(' asha@company.in ')).toBe(true);
    expect(looksLikeEmail('asha@company')).toBe(false);
    expect(looksLikeEmail('asha company.in')).toBe(false);
    expect(looksLikeEmail('')).toBe(false);
  });
});

describe('allAnswered', () => {
  it('needs every question answered, counting option 0 as an answer', () => {
    expect(allAnswered(['a', 'b'], { a: 0, b: 2 })).toBe(true);
    expect(allAnswered(['a', 'b'], { a: 0 })).toBe(false);
    expect(allAnswered([], {})).toBe(false);
  });
});
