<p align="center"><img src="public/logo.svg" alt="Synopsify" width="380"></p>

# Synopsify

Paste transcriptions of the textual witnesses of a passage (Mishnah, Tosefta, Talmud…) and get a
**synoptic edition** (מהדורה סינופטית) aligned word by word, in the browser and as an Excel file.
Everything runs in the browser: nothing you paste leaves your computer. The site is static and hosted on GitHub Pages.

## Input

```
תוספתא            ← optional group heading (משנה, בבלי, …)

כ"י וינה          ← witness name
מאמתי קורין את שמע בערבין …

כ"י ערפורט
מאימתי קורין את שמע בערבין …

מקבילות           ← what follows is kept aside, not aligned
```

The first witness is the base of the alignment (any witness can be made the base). Transcription
notation (`[ ]`, `( )`, `<...>`, `..`, `?x?`, geresh abbreviations, final punctuation) is kept exactly as typed.

## What it does

* **Alignment.** Progressive multiple alignment with affine gaps. Words are compared with Hebrew-aware rules:
  final letters, matres lectionis (plene/defective spelling), one-letter prefixes, geresh abbreviations
  (`אומ'` ~ `אומרים`), uncertainty marks, scribal deletions in parentheses. Lacunae (`<...>`, `שו<..`, `..>ר`)
  may cover several words.
* **Syntactic units** (יחידות תחביריות) are proposed from punctuation and statement openers (a speaker,
  `שנ'`, `מעשה`…). Click a slot number to add or remove a boundary.
* **Manual correction.** Click a word, then use the arrow keys to move it into an adjacent empty slot.
* **Views.** Word synopsis, text by unit, list of variants against the base, transcriptions verbatim.
* **Possible parallels.** Once a synopsis is built, a few four-word phrases from the witnesses' majority
  reading are searched on [Sefaria](https://www.sefaria.org) (Mishnah, Tosefta, Talmud, Midrash). The
  passage most phrases hit is taken as the text itself, Sefaria's curated links for it are added, and the
  other passages are ranked by shared phrases and links. Medieval anthologies and commentaries are left
  out. Any suggestion can be added as a parallel (Sefaria's printed text). The search sends those
  phrases to Sefaria, one request at a time, and runs straight from the browser with no server.
  Sefaria's search needs exact spelling, which Galilean texts rarely share with Babylonian or
  Mishnaic witnesses (לוכל/לאכול, שנין/שנים, במערתא/במערתה). So the Yerushalmi, the Tannaitic midrashim (Mekhilta, Sifra, Sifrei) and the
  Amoraic midrashim (Bereshit, Vayikra and Eikhah Rabbah, Pesikta deRav Kahana) are also matched in the browser: [`public/corpus/corpus.json`](public/corpus/corpus.json)
  holds their words reduced to spelling-blind forms ([`src/lib/normalize.js`](src/lib/normalize.js)), and
  passages are scored by the rare words they share with a stretch of the text
  ([`src/lib/localParallels.js`](src/lib/localParallels.js)). The file (1.7 MB compressed) is loaded once,
  in a worker, and matching takes milliseconds. A Yerushalmi parallel is always its own discussion: the
  Mishnah that opens each halakha is never offered, and a hit on it points to the gemara that follows. It is built by `node scripts/build-corpus.mjs` from the
  most openly licensed Sefaria edition of each book; editions and licences are listed in
  [`public/corpus/SOURCES.md`](public/corpus/SOURCES.md).
* **Excel export.** The same workbook as the `synoptic-edition` skill's `synopsis.py`: mirrored
  right-to-left columns, variant/absent/lacuna shading, unit borders, deviating sigla, legend, and
  sheets for units, variants, transcriptions and parallels.

Every row is checked to reproduce its transcription exactly.

## Accuracy

`tests/fixtures/` holds three Tosefta Berakhot synopses made with the skill (aligned by hand-judgment).
`node tests/score.mjs` measures how many word pairs the engine puts in the same column as those editions
(currently F1 0.994 / 0.899 / 0.955; most of the gap comes from transposed passages, where both alignments are defensible).
Always check the result; automatic alignment is a starting point, not a substitute for the editor's judgment.

## Credits

* **[Sefaria](https://www.sefaria.org)**: the texts behind the suggested parallels (the search API and the
  local corpus), each under its edition's licence (see [`public/corpus/SOURCES.md`](public/corpus/SOURCES.md)).
* **BiblIA** (Sofer Mahir project), the model that reads manuscript images, CC BY-SA 4.0
  ([Zenodo 5468286](https://doi.org/10.5281/zenodo.5468286)): D. Stökl Ben Ezra, B. Brown-DeVost,
  P. Jablonski, B. Kiessling, E. Lolli and H. Lapin, "BiblIA – a General Model for Medieval Hebrew
  Manuscripts and an Open Annotated Dataset", *HIP@ICDAR 2021*. The browser copy is the same network
  converted to ONNX, shared under the same licence.
* **[Kraken](https://kraken.re)**, the recognition engine the model was trained in.
* **[Tesseract](https://github.com/tesseract-ocr/tesseract)** and **[Tesseract.js](https://github.com/naptha/tesseract.js)** (Apache 2.0).
* **[ONNX Runtime Web](https://onnxruntime.ai)** (MIT), which runs the model in the browser.

## Development

```bash
npm install
npm run dev     # http://localhost:5173/synopsify/
npm test        # engine, parser, export and gold-edition regression tests
npm run build   # static site in dist/
```

* `src/lib/`: the engine (framework-free JavaScript): `hebrew.js` word comparison, `align.js` the aligner,
  `input.js` paste parsing, `synopsis.js` units/variants/editing, `xlsx.js` the Excel export.
* `src/components/`, `src/App.jsx`: the React UI; alignment runs in `src/worker.js`. `src/i18n.js` holds the Hebrew and English strings.
* `DESIGN.md`: the design language.

## Deployment

Each push to `main` runs the tests, builds the site and deploys it to GitHub Pages (`.github/workflows/deploy.yml`).
One-time setup: in the repository, go to **Settings → Pages → Source** and choose **GitHub Actions**.
