# biblia.onnx

The manuscript reader used by Synopsify for images of Hebrew manuscripts.

It is **BiblIA_01**, a kraken text-line recognition model for medieval Hebrew manuscripts made by the
Sofer Mahir project, converted to ONNX (with the softmax kraken applies at prediction time) and
quantised to int8 so it can run in the browser. Its output matches the original model on the
test column used for checking (character error 7.7% against 7.9% for the original).

* Original: https://doi.org/10.5281/zenodo.5468286
* Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This converted copy is
  shared under the same licence.
* Cite: D. Stökl Ben Ezra, B. Brown-DeVost, P. Jablonski, B. Kiessling, E. Lolli and H. Lapin,
  "BiblIA – a General Model for Medieval Hebrew Manuscripts and an Open Annotated Dataset",
  *Proceedings of the 6th International Workshop on Historical Document Imaging and Processing
  (HIP@ICDAR 2021)*.

`biblia.json` holds the input height, the padding and the label → character table.
