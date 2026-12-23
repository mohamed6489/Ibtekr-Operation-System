`supabase.js` is `dist/umd/supabase.js` of `@supabase/supabase-js@2.118.0`, unchanged (global `supabase`).
To refresh: bump the version in package.json, `npm install`, then copy `node_modules/@supabase/supabase-js/dist/umd/supabase.js` here.

`xlsx.full.min.js` is `package/dist/xlsx.full.min.js` of SheetJS CE `0.20.3` (`XLSX.version` when the file is loaded; the `1.15.0`
in its commit title is the bundled codepage table's version), unchanged (global `XLSX`), sha256
`cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`, from
`https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js` (npm stops at the vulnerable 0.18.5: CVE-2023-30533, CVE-2024-22363).
Fetched by `.github/workflows/vendor-fetch.yml` (run 40229718748, commit 83d6029). Loaded lazily by block 17 (Excel export and import).
To refresh: run that workflow with the new version, then update the version and sha256 here.

`html2canvas.min.js` is `package/dist/html2canvas.min.js` of `html2canvas@1.4.1`, unchanged (global `html2canvas`), sha256
`e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb`, from
`https://registry.npmjs.org/html2canvas/-/html2canvas-1.4.1.tgz` (fetched with `npm pack html2canvas@1.4.1` into a scratch folder,
tarball sha1 `7cef1888311b5011d507794a066041b14669a543` = the registry's `dist.shasum`). Loaded lazily by blocks 10 and 28 (image export).
To refresh: `npm pack html2canvas@<ver>` outside the repo, check the tarball against `npm view html2canvas@<ver> dist.integrity`,
copy only `package/dist/html2canvas.min.js` here, then update the version and sha256 here.

`vision-0.10.21/` (2026-12-23-product-photo-search.md — the product a photo is of) is MediaPipe's image engine as Google ships it, unchanged,
Apache-2.0 (`LICENSE.txt` — `raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.21/LICENSE`). It runs in the member's own browser: it is
given a picture and answers 1,024 numbers; it calls no address of its own. From `@mediapipe/tasks-vision@0.10.21`
(`https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.21.tgz`, integrity
`sha512-TuhKH+credq4zLksGbYrnvJ1aLIWMc5r0UHwzxzql4BHECJwIAoBR61ZrqwGOW6ZmSBIzU1t4VtKj8hbxFaKeA==`):

| file | is | sha256 |
|---|---|---|
| `vision_bundle.js` | `package/vision_bundle.mjs` (served as `.js`: every host knows its type) | `40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c` |
| `vision_wasm_internal.js` | `package/wasm/vision_wasm_internal.js` | `4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb` |
| `vision_wasm_internal.wasm` | `package/wasm/vision_wasm_internal.wasm` | `f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7` |
| `mobilenet_v3_small.tflite` | the image embedder's model, `https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite` | `bbbb4c51a55a53905af1daec995ca1aae355046f8839bb8c9f5ce9271394bc40` |

Loaded lazily by `js/pages/photo-search.js`, the first time a picture is searched (or the photos are prepared). The `.wasm` and the model are
cached for a year (`app/.htaccess`), so **a new version goes in a folder of its own name** — and a new engine or model reads other numbers in the
same photo: `IBPhotoMatch.VERSION` and `product_print_model()` (a migration) change with it, and the photos are prepared again.
