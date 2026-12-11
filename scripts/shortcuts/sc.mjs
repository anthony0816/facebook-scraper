import { spawnSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { dirname, isAbsolute, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = process.env.SCRAPER_PROJECT_ROOT || resolve(__dirname, '..', '..');
const INVOKE_CWD = process.env.SCRAPER_INVOKE_CWD || process.cwd();
const SC_YML_DIR = join(PROJECT_ROOT, 'sc-yml');

function printUsage() {
  console.log('Uso:');
  console.log('  scraper sc <nombre.yml>          Busca en sc-yml/ del proyecto');
  console.log('  scraper sc -f <ruta.yml>         Busca en el directorio actual (o ruta dada)');
  console.log('');
  console.log('Formato del archivo (.yml):');
  console.log('  runner: node "{{cli}}"        # opcional, variable reutilizable');
  console.log('  scripts:');
  console.log('    - "{{runner}} profile:list"');
  console.log('    - scraper status:count');
  console.log('');
  console.log('Variables disponibles: {{cli}} {{root}} {{node}} {{scraper}} y cualquier clave string del yml (ej: {{runner}})');
}

function parseArgs(argv) {
  const out = { file: null, name: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { out.help = true; continue; }
    if (a === '-f' || a === '--file') { out.file = argv[++i]; continue; }
    if (!out.name) out.name = a;
  }
  return out;
}

function resolvePipelineFile({ file, name }) {
  if (file) {
    const p = isAbsolute(file) ? file : resolve(INVOKE_CWD, file);
    if (!existsSync(p)) {
      console.error(`No se encontro el archivo: ${p}`);
      process.exit(1);
    }
    return p;
  }
  if (name) {
    const p = resolve(SC_YML_DIR, name);
    if (!existsSync(p)) {
      console.error(`No se encontro el archivo en sc-yml: ${p}`);
      process.exit(1);
    }
    return p;
  }
  printUsage();
  process.exit(1);
}

function buildVars(doc) {
  const cli = join(PROJECT_ROOT, 'cli.mjs');
  const vars = {
    cli,
    root: PROJECT_ROOT,
    node: process.execPath,
    scraper: `node "${cli}"`,
  };
  if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
    for (const [k, v] of Object.entries(doc)) {
      if (typeof v === 'string') vars[k] = v;
    }
  }
  for (const [k, v] of Object.entries(vars)) {
    if (typeof v === 'string') vars[k] = interpolate(v, vars);
  }
  return vars;
}

function interpolate(value, vars) {
  return value.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(vars, key)) return String(vars[key]);
    return match;
  });
}

function loadPipeline(filePath) {
  let raw;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch (err) {
    console.error(`No se pudo leer el archivo: ${filePath}`);
    console.error(err.message);
    process.exit(1);
  }

  let doc;
  try {
    doc = parseYaml(raw);
  } catch (err) {
    console.error(`YAML invalido en ${filePath}:`);
    console.error(err.message);
    process.exit(1);
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    console.error(`El archivo debe contener un objeto YAML con la clave "scripts": ${filePath}`);
    process.exit(1);
  }

  const scripts = doc.scripts;
  if (!Array.isArray(scripts) || scripts.length === 0) {
    console.error(`No se encontraron scripts en: ${filePath}`);
    process.exit(1);
  }

  const vars = buildVars(doc);
  const commands = scripts.map((s, i) => {
    if (typeof s !== 'string' || !s.trim()) {
      console.error(`Script invalido en posicion ${i + 1} de ${filePath}`);
      process.exit(1);
    }
    return interpolate(s.trim(), vars);
  });

  // segunda pasada por si una var referencia a otra (ej: runner: node "{{cli}}")
  return commands.map((cmd) => interpolate(cmd, vars));
}

function runSequential(commands) {
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];
    console.log(`[${i + 1}/${commands.length}] ${cmd}`);
    const result = spawnSync(cmd, {
      cwd: INVOKE_CWD,
      stdio: 'inherit',
      shell: true,
      env: process.env,
    });

    if (result.error) {
      console.error(`Error al ejecutar: ${cmd}`);
      console.error(result.error.message);
      process.exit(1);
    }

    const code = result.status ?? 1;
    if (code !== 0) {
      console.error(`Paso ${i + 1} fallo (exit ${code}): ${cmd}`);
      process.exit(code);
    }
  }
}

const args = parseArgs(process.argv.slice(2));
if (args.help || (!args.file && !args.name)) {
  printUsage();
  process.exit(args.help ? 0 : 1);
}

const filePath = resolvePipelineFile(args);
const commands = loadPipeline(filePath);
runSequential(commands);
