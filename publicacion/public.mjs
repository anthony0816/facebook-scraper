import { getDriver } from '../drivers/index.mjs';
import { readFileSync, existsSync } from 'fs';
import { params } from './public_params.mjs';
import { isVisited, markVisited, markVisitedOnError } from './groupTrace.mjs';
import { sleep, randomBetween, parseCliArgs, waitForElement, waitForElementToDisappear, waitForHandleToDisappear, getAllImages, goto, verifyFlags, mixArray, pasteMessage, actionNoDepurator } from './utils.mjs';
import { join } from 'path';
import { ensureActiveProfilePath } from './profileManager.mjs';
import { getDepurator } from './depurator.mjs';
import { ExecutionManager as execManager } from '../executions/executions.mjs';

const { flags, positional } = parseCliArgs(process.argv.slice(2));
verifyFlags(flags, 'single');
const depuratorName = flags.depurator ?? null;
const browserName = positional[0] || 'chrome';
const driver = getDriver(browserName);

let groupLimit = null;
if (flags['group-limit'] != null) {
  groupLimit = Number.parseInt(flags['group-limit'], 10);
  if (!Number.isFinite(groupLimit) || groupLimit < 0) {
    console.error(`❌ -group-limit inválido: "${flags['group-limit']}"`);
    process.exit(1);
  }
}

const profilePath = ensureActiveProfilePath();
const COLLECTED_FILE = join(profilePath, 'collected_groups.json');
const MESSAGE_FILE = join(profilePath, 'message.json');
const imgsDir = join(profilePath, 'imgs');

const collectedGroups = existsSync(COLLECTED_FILE)
  ? JSON.parse(readFileSync(COLLECTED_FILE, 'utf-8'))
  : [];

const message = existsSync(MESSAGE_FILE)
  ? JSON.parse(readFileSync(MESSAGE_FILE, 'utf-8')).text
  : '';

if (depuratorName) {
  console.log(`🔍 Filtrando por depurador "${depuratorName}" (solo passed === true, sin recomputar)`);
  const depurator = getDepurator(depuratorName);
  if (!depurator) actionNoDepurator(depuratorName);
}

// Mismo criterio de "ya manejado" que antes: sin error se da por publicado, y el
// error 'not_public_button_found' también se considera resuelto/no reintentable
// (otros errores, como 'no_text_editor_found', sí se vuelven a intentar).
function isHandled(url) {
  return isVisited(url, (row) => {
    if (!row.error) return true;
    if (row.error === 'not_public_button_found') return true;
    return false;
  });
}

const alreadyHandled = collectedGroups.filter(g =>
  g.approved !== false &&
  (!depuratorName || g.depuration?.depurators?.[depuratorName]?.passed === true) &&
  g.url && isHandled(g.url.trim())
);

if (alreadyHandled.length > 0) {
  console.log(`Ya publicados (${alreadyHandled.length}):`);
  alreadyHandled.forEach(g => console.log(`  ${g.url}`));
}

let pending = collectedGroups.filter(g =>
  g.approved !== false &&
  (!depuratorName || g.depuration?.depurators?.[depuratorName]?.passed === true) &&
  g.url &&
  !isHandled(g.url.trim())
);

if (groupLimit != null) {
  pending = pending.slice(0, groupLimit);
}
if (flags['randomize']) {
  pending = mixArray(pending);
}

