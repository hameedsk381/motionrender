// The workbench at the top of the landing page: Refill running live, its code beside it, and three values to change. Built into site/media/film.js.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { At } from './player';
import Refill, { daysIn, tables, type Edit } from './refill';

const LAST = 449, scenes = [[0, 'One cup'], [72, 'The bag'], [186, 'The gap'], [252, 'The box'], [300, '30 of 30'], [360, 'The name']] as const;
const time = (f: number) => `${Math.floor(f / 30)}.${String(Math.floor((f % 30) / 3))}`;

const Line = ({ on, now, children }: { on?: number; now?: number; children: ReactNode }) => <span className={'ln' + (on !== undefined && on === now ? ' on' : '')}>{children}{'\n'}</span>;

function Bench() {
  const [edit, setEdit] = useState<Edit>({ grams: 14, name: 'Refill', table: 'blue' }), [frame, setFrame] = useState(60), [playing, setPlaying] = useState(false), [scale, setScale] = useState(0), [sound, setSound] = useState(false);
  const stage = useRef<HTMLDivElement>(null), audio = useRef<HTMLAudioElement>(null), seen = useRef(true), at = useRef(60);
  const days = daysIn(edit.grams), scene = scenes.reduce((found, [from], i) => frame >= from ? i : found, 0);
  at.current = frame;
  useEffect(() => {
    const el = stage.current!, size = new ResizeObserver(() => setScale(el.clientWidth / 1920)), view = new IntersectionObserver(([entry]) => { seen.current = entry!.isIntersecting; }, { threshold: 0.15 });
    size.observe(el); view.observe(el);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
    return () => { size.disconnect(); view.disconnect(); };
  }, []);
  useEffect(() => {
    if (!playing) { audio.current?.pause(); return; }
    let id = 0, last = performance.now(), exact = at.current;
    const tick = (now: number) => {
      const step = Math.min(100, now - last) * 0.03; last = now;
      if (seen.current) { if (Math.floor(exact) !== at.current) exact = at.current; exact += step; if (exact > LAST + 25) { exact = 0; if (audio.current) audio.current.currentTime = 0; } const next = Math.min(LAST, Math.floor(exact)); if (next !== at.current) { at.current = next; setFrame(next); } }
      else audio.current?.pause();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);
  useEffect(() => { const a = audio.current; if (!a) return; if (sound && playing) { a.currentTime = at.current / 30; void a.play().catch(() => setSound(false)); } else a.pause(); }, [sound, playing]);
  const seek = (f: number) => { at.current = f; setFrame(f); if (audio.current) audio.current.currentTime = f / 30; };
  const change = (part: Partial<Edit>, show: number) => { setEdit(old => ({ ...old, ...part })); setPlaying(false); seek(show); };
  return <div className="bench-in">
    <div className="bench-code">
      <div className="bench-tab"><b>video.tsx</b><span>simplified</span></div>
      <pre tabIndex={0} aria-label="The film's code, simplified"><code>
        <Line><i>const</i> grams = <mark>{edit.grams}</mark>;</Line>
        <Line><i>const</i> days = round(250 / grams); <em>{`// ${days}`}</em></Line>
        <Line> </Line>
        <Line now={scene} on={0}>&lt;Cup day={'{1}'} full={'{pour(frame)}'} /&gt;</Line>
        <Line now={scene} on={1}>&lt;Month emptiesOn={'{days}'} /&gt;</Line>
        <Line now={scene} on={1}>&lt;Words&gt;A bag is {'{'}days{'}'} mornings.&lt;/Words&gt;</Line>
        <Line now={scene} on={2}>&lt;Cup day={'{days + 1}'} full={'{0}'} /&gt;</Line>
        <Line now={scene} on={3}>&lt;Box landsOn={'{days + 1}'} /&gt;</Line>
        <Line now={scene} on={4}>&lt;Month refillsFrom={'{days + 1}'} /&gt;</Line>
        <Line now={scene} on={5}>&lt;Words&gt;<mark>{edit.name || 'Refill'}</mark>&lt;/Words&gt;</Line>
      </code></pre>
      <div className="knobs">
        <label><span>Grams in a cup <b>{edit.grams} g</b></span><input type="range" min={9} max={25} value={edit.grams} onChange={e => change({ grams: Number(e.target.value) }, 166)} /></label>
        <label><span>Brand name</span><input type="text" maxLength={12} value={edit.name} onChange={e => change({ name: e.target.value }, 430)} /></label>
        <div role="group" aria-label="Table colour" className="swatches"><span>Table</span>{(Object.keys(tables) as Edit['table'][]).map(id => <button key={id} type="button" aria-pressed={edit.table === id} aria-label={id} style={{ background: tables[id][0] }} onClick={() => change({ table: id }, 50)} />)}</div>
      </div>
    </div>
    <div className="bench-film">
      <div className="stage" ref={stage} role="img" aria-label={`Refill, a film running live in this page, at ${time(frame)} seconds`}><div style={{ width: 1920, height: 1080, position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}><At frame={frame}><Refill edit={edit} /></At></div></div>
      <div className="transport">
        <button type="button" className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause the film' : 'Play the film'}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">{playing ? <path d="M5 3h4v14H5zM11 3h4v14h-4z" /> : <path d="M5 2.5v15L17.5 10z" />}</svg></button>
        <div className="track">
          <div className="scenes" aria-hidden="true">{scenes.map(([from, name], i) => <span key={name} className={i === scene ? 'on' : ''} style={{ flexGrow: (scenes[i + 1]?.[0] ?? 450) - from }}>{name}</span>)}</div>
          <input type="range" min={0} max={LAST} value={frame} aria-label="Frame" aria-valuetext={`frame ${frame}`} onChange={e => { setPlaying(false); seek(Number(e.target.value)); }} />
        </div>
        <output className="count">{String(frame).padStart(3, '0')}<small>/450</small></output>
        <button type="button" className="snd" aria-pressed={sound} onClick={() => { setSound(!sound); setPlaying(true); }}>{sound ? 'Sound on' : 'Sound off'}</button>
      </div>
      <audio ref={audio} src="media/refill.m4a" preload="none" />
    </div>
  </div>;
}
const root = document.getElementById('bench');
if (root) createRoot(root).render(<Bench />);
