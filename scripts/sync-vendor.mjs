import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function ensureEmptyDir(dir) {
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
}

async function copyFile(src, dest) {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.copyFile(src, dest);
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function main() {
  const nm = path.join(rootDir, 'node_modules');
  const vendorPdfjs = path.join(rootDir, 'vendor', 'pdfjs');
  const vendorTess = path.join(rootDir, 'vendor', 'tesseract');

  await ensureEmptyDir(vendorPdfjs);
  await ensureEmptyDir(vendorTess);

  // PDF.js minimal runtime
  await copyFile(path.join(nm, 'pdfjs-dist/build/pdf.min.mjs'), path.join(vendorPdfjs, 'pdf.min.mjs'));
  await copyFile(path.join(nm, 'pdfjs-dist/build/pdf.worker.min.mjs'), path.join(vendorPdfjs, 'pdf.worker.min.mjs'));
  await copyDir(path.join(nm, 'pdfjs-dist/cmaps'), path.join(vendorPdfjs, 'cmaps'));
  await copyDir(path.join(nm, 'pdfjs-dist/standard_fonts'), path.join(vendorPdfjs, 'standard_fonts'));

  // Tesseract.js minimal offline LSTM runtime
  await copyFile(path.join(nm, 'tesseract.js/dist/tesseract.esm.min.js'), path.join(vendorTess, 'tesseract.esm.min.js'));
  await copyFile(path.join(nm, 'tesseract.js/dist/worker.min.js'), path.join(vendorTess, 'worker.min.js'));

  const coreFiles = [
    'tesseract-core-lstm.wasm.js',
    'tesseract-core-lstm.wasm',
    'tesseract-core-simd-lstm.wasm.js',
    'tesseract-core-simd-lstm.wasm',
  ];
  for (const file of coreFiles) {
    await copyFile(path.join(nm, 'tesseract.js-core', file), path.join(vendorTess, file));
  }

  // English LSTM best_int traineddata
  await copyFile(
    path.join(nm, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
    path.join(vendorTess, 'lang-data', 'eng.traineddata.gz')
  );

  console.log('Vendor assets synced successfully to vendor/pdfjs and vendor/tesseract.');
}

main().catch((err) => {
  console.error('Failed to sync vendor files:', err);
  process.exit(1);
});