async function postToGroup(page, url) {
  console.log(`  Navegando a: ${url}`);
  // await page.goto(url, { waitUntil: 'load', timeout: 600000 });
  await goto(page, url, params.MAX_NAVEGATION_RETRIES)
  console.log('Loaded ✅')

  const crearBtnSelectors = [
    'div[role="button"]:has-text("Escribe algo")',
    'div[role="button"]:has-text("Escribe")',
    'div[role="button"]:has-text("Write something")',
    'div[role="button"]:has-text("Write")',
    'div[role="button"]:has-text("Crear publicación")',
  ];

  let clicked = false;
  for (const sel of crearBtnSelectors) {
    const btn = await page.$(sel);
    if (btn) {
      console.log(`  Haciendo clic en botón de creación...`);
      await btn.click();
      clicked = true;
      break;
    }
  }

  if (!clicked) {
    console.log(`  ⚠️ No se encontró botón "Escribe algo", buscando otro selector...`);

    const fallbackSelectors = [
      'div[role="button"]:has-text("Crear")',
      'div[role="button"]:has-text("publicación")',
      'form[method="POST"] div[role="button"]',
    ];
    for (const sel of fallbackSelectors) {
      const btn = await page.$(sel);
      if (btn) {
        await btn.click();
        break;
      }
    }

    return { error: 'not_public_button_found' };
  }

  const lexicalEditor = await waitForElement(
    page,
    'div[role="dialog"] div[contenteditable="true"][data-lexical-editor="true"]',
    params.MAX_TEXT_EDITOR_FINDER_SECONDS_AWAIT
  );
  if (!lexicalEditor) {
    console.log(`  ❌ No se pudo encontrar el editor de texto`);
    return {error : 'no_text_editor_found'};
  }

  const dialogHandle = (await lexicalEditor.evaluateHandle(
    el => el.closest('div[role="dialog"]')
  )).asElement();

  console.log(`  Escribiendo mensaje...`);
  await pasteMessage(page, lexicalEditor, message);

  const textContent = await page.evaluate(() => {
    const spans = document.querySelectorAll('span[data-lexical-text="true"]');
    return Array.from(spans).map(s => s.textContent).join('');
  });
  console.log(`  Texto detectado: "${textContent.substring(0, 50)}..."`);

  const images = getAllImages(imgsDir);
  if (images.length > 0) {
    console.log(`  Subiendo ${images.length} imágenes...`);

    const photoBtnSelectors = [
      'div[aria-label="Foto/video"]',
      'div[aria-label="Photo/video"]',
      'div[role="button"]:has-text("Foto")',
      'div[role="button"]:has-text("Photo")',
      'div[aria-label="Añade a tu publicación"] div[role="button"]',
      'div[aria-label="Add to your post"] div[role="button"]',
      'div[role="button"]:has-text("video")',
    ];

    let uploaded = false;
    for (const sel of photoBtnSelectors) {
      const btn = await page.$(sel);
      if (btn) {
        console.log(`  Haciendo clic en botón de foto...`);
        const [fileChooser] = await Promise.all([
          page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null),
          btn.click(),
        ]);
        await sleep(2000);

        if (fileChooser) {
          await fileChooser.setFiles(images);
          console.log(`  ${images.length} imágenes seleccionadas, esperando subida...`);
          await sleep(params.WAIT_FOR_IMAGES_UPLOAD);
          uploaded = true;
        }
        if (uploaded) break;
      }
    }

    if (!uploaded) {
      const modalFileInput = await page.$('div[role="dialog"] input[type="file"]');
      if (modalFileInput) {
        await modalFileInput.setInputFiles(images);
        console.log(`  ${images.length} imágenes subidas por input directo, esperando...`);
        await sleep(params.WAIT_FOR_IMAGES_UPLOAD);
        uploaded = true;
      }
    }

    if (!uploaded) {
      console.log(`  ⚠️ No se pudieron subir las imágenes`);
    }
  } else {
    console.log(`  ⚠️ No hay imágenes en la carpeta imgs/`);
  }

  const postBtnSelectors = [
    'div[role="dialog"] div[aria-label="Publicar"]',
    'div[role="dialog"] div[aria-label="Post"]',
    'div[aria-label="Publicar"]',
    'div[aria-label="Post"]',
    'div[role="button"]:has-text("Publicar")',
    'div[role="button"]:has-text("Post")',
    'div[role="button"]:has-text("Compartir")',
    'button:has-text("Publicar")',
    'button:has-text("Post")',
  ];

  let posted = false;
  for (const sel of postBtnSelectors) {
    const btn = await page.$(sel);
    if (btn && await btn.isVisible()) {
      await btn.click();
      console.log(`  ✅ Publicado en: ${url}`);
      posted = true;
      break;
    }
  }

  if (!posted) {
    console.log(`  ⚠️ No se encontró botón de publicar`);
    return {error  : 'not_public_button_found'};
  }

  console.log(`  Esperando a que se cierre el modal de publicación...`);
  const modalClosed = dialogHandle
    ? await waitForHandleToDisappear(dialogHandle, params.MAX_MODAL_CLOSE_SECONDS_AWAIT)
    : await waitForElementToDisappear(page, 'div[role="dialog"]', params.MAX_MODAL_CLOSE_SECONDS_AWAIT);
  if (!modalClosed) {
    console.log(`  ⚠️ El modal no se cerró en el tiempo esperado, continuando de todas formas`);
  }

  return { success: true };
}

export async function main(args) {
  const { browserName, driver, collectedGroups, pendingGroups, flags, params } = args;

  const allGroups = collectedGroups;
  const targetGroups = pendingGroups;

  const executionParams = {
    ...args,
    publishedGroups: null,
    state: null,
    execMode: 'single',
    error: null,
  };

  try {
    console.log(`[1/3] Lanzando ${browserName}...`);
    const context = await driver.launch();
    const page = await context.newPage();

    const allPublishedGroups = [];
    console.log(`[2/3] Grupos a publicar: ${targetGroups.length}${groupLimit != null ? ` (limite: ${groupLimit})` : ''}`);

    for (let i = 0; i < targetGroups.length; i++) {
      const group = targetGroups[i];
      const url = group.url && group.url.trim();

      console.log(`\n--- Grupo ${i + 1}/${targetGroups.length} ---`);
      const { success, error } = await postToGroup(page, url);

      if (success) {
        markVisited(url);
        allPublishedGroups.push(group);
      }
      if (error) {
        if (error == 'not_public_button_found') markVisitedOnError(url, error);
        if (error == 'no_text_editor_found') markVisitedOnError(url, error);
      }

      if (i < targetGroups.length - 1) {
        const delay = randomBetween(params.POST_INTERVAL_MIN, params.POST_INTERVAL_MAX);
        console.log(`  Esperando ${(delay / 1000).toFixed(0)}s antes del proximo grupo...`);
        await sleep(delay);
      }
    }

    executionParams.publishedGroups = allPublishedGroups;
    executionParams.state = 'success';

    return { executionParams, status: 'success' };
  } catch (err) {
    executionParams.state = 'error';
    return { executionParams, status: 'error', error: err.message || err };
  }
}

async function resolveSuccessExec(executionParams) {
  await execManager.createExecution(executionParams);

  if (flags['exit-after-finish']) {
    console.log(`\n[3/3] Finalizado, saliendo... (exit-after-finish)`);
    process.exit(0);
  }

  console.log(`\n[3/3] Finalizado. El navegador queda abierto.`);
}

async function resolveErrorExec(executionParams, error) {
  await execManager.createExecution({ ...executionParams, error });
  console.error('Error:', error);
  process.exit(1);
}

async function exec(argsForExecution) {
  const { executionParams, status, error } = await main(argsForExecution);
  if (status == 'success') await resolveSuccessExec(executionParams);
  if (status == 'error') await resolveErrorExec(executionParams, error);
}

const argsForExecution = {
  browserName,
  driver,
  collectedGroups,
  pendingGroups: pending,
  flags,
  params,
};

exec(argsForExecution);
