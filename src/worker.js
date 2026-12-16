// Alignment runs off the main thread so typing stays smooth on long passages.
import { buildSynopsis } from './lib/synopsis.js';

self.onmessage = (e) => {
  const { id, witnesses, title } = e.data;
  try {
    self.postMessage({ id, syn: buildSynopsis(witnesses, { title }) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
