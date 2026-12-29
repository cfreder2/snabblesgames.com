// Renders MANTIS's music off the main thread. A track is a second or two of arithmetic,
// which on the main thread is a second or two of frozen game; here it is not. The
// renderer is sound-cli's, as emitted into src/audio/ (tools/sound.mjs emit).
import { loadScore } from './audio/score.js';
import { renderTrack } from './audio/render.js';
import { TRACKS } from './audio/data.js';

self.onmessage = (e) => {
  const { name, rate } = e.data;
  try {
    const r = renderTrack(loadScore(TRACKS[name], name + '.snd'), { era: '16bit', loop: true, rate });
    self.postMessage({ name, L: r.L, R: r.R, rate: r.rate }, [r.L.buffer, r.R.buffer]);
  } catch (err) {
    self.postMessage({ name, error: String(err) });
  }
};
