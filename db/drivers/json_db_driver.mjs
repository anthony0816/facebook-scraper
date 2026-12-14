import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..', '..');

const MODEL_PATHS = {
  execution: join(PROJECT_ROOT, 'meta', 'executions', 'executions.json'),
};

function resolvePath(model) {
  const p = MODEL_PATHS[model];
  if (!p) throw new Error(`Modelo no soportado por JsonDBDriver: ${model}`);
  return p;
}

function readCollection(filePath) {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf-8').trim();
  if (!raw) return [];
  const data = JSON.parse(raw);
  return Array.isArray(data) ? data : [];
}

function safeStringify(value) {
  const seen = new WeakSet();
  return JSON.stringify(value, (key, val) => {
    if (typeof val === 'function') return undefined;
    if (val && typeof val === 'object') {
      if (seen.has(val)) return '[Circular]';
      seen.add(val);
    }
    return val;
  }, 2);
}

function writeCollection(filePath, data) {
  const dir = dirname(filePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, safeStringify(data), 'utf-8');
}

export class JsonDBDriver {
  static create(model, fields) {
    const filePath = resolvePath(model);
    const collection = readCollection(filePath);
    const last = collection[collection.length - 1];
    const nextId = last && typeof last.id === 'number' ? last.id + 1 : collection.length + 1;
    const record = {
      id: nextId,
      createdAt: new Date().toISOString(),
      ...fields,
    };
    collection.push(record);
    writeCollection(filePath, collection);
    console.log(`Creado con exito: ${model} #${record.id} -> ${filePath}`);
    return record;
  }

  static delete(model, id) {}
  static update(model, id, fields) {}
  static patch(model, id, fields) {}
}
