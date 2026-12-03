import { describe, expect, it, vi } from 'vitest';
import type { ActivityService } from '../../activity/services/activity.service';
import { runInOrganization } from '../../core/org/org-context';
import type { FileStorage } from '../../core/storage/file-storage';
import { MemoryFileStorage } from '../../core/storage/memory-file-storage';
import type { CourseRepository } from '../repositories/course.repository';
import { CourseService } from './course.service';

const actor = { id: 'u1', label: 'Asha' };
const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(8)]);

const training = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  organizationId: 'o1',
  name: 'Awareness',
  intro: null,
  passMark: 80,
  shareOn: false,
  shareToken: null,
  archivedAt: null,
  ...over,
});

function build(found = training(), storage: FileStorage = new MemoryFileStorage()) {
  const courses = {
    findTraining: vi.fn().mockResolvedValue(found),
    slides: vi.fn().mockResolvedValue([
      { id: 's1', position: 1 },
      { id: 's2', position: 2 },
    ]),
    questions: vi.fn().mockResolvedValue([]),
    countSlides: vi.fn().mockResolvedValue(0),
    setShare: vi.fn().mockResolvedValue({}),
    saveSettings: vi.fn().mockResolvedValue({}),
    addSlides: vi.fn().mockResolvedValue(undefined),
    orderSlides: vi.fn().mockResolvedValue(undefined),
  } as unknown as CourseRepository;
  const activity = { record: vi.fn().mockResolvedValue(undefined) } as unknown as ActivityService;
  return { service: new CourseService(courses, storage, activity), courses, activity, storage };
}

describe('CourseService link', () => {
  it('makes the secret the first time the link is turned on', async () => {
    const { service, courses, activity } = build();
    await service.setShare('t1', { on: true }, actor);
    const [, change] = vi.mocked(courses.setShare).mock.calls[0]!;
    expect(change.shareOn).toBe(true);
    expect(change.shareToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TRAINING_LINK_CHANGED' }),
    );
  });

  it('keeps the same secret when it is turned off and on again', async () => {
    const { service, courses } = build(training({ shareToken: 'kept' }));
    await service.setShare('t1', { on: false }, actor);
    expect(vi.mocked(courses.setShare).mock.calls[0]![1]).toEqual({
      shareOn: false,
      shareToken: 'kept',
    });
  });

  it('replaces the secret without changing whether the link is on', async () => {
    const { service, courses } = build(training({ shareToken: 'old', shareOn: true }));
    await service.replaceLink('t1', actor);
    const change = vi.mocked(courses.setShare).mock.calls[0]![1];
    expect(change.shareToken).not.toBe('old');
    expect(change).not.toHaveProperty('shareOn');
  });

  it('refuses to change an archived training', async () => {
    const { service } = build(training({ archivedAt: new Date() }));
    await expect(service.setShare('t1', { on: true }, actor)).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('CourseService slides', () => {
  const upload = (name: string, buffer = PNG) => ({
    originalname: name,
    buffer,
    size: buffer.length,
  });

  it('stores nothing when one of the files is not an image', async () => {
    const { service, courses, storage } = build();
    await expect(
      service.addSlides(
        't1',
        [upload('Slide1.png'), upload('notes.txt', Buffer.from('hi'))],
        actor,
      ),
    ).rejects.toMatchObject({ status: 415 });
    expect((storage as MemoryFileStorage).objects.size).toBe(0);
    expect(courses.addSlides).not.toHaveBeenCalled();
  });

  it('adds the images in the order a person means, Slide2 before Slide10', async () => {
    const { service, courses } = build();
    await runInOrganization('o1', () =>
      service.addSlides(
        't1',
        [upload('Slide10.png'), upload('Slide2.png'), upload('Slide1.png')],
        actor,
      ),
    );
    const added = vi.mocked(courses.addSlides).mock.calls[0]![1];
    expect(added.map((slide) => slide.fileName)).toEqual([
      'Slide1.png',
      'Slide2.png',
      'Slide10.png',
    ]);
  });

  it('takes the images back out of storage when saving them fails', async () => {
    const { service, courses, storage } = build();
    vi.mocked(courses.addSlides).mockRejectedValue(new Error('db down'));
    await expect(
      runInOrganization('o1', () => service.addSlides('t1', [upload('Slide1.png')], actor)),
    ).rejects.toThrowError('db down');
    expect((storage as MemoryFileStorage).objects.size).toBe(0);
  });

  it('refuses a new order that leaves a slide out or names one twice', async () => {
    const { service, courses } = build();
    await expect(service.orderSlides('t1', { ids: ['s1'] }, actor)).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.orderSlides('t1', { ids: ['s1', 's1'] }, actor)).rejects.toMatchObject({
      status: 400,
    });
    await service.orderSlides('t1', { ids: ['s2', 's1'] }, actor);
    expect(courses.orderSlides).toHaveBeenCalledWith('t1', ['s2', 's1']);
  });
});
