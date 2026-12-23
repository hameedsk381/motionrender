// The few pieces of motionrender/react this film uses, small enough for a web page: a frame number in context, and components that read it.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
export { springValue } from '../../packages/react/src/springs';

const Frame = createContext(0);
export const At = ({ frame, children }: { frame: number; children: ReactNode }) => <Frame.Provider value={frame}>{children}</Frame.Provider>;
export const useCurrentFrame = () => useContext(Frame);
const fill: CSSProperties = { position: 'absolute', inset: 0 };
export const AbsoluteFill = ({ children, style }: { children?: ReactNode; style?: CSSProperties }) => <div style={{ ...fill, ...style }}>{children}</div>;
/** Shows its children while the film is between `from` and its end, with frames counted from there. */
export function Sequence({ from = 0, durationInFrames = Infinity, children }: { from?: number; durationInFrames?: number; children?: ReactNode }) {
  const frame = useCurrentFrame() - from;
  return frame < 0 || frame >= durationInFrames ? null : <At frame={frame}><div style={fill}>{children}</div></At>;
}
