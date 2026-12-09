import { readFile, writeFile } from 'node:fs/promises';
import { analyze } from '../lib/workspace.mjs';

const [mode, datasetPath, outputPath] = process.argv.slice(2);
if (mode !== 'rules' || !datasetPath || !outputPath) {
  throw new Error('Usage: node scripts/predict.mjs rules <dataset.json> <output.json>');
}
const cases = JSON.parse((await readFile(datasetPath, 'utf8')).replace(/^\uFEFF/, ''));
const predictions = [];
for (const { id, message } of cases) {
  const { classification, category, priority } = analyze([{ role: 'Student', text: message }]);
  predictions.push({ id, classification, category, priority });
}
await writeFile(outputPath, JSON.stringify(predictions), 'utf8');
