#!/usr/bin/env node
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

// Mapeo de comandos a sus archivos reales (sin depender de pnpm)
const commands = {
  'start': 'index.mjs',
  'chrome': 'index.mjs chrome',
  'edge': 'index.mjs edge',
  'firefox': 'index.mjs firefox',
  'public': 'publicacion/public.mjs',
  'public:chrome': 'publicacion/public.mjs chrome',
  'public:edge': 'publicacion/public.mjs edge',
  'public:multi': 'publicacion/publicMulti.mjs',
  'public:multi:edge': 'publicacion/publicMulti.mjs edge',
  'public:reset': 'publicacion/reset.mjs',
  'collect': 'publicacion/collectUrls.mjs',
  'collect:edge': 'publicacion/collectUrls.mjs edge',
  'status:count': 'publicacion/status.mjs count',
  'status:dedup': 'publicacion/status.mjs dedup',
  'profile:create': 'publicacion/profile.mjs create',
  'profile:list': 'publicacion/profile.mjs list',
  'profile:checkout': 'publicacion/profile.mjs checkout',
  'profile:delete': 'publicacion/profile.mjs delete',
  'profile:init': 'publicacion/profile.mjs init',
  'depurator:init': 'publicacion/depurator.mjs init',
  'depurator:run': 'publicacion/depurator.mjs run',
  'depurator:reset': 'publicacion/depurator.mjs reset',
  'profile:version:save': 'scripts/profileVersions.mjs save',
  'profile:version:list': 'scripts/profileVersions.mjs list',
  'profile:version:restore': 'scripts/profileVersions.mjs restore',
  'sc': 'scripts/shortcuts/sc.mjs',
};

if (args.length === 0 || args[0] === 'help' || args[0] === '--help' || args[0] === '-h') {
  console.log('Uso: scraper <comando> [args...]\n');
  console.log('Comandos disponibles:');
  const width = Math.max(...Object.keys(commands).map(c => c.length));
  for (const name of Object.keys(commands)) {
    console.log(`  ${name.padEnd(width)}`);
  }
  process.exit(0);
}

const [command, ...rest] = args;
const target = commands[command];

if (!target) {
  console.error(`❌ Comando desconocido: "${command}"`);
  console.log('Ejecuta "scraper help" para ver los comandos disponibles.');
  process.exit(1);
}

// Dividir el target en archivo y argumentos por defecto (ej: 'index.mjs chrome')
const [file, ...defaultArgs] = target.split(' ');

// 'sc' corre en el directorio donde se invoco el comando (para -f y para los scripts del pipeline).
// El resto mantiene cwd=root para no cambiar comportamiento existente.
const isSc = command === 'sc';
const invokeCwd = process.cwd();
const result = spawnSync('node', [join(root, file), ...defaultArgs, ...rest], {
  cwd: isSc ? invokeCwd : root,
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    ...(isSc ? { SCRAPER_PROJECT_ROOT: root, SCRAPER_INVOKE_CWD: invokeCwd } : {}),
  },
});

process.exit(result.status ?? 1);