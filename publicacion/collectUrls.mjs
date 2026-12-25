import { getDriver } from '../drivers/index.mjs';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { ensureActiveProfilePath } from './profileManager.mjs';
import {goto} from './utils.mjs'
import { params } from './public_params.mjs';

const browserName = process.argv[2] || 'chrome';
const driver = getDriver(browserName);

const OUTPUT_FILE = join(ensureActiveProfilePath(), 'collected_groups.json');

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function extractUrls(page) {
  return page.evaluate(() => {
    const container = document.querySelector('div.x14nfmen');
    let root = document.body;
    if (container && container.querySelector('a[href*="/groups/"]')) {
      root = container;
    }
    const links = root.querySelectorAll('a[href*="/groups/"]');
    const groups = new Map();

    function getGroupId(href) {
      try {
        const url = new URL(href, location.origin);
        const match = url.pathname.match(/^\/groups\/(\d+)\/?$/);
        if (!match) return null;
        const p = url.searchParams;
        if (
          p.has('notif_id') ||
          p.has('notif_t') ||
          p.has('comment_id') ||
          p.has('post_id') ||
          p.get('ref') === 'notif'
        ) return null;
        return match[1];
      } catch {
        return null;
      }
    }

    function getNameFromLink(link) {
      const clone = link.cloneNode(true);
      clone.querySelectorAll('div.xzpqnlu, .xzpqnlu').forEach(el => el.remove());
      const raw = clone.textContent.replace(/\s+/g, ' ').trim();
      return raw.replace(/^No leída\s*/i, '').replace(/Activo por última vez.*/i, '').trim();
    }

    for (const link of links) {
      const href = link.getAttribute('href');
      if (!href) continue;
      const id = getGroupId(href);
      if (!id) continue;

      const full = `https://www.facebook.com/groups/${id}`;
      const text = getNameFromLink(link);

      if (text && !/^\d+$/.test(text)) {
        const existing = groups.get(full);
        if (!existing || /^\d+$/.test(existing)) {
          groups.set(full, text);
        }
      } else if (!groups.has(full)) {
        groups.set(full, id);
      }
    }

    for (const [url, name] of groups) {
      if (/^\d+$/.test(name)) {
        const id = url.split('/groups/')[1];
        const linksForGroup = Array.from(root.querySelectorAll('a[href*="/groups/"]'))
          .filter(a => getGroupId(a.getAttribute('href') || '') === id);
        for (const link of linksForGroup) {
          const card = link.closest('div.x9f619, div[role="article"]');
          if (!card) continue;
          const nameSpan = card.querySelector('span.x193iq5w span.x193iq5w, [role="heading"]');
          if (nameSpan) {
            const clone = nameSpan.cloneNode(true);
            clone.querySelectorAll('.xzpqnlu').forEach(el => el.remove());
            const t = clone.textContent.replace(/\s+/g, ' ').trim().replace(/Activo por última vez.*/i, '').trim();
            if (t) {
              groups.set(url, t);
              break;
            }
          }
        }
      }
    }

    return Array.from(groups.entries()).map(([url, name]) => ({ url, name }));
  });
}

async function main() {
  console.log(`[1/4] Lanzando ${browserName}...`);
  const context = await driver.launch();

  console.log('[2/4] Navegando a grupos...');
  const page = await context.newPage();
  await goto(page,'https://www.facebook.com/groups/feed/#',params.MAX_NAVEGATION_RETRIES);
  await sleep(5000);

  console.log('[3/4] Haciendo scroll infinito...');
  const container = await page.$('div.x14nfmen');
  if (!container) {
    console.log('⚠️ No se encontró el contenedor de scroll. Extrayendo sin scroll...');
  } else {
    let prevCount = 0;
    let stalls = 0;

    while (stalls < 3) {
      await page.evaluate(el => { el.scrollTop = el.scrollHeight; }, container);
      await sleep(3000);

      const current = (await extractUrls(page)).length;
      if (current === prevCount) stalls++;
      else stalls = 0;

      if (current !== prevCount) {
        console.log(`  ${current} grupos encontrados...`);
      }
      prevCount = current;
    }
  }

  console.log(`[4/4] Recolectando URLs finales...`);
  const urls = await extractUrls(page);

  writeFileSync(OUTPUT_FILE, JSON.stringify(urls, null, 2), 'utf-8');
  console.log(`✅ ${urls.length} grupos guardados en collected_groups.json`);
}

main().catch(err => {
  console.error('❌ Error:', err.message || err);
  process.exit(1);
});
