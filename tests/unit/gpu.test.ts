import { describe, expect, it } from 'vitest';
import { browserArgs, chipName, gpuWanted, isGraphicsChip, launchWithGraphics } from '../../packages/renderer/src/gpu';
import { checkArgs } from '../../packages/cli/src/args';

const iris = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', swift = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
/** A browser whose WebGL says it is drawn by `name`. */
const browser = (name: string | undefined, closed: string[]) => ({ newContext: async () => ({ newPage: async () => ({ evaluate: async () => name }), close: async () => {} }), close: async () => { closed.push(name ?? 'none'); } }) as any;

// Shaders and 3D are drawn on the processor, the same everywhere, unless the graphics chip is asked for.
describe('the graphics chip setting', () => {
  it('is off unless asked for', () => {
    expect([undefined, '', '0', 'false'].map(value => gpuWanted(value ?? ''))).toEqual([false, false, false, false]);
    expect(['1', 'true', 'on', 'YES'].every(value => gpuWanted(value))).toBe(true);
    expect(browserArgs(false, 'win32', '')).toEqual(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
  });
  it('reaches the chip in each system\'s own way and keeps extra switches', () => {
    expect(browserArgs(true, 'win32', '--no-sandbox')).toEqual(expect.arrayContaining(['--use-angle=d3d11', '--no-sandbox']));
    expect(browserArgs(true, 'darwin', '')).toContain('--use-angle=metal');
    expect(browserArgs(true, 'linux', '')).toContain('--use-angle=vulkan');
    expect(browserArgs(true, 'win32', '').join(' ')).not.toContain('swiftshader');
  });
  it('tells a chip from a processor standing in for one', () => {
    expect(isGraphicsChip(iris)).toBe(true);
    for (const name of [swift, 'ANGLE (Mesa, llvmpipe (LLVM 17.0.6, 256 bits), OpenGL 4.5)', 'ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)', undefined]) expect(isGraphicsChip(name)).toBe(false);
    expect(chipName(iris)).toBe('Intel(R) Iris(R) Xe Graphics');
    expect(chipName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2');
  });
  it('names the chip it uses, and goes back to the processor with a warning when there is none', async () => {
    const closed: string[] = [], said: string[] = [], started: string[][] = [];
    const none = await launchWithGraphics(async args => { started.push(args); return browser(swift, closed); }, true, message => said.push(message));
    expect(none).toBeDefined();
    expect(closed).toEqual([swift]);
    expect(started.map(args => args.includes('--use-angle=swiftshader'))).toEqual([false, true]);
    expect(said).toEqual([expect.stringMatching(/^Warning: the graphics chip could not be used/)]);
    // Said once a run, not once a browser.
    await launchWithGraphics(async () => browser(iris, closed), true, message => said.push(message));
    expect(said).toHaveLength(1);
    expect(closed).toHaveLength(1);
  });
  it('is an option of the commands that draw', () => {
    for (const command of ['render', 'still', 'make', 'review', 'thumbnail']) expect(checkArgs([command, 'video.tsx', '--gpu'])).toContain('--gpu');
    expect(() => checkArgs(['validate', 'video.tsx', '--gpu'])).toThrow();
  });
});
