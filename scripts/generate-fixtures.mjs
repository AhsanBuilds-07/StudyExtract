import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '..', 'tests', 'fixtures');

async function createScannedImagePngBuffer() {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    await page.setContent(`
      <html>
        <body style="margin:0;background:#ffffff;display:flex;align-items:center;justify-content:center;height:100vh;font-family:Arial,sans-serif;">
          <div style="width:860px;padding:48px;color:#111111;">
            <h1 style="font-size:40px;margin:0 0 24px 0;">Biology Lecture Notes</h1>
            <p style="font-size:28px;line-height:1.6;margin:0;">
              Photosynthesis converts light energy into chemical energy inside plant chloroplasts.
              Cellular respiration releases usable ATP for biological work.
            </p>
          </div>
        </body>
      </html>
    `);
    return await page.screenshot({ type: 'png' });
  } finally {
    await browser.close();
  }
}

async function generateTextNormalPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([612, 792]);

  page.drawText('StudyExtract Lecture Summary', { x: 54, y: 720, size: 18, font: bold, color: rgb(0.08, 0.27, 0.18) });
  page.drawText('Algorithms and Data Structures form the core of computer science.', { x: 54, y: 684, size: 12, font });
  page.drawText('Binary search runs in logarithmic time on sorted arrays.', { x: 54, y: 666, size: 12, font });

  page.drawText('Second paragraph discusses hash tables and amortized constant lookups.', { x: 54, y: 624, size: 12, font });
  page.drawText('Careful complexity analysis helps students write reliable software.', { x: 54, y: 606, size: 12, font });

  await fs.writeFile(path.join(fixturesDir, 'text-normal.pdf'), await doc.save());
}

async function generateMultiPagePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const topics = [
    ['Page One: Thermodynamics', 'Energy conservation governs closed physical systems. Entropy increases in spontaneous processes.'],
    ['Page Two: Organic Chemistry', 'Carbon forms four covalent bonds enabling diverse molecular skeletons and isomers.'],
    ['Page Three: Linear Algebra', 'Eigenvalues and eigenvectors characterize linear transformations across vector spaces.'],
    ['Page Four: Cell Biology', 'Mitochondria synthesize ATP via oxidative phosphorylation across the inner membrane.'],
    ['Page Five: Study Strategy', 'Spaced repetition and active recall improve long-term retention of academic concepts.'],
  ];

  for (const [heading, body] of topics) {
    const page = doc.addPage([612, 792]);
    page.drawText(heading, { x: 54, y: 720, size: 16, font: bold });
    page.drawText(body, { x: 54, y: 684, size: 12, font });
    page.drawText('Key review term: StudyExtractVerificationToken.', { x: 54, y: 650, size: 12, font });
  }

  await fs.writeFile(path.join(fixturesDir, 'multipage-5.pdf'), await doc.save());
}

async function generateScannedAndMixedPdfs(scanPng) {
  // Pure scanned PDF (zero text layer)
  const scanDoc = await PDFDocument.create();
  const pngImage = await scanDoc.embedPng(scanPng);
  const scanPage = scanDoc.addPage([612, 420]);
  scanPage.drawImage(pngImage, { x: 20, y: 30, width: 572, height: 343 });
  await fs.writeFile(path.join(fixturesDir, 'scanned-ocr.pdf'), await scanDoc.save());

  // Mixed PDF: Page 1 text, Page 2 scanned image, Page 3 text
  const mixedDoc = await PDFDocument.create();
  const font = await mixedDoc.embedFont(StandardFonts.Helvetica);
  const p1 = mixedDoc.addPage([612, 792]);
  p1.drawText('Mixed Document Page 1: Regular searchable PDF text layer.', { x: 54, y: 720, size: 13, font });

  const mixedPng = await mixedDoc.embedPng(scanPng);
  const p2 = mixedDoc.addPage([612, 420]);
  p2.drawImage(mixedPng, { x: 20, y: 30, width: 572, height: 343 });

  const p3 = mixedDoc.addPage([612, 792]);
  p3.drawText('Mixed Document Page 3: Closing summary text layer.', { x: 54, y: 720, size: 13, font });

  await fs.writeFile(path.join(fixturesDir, 'mixed-text-image.pdf'), await mixedDoc.save());
}

async function generateLargePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 60; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Large Document Page ${i} of 60`, { x: 54, y: 720, size: 14, font });
    page.drawText(
      `This is synthetic academic reference content on page ${i} for performance and batch extraction verification.`,
      { x: 54, y: 690, size: 11, font }
    );
  }
  await fs.writeFile(path.join(fixturesDir, 'large-60pages.pdf'), await doc.save());
}

async function generateEdgeAndSecurityPdfs() {
  await fs.writeFile(path.join(fixturesDir, 'empty.pdf'), Buffer.alloc(0));
  await fs.writeFile(path.join(fixturesDir, 'invalid.pdf'), 'This is plain text disguised as a PDF.');
  await fs.writeFile(path.join(fixturesDir, 'corrupted.pdf'), '%PDF-1.7\n%%CORRUPT_BODY_DATA_XYZ\n');

  const srcNormal = path.join(fixturesDir, 'text-normal.pdf');

  // Password-protected PDF (requires user password 'study-pass')
  await execFileAsync('gs', [
    '-q',
    '-dNOPAUSE',
    '-dBATCH',
    '-sDEVICE=pdfwrite',
    '-sOwnerPassword=owner-secret',
    '-sUserPassword=study-pass',
    `-sOutputFile=${path.join(fixturesDir, 'password-protected.pdf')}`,
    srcNormal,
  ]);

  // Owner-permission-restricted PDF (no user password to open, but COPY flag denied)
  // PDF permission integer -44 disables copying (bit 5 = 16 cleared) and modifying
  await execFileAsync('gs', [
    '-q',
    '-dNOPAUSE',
    '-dBATCH',
    '-sDEVICE=pdfwrite',
    '-sOwnerPassword=owner-secret',
    '-dEncryptionR=3',
    '-dKeyLength=128',
    '-dPermissions=-3904',
    `-sOutputFile=${path.join(fixturesDir, 'restricted-copy.pdf')}`,
    srcNormal,
  ]);
}

async function main() {
  await fs.mkdir(fixturesDir, { recursive: true });
  const scanPng = await createScannedImagePngBuffer();
  await generateTextNormalPdf();
  await generateMultiPagePdf();
  await generateScannedAndMixedPdfs(scanPng);
  await generateLargePdf();
  await generateEdgeAndSecurityPdfs();
  console.log('Generated all test PDF fixtures in tests/fixtures/.');
}

main().catch((err) => {
  console.error('Fixture generation failed:', err);
  process.exit(1);
});
