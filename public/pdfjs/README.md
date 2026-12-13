# pdf.js fallback decoders (self-hosted)

These two files come unchanged from `node_modules/pdfjs-dist/wasm/` of
pdfjs-dist **6.5.438** (the exact version in `package.json`):

- `openjpeg_nowasm_fallback.js`: reads JPEG 2000 pictures inside a PDF
- `jbig2_nowasm_fallback.js`: reads JBIG2 pictures (black-and-white scans)

pdf.js normally uses WebAssembly for these. The site's security headers
(`public/_headers`) don't allow WebAssembly, so pdf.js falls back to these
plain-JavaScript versions and loads them from this folder (`/pdfjs/`, our own
site, never an outside address). They are only loaded in an admin's browser,
while a PDF's preview picture is made (`src/lib/pdfPreview.ts`).

Licences: `LICENSE_PDFJS` (pdf.js, Apache 2.0), `LICENSE_PDFJS_OPENJPEG` and
`LICENSE_OPENJPEG` (BSD), `LICENSE_PDFJS_JBIG2` (Apache 2.0) and
`LICENSE_JBIG2` (PDFium, BSD).

When pdfjs-dist is updated, copy both files again from the new version:
`tests/filePreview.test.ts` fails while they differ from the installed ones.
