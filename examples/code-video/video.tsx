// Written by MotionRender: this video's scenes are the data in props.json, drawn by the shared view. Edit props.json, or replace this file with your own components.
import { CompositionView, compositionAudio, compositionConfig } from 'motionrender/react';
import props from './props.json';
const composition = props.composition as any;
export const config = compositionConfig(composition);
export const layers = compositionAudio(composition);
export default function Video() { return <CompositionView composition={composition} />; }
