// Loads the Galilean corpus once (on the first request) and matches texts against it, off the main thread.
import { Corpus } from './lib/localParallels.js';

let corpus = null;
let loading = null;

self.onmessage = async (e) => {
  const { id, url, text } = e.data;
  try {
    if (!corpus) {
      loading = loading || fetch(url).then((r) => {
        if (!r.ok) throw new Error(`corpus ${r.status}`);
        return r.json();
      }).then((d) => { corpus = new Corpus(d); });
      await loading;
    }
    self.postMessage({ id, hits: corpus.match(text) });
  } catch (err) {
    loading = null;
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
