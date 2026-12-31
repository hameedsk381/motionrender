// Morning chai: one realistic shot, four seconds, drawn by following light (scene.ts). Nothing is modelled, photographed or downloaded.
// As it stands it is a quick, grainy look. The finished shot takes the graphics chip about 7 seconds a frame (the processor needs minutes):
// mr render video.tsx --gpu --concurrency 1 --var samples=256 --var size=0.667 --output morning-chai.mp4
import { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Audio, useCurrentFrame, useVideoConfig } from 'motionrender/react';
import { develop, quad, trace } from './scene';

export const config = { id: 'morning-chai', name: 'Morning chai', width: 1080, height: 1920, fps: 24, durationInFrames: 96, background: '#1a120d', props: { samples: 24, size: 0.4 } };

type Tracer = { draw(frame: number, fps: number, samples: number): void };
function tracer(canvas: HTMLCanvasElement): Tracer {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false })!; if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This browser cannot add up light in a float picture');
  const program = (fragment: string) => { const p = gl.createProgram()!; for (const [type, text] of [[gl.VERTEX_SHADER, quad], [gl.FRAGMENT_SHADER, fragment]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); gl.attachShader(p, s); } gl.linkProgram(p); return p; };
  const light = program(trace), film = program(develop), w = canvas.width, h = canvas.height, sum = gl.createTexture(), target = gl.createFramebuffer(), at = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
  gl.bindTexture(gl.TEXTURE_2D, sum); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sum, 0); gl.getExtension('EXT_float_blend'); gl.viewport(0, 0, w, h); gl.blendFunc(gl.ONE, gl.ONE);
  return { draw(frame, fps, samples) {
    const each = 4; gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.useProgram(light); gl.uniform2f(at(light, 'uRes'), w, h); gl.uniform1f(at(light, 'uTime'), frame / fps); gl.uniform1f(at(light, 'uShutter'), 0.5 / fps); gl.uniform1i(at(light, 'uSpp'), each);
    for (let s = 0; s < samples; s += each) { gl.uniform1i(at(light, 'uSeed'), Math.round(frame * 64) * 131 + s); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
    const bad = gl.getError(); if (bad) throw new Error('WebGL error ' + bad + ', buffer ' + gl.checkFramebufferStatus(gl.FRAMEBUFFER));
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(film); gl.uniform2f(at(film, 'uRes'), w, h); gl.uniform1f(at(film, 'uFrame'), frame); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
  } };
}

export default function MorningChai({ samples, size }: { samples: number; size: number }) {
  const frame = useCurrentFrame(), { fps, width, height } = useVideoConfig(), canvas = useRef<HTMLCanvasElement>(null), light = useRef<Tracer | null>(null);
  useLayoutEffect(() => { light.current ??= tracer(canvas.current!); light.current.draw(frame, fps, Number(samples)); }, [frame, fps, samples]);
  return <AbsoluteFill style={{ background: '#1a120d' }}><Audio src="assets/morning.wav" /><canvas ref={canvas} width={Math.round(width * Number(size))} height={Math.round(height * Number(size))} style={{ position: 'absolute', left: 0, top: 0, width, height }} /></AbsoluteFill>;
}
