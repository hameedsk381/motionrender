import { describe, expect, it } from 'vitest';
import { createFrameShare } from '../../packages/renderer/src/share';

const png = (size = 10) => Buffer.alloc(size);

describe('frames shared between the videos of a batch', () => {
  it('gives back a frame another video drew, and counts per video', () => {
    const share = createFrameShare(1000); share.nextVideo(); share.set('a', png()); expect(share.reused).toBe(0);
    share.nextVideo(); expect(share.get('a')).toBeDefined(); expect(share.get('b')).toBeUndefined(); expect(share.reused).toBe(1);
    share.nextVideo(); expect(share.reused).toBe(0);
  });

  it('lets go of frames only one video used, and keeps those that two did', () => {
    const share = createFrameShare(1000); share.nextVideo(); share.set('both', png()); share.set('one', png());
    share.nextVideo(); share.get('both');
    share.nextVideo(); expect(share.bytes).toBe(20);   // rows may take turns (two languages), so one video is not enough to tell
    share.nextVideo(); expect(share.get('one')).toBeUndefined(); expect(share.get('both')).toBeDefined(); expect(share.bytes).toBe(10);
  });

  it('never holds more than its limit, and keeps what it has when it is full', () => {
    const share = createFrameShare(50); share.nextVideo(); for (let i = 0; i < 9; i++) share.set(`a${i}`, png());
    expect(share.bytes).toBe(50); expect(share.get('a0')).toBeDefined(); expect(share.get('a8')).toBeUndefined();
    share.nextVideo(); share.nextVideo(); share.nextVideo(); share.set('b', png()); expect(share.get('b')).toBeDefined(); expect(share.bytes).toBe(10);
  });

  it('counts a frame set twice once', () => { const share = createFrameShare(100); share.nextVideo(); share.set('a', png()); share.set('a', png()); expect(share.bytes).toBe(10); });
});
