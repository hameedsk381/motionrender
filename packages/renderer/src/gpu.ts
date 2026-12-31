import type { Browser } from 'playwright';

// WebGL (shaders, 3D models, ThreeCanvas, a component's own WebGL canvas) is drawn by SwiftShader on the processor unless asked otherwise: it gives the same
// pixels on every machine, where a graphics chip's depend on its driver. MR_GPU=1 (or --gpu) uses the chip instead, which is faster for heavy
// scenes. Everything else in a frame is drawn on the processor either way.
export const gpuWanted = (value = process.env.MR_GPU): boolean => /^(1|true|yes|on)$/i.test(value ?? '');

const software = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
// How Chromium reaches the chip on each system. Checked on Windows (Direct3D 11); macOS and Linux follow Chromium's own flags and are not checked yet.
const chip: Record<string, string[]> = { win32: ['--use-angle=d3d11'], darwin: ['--use-angle=metal'], linux: ['--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface'] };
/** The switches the browser starts with. OVE_CHROMIUM_ARGS adds to them (the container image sets --no-sandbox, because the container is the sandbox). */
export const browserArgs = (gpu = gpuWanted(), platform: string = process.platform, extra = process.env.OVE_CHROMIUM_ARGS ?? ''): string[] => [
  ...(gpu ? [...(chip[platform] ?? chip.linux!), '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] : software), ...extra.split(/\s+/).filter(Boolean)];

/** Whether a WebGL renderer's name is a graphics chip's, not a processor standing in for one. */
export const isGraphicsChip = (name: string | undefined): name is string => !!name && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
/** The part of WebGL's renderer name a person knows: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 …)" is "Intel(R) Iris(R) Xe Graphics". */
export const chipName = (name: string): string => (/^ANGLE \([^,]+, (?:ANGLE Metal Renderer: |Vulkan [\d.]+ \()?(.+?)(?: \(0x| Direct3D|, |$)/.exec(name)?.[1] ?? name).trim();

/** What draws WebGL in this browser, or undefined when nothing does. */
export async function webglRenderer(browser: Browser): Promise<string | undefined> {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    return await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return undefined; const info = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); });
  } catch { return undefined; } finally { await context.close().catch(() => {}); }
}

let told = false;
/** Starts the browser; with the graphics chip asked for, makes sure it is really used and goes back to the processor, saying so, when it is not. */
export async function launchWithGraphics(launch: (args: string[]) => Promise<Browser>, gpu = gpuWanted(), say: (message: string) => void = message => console.warn(message)): Promise<Browser> {
  if (!gpu) return launch(browserArgs(false));
  let browser: Browser | undefined, name: string | undefined;
  try { browser = await launch(browserArgs(true)); name = await webglRenderer(browser); } catch { /* the processor draws it below */ }
  const first = !told; told = true;
  if (browser && isGraphicsChip(name)) { if (first) say(`Shaders and 3D are drawn by the graphics chip (${chipName(name)}); another computer may give slightly different pixels.`); return browser; }
  await browser?.close().catch(() => {});
  if (first) say('Warning: the graphics chip could not be used here, so shaders and 3D are drawn on the processor as usual.');
  return launch(browserArgs(false));
}
