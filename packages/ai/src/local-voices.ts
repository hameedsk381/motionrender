// The voices that run on this computer: Tiny Voca (Telugu and Hindi, a woman's voice in eight styles) and Indic Tiny TTS (eleven languages, a woman and a man each).
import { isTinyVoice, synthesizeTinySpeech, tinyTtsCredit, type TinySpeech } from './tiny-tts';
import { isVocaVoice, synthesizeVocaSpeech, tinyVocaCredit } from './tiny-voca';

export const isLocalVoice = (voice: string | undefined): boolean => isTinyVoice(voice) || isVocaVoice(voice);
/** What the voice's licence asks to be said with the video. */
export const localVoiceCredit = (voice: string | undefined): string | undefined => (isVocaVoice(voice) ? tinyVocaCredit : isTinyVoice(voice) ? tinyTtsCredit : undefined);
export const synthesizeLocalSpeech = (text: string, options: { voice: string; rate?: number; signal?: AbortSignal; onProgress?: (message: string) => void }): Promise<TinySpeech> =>
  (isVocaVoice(options.voice) ? synthesizeVocaSpeech : synthesizeTinySpeech)(text, options);
