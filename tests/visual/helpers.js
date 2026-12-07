import fs from 'fs';
import path from 'path';
import PDFDocument from '../../lib/document';
import { pdf2png } from './pdf2png.js';

// When VISUALCI_OUT is set, keeps a copy of each PDF for VisualCI, named after
// its spec file and test, e.g. text/wrapping.pdf.
function savePdfForVisualCI(pdfData) {
  const out = process.env.VISUALCI_OUT;
  if (!out) return;
  const { testPath, currentTestName } = expect.getState();
  const spec = path.relative(__dirname, testPath).replace(/\.spec\.js$/, '');
  const test = currentTestName
    .split(' > ')
    .slice(1)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  let file = path.join(out, spec, `${test}.pdf`);
  for (let i = 2; fs.existsSync(file); i++) {
    file = path.join(out, spec, `${test}-${i}.pdf`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, pdfData);
}

function runDocTest(options, fn) {
  if (typeof options === 'function') {
    fn = options;
    options = {};
  }
  if (!options.info) {
    options.info = {};
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument(options);
    const buffers = [];

    (async () => {
      await fn(doc);
    })()
      .then(() => {
        doc.on('error', (err) => reject(err));
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', async () => {
          try {
            const pdfData = Buffer.concat(buffers);
            savePdfForVisualCI(pdfData);
            const images = await pdf2png(pdfData);
            for (let image of images) {
              expect(image).toMatchImageSnapshot({
                failureThresholdType: 'percent',
                failureThreshold: options.failureThreshold || 0.01,
              });
            }
            resolve();
          } catch (err) {
            reject(err);
          }
        });
        doc.end();
      })
      .catch((err) => reject(err));
  });
}

export { runDocTest };
