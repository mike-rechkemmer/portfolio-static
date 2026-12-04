import { load } from './.migration/node_modules/cheerio/dist/esm/index.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { posix } from 'node:path';

const origin = 'https://mikerechkemmer.com';
const routes = ['/', '/myfgcu/', '/the-water-school-redesign/'];
const assets = new Map();
const missing = [];
const pageNames = {};
const assetPattern = /\.(?:css|js|mjs|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|mp4|webm|mov|pdf)(?:$|[?#])/i;
const relative = (from, to) => posix.relative(posix.dirname(from), to);
const pagePath = pathname => `site${pathname}index.html`;

function rewrite(raw, base, destination, forceAsset = false) {
  if (!raw || /^(?:#|data:|blob:|mailto:|tel:|javascript:)/i.test(raw)) return raw;
  let url;
  try { url = new URL(raw, base); } catch { return raw; }
  if (!['https:', 'http:'].includes(url.protocol)) return raw;
  const own = url.hostname.replace(/^www\./, '') === 'mikerechkemmer.com';
  if (own && routes.includes(url.pathname) && !forceAsset) {
    return relative(destination, pagePath(url.pathname)) + url.search + url.hash;
  }
  if (!(own && (forceAsset || assetPattern.test(url.href))) &&
      !/^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)) return raw;
  const target = own
    ? `site/${decodeURI(url.pathname.slice(1))}`
    : `site/assets/${url.hostname}/${Buffer.from(url.pathname + url.search).toString('base64url')}${url.hostname === 'fonts.googleapis.com' ? '.css' : posix.extname(url.pathname)}`;
  if (!assets.has(target)) assets.set(target, url.href.split('#')[0]);
  return relative(destination, target) + url.hash;
}

function cssUrls(css, base, destination) {
  return css.replace(/url\(\s*(?:(["'])(.*?)\1|([^)"']*))\s*\)/gi,
    (match, quote, quoted, bare) => {
      const raw = (quoted ?? bare).trim();
      const local = rewrite(raw, base, destination, true);
      return local === raw ? match : `url("${local}")`;
    });
}

async function fetchFile(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36' },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const home = load(await readFile('source-home.tmp', 'utf8'));
const visited = new Set();
let next = home('[data-vp-next-page-url]').first().attr('data-vp-next-page-url');
while (next && !visited.has(next) && visited.size < 30) {
  visited.add(next);
  try {
    const paginated = load(await fetchFile(next));
    const cards = paginated('.vp-portfolio__items').first().children('.vp-portfolio__item-wrap');
    if (!cards.length) break;
    for (const card of cards) home('.vp-portfolio__items').first().append(paginated.html(card));
    next = paginated('[data-vp-next-page-url]').first().attr('data-vp-next-page-url');
  } catch (error) { missing.push([next, error.message]); break; }
}
home('.vp-portfolio__pagination-wrap').remove();
home('.vp-portfolio').removeAttr('data-vp-next-page-url data-vp-pagination');
home('.vp-portfolio__item-wrap a[href]').each((_, el) => {
  const url = new URL(home(el).attr('href'), origin);
  if (url.origin === origin && /^\/[a-z0-9-]+\/$/i.test(url.pathname) && !routes.includes(url.pathname)) routes.push(url.pathname);
});

for (const route of routes) {
  const url = origin + route;
  const destination = pagePath(route);
  let original;
  try { original = route === '/' ? Buffer.from(home.html()) : await fetchFile(url); }
  catch (error) { missing.push([url, error.message]); continue; }
  const $ = load(original.toString('utf8'));
  $('script').each((_, element) => {
    const item = $(element);
    const id = item.attr('id') ?? '';
    const source = item.attr('src') ?? '';
    if (/gtm\.start|google-analytics|googletagmanager|monsterinsights/i.test(item.html() ?? '') ||
        /google-analytics|googletagmanager|gtag/i.test(source) ||
        /^(woocommerce|wc-order|ce4wp|contact-form-7|own-shop-quick-view|sourcebuster|wp-emoji)/.test(id) ||
        item.attr('type') === 'speculationrules' ||
        (item.attr('type') === 'module' && !source && /emoji/i.test(item.html() ?? ''))) item.remove();
  });
  $('iframe[src*="googletagmanager"], link[rel="https://api.w.org/"], link[rel="EditURI"], link[rel="shortlink"], link[type="application/json"], link[rel="dns-prefetch"], link[rel="preconnect"], link[type*="oembed"]').remove();
  $('style, [style]').each((_, element) => {
    const item = $(element);
    if (element.name === 'style') item.html(cssUrls(item.html() ?? '', url, destination));
    if (item.attr('style')) item.attr('style', cssUrls(item.attr('style'), url, destination));
  });
  $('[data-settings]').each((_, element) => {
    const item = $(element);
    try {
      const settings = JSON.parse(item.attr('data-settings'));
      if (typeof settings.background_video_link === 'string') {
        const local = rewrite(settings.background_video_link, url, destination);
        settings.background_video_link = local;
        item.find('video').first().attr({ src: local, preload: 'metadata' });
        item.attr('data-settings', JSON.stringify(settings));
      }
    } catch { /* Preserve settings that are not JSON. */ }
  });
  $('*').each((_, element) => {
    const item = $(element);
    for (const attr of ['src', 'href', 'poster', 'data-src', 'data-lazy-src', 'data-background-image', 'data-large_image']) {
      const value = item.attr(attr);
      if (!value || (element.name === 'link' && /canonical|profile/.test(item.attr('rel') ?? ''))) continue;
      if (element.name === 'a' && item.is('[data-cfemail]')) continue;
      if (value.startsWith('/cdn-cgi/l/email-protection')) {
        const hex = value.split('#')[1];
        if (hex && /^[a-f\d]+$/i.test(hex)) {
          const mask = Number.parseInt(hex.slice(0, 2), 16);
          const email = hex.slice(2).match(/../g)?.map(pair => String.fromCharCode(Number.parseInt(pair, 16) ^ mask)).join('');
          if (email?.includes('@')) item.attr(attr, `mailto:${email}`);
        }
        continue;
      }
      item.attr(attr, rewrite(value, url, destination,
        element.name === 'script' && attr === 'src' || element.name === 'link' && /stylesheet|icon|preload/.test(item.attr('rel') ?? '')));
    }
    for (const attr of ['srcset', 'data-srcset', 'data-lazy-srcset']) {
      const value = item.attr(attr);
      if (!value || value.startsWith('data:')) continue;
      item.attr(attr, value.split(',').map(entry => {
        const [src, ...descriptor] = entry.trim().split(/\s+/);
        return [rewrite(src, url, destination), ...descriptor].join(' ');
      }).join(', '));
    }
  });
  $('script[src*="email-decode"]').remove();
  $('head').append(`<link rel="stylesheet" href="${relative(destination, 'site/assets/static.css')}">`);
  $('body').prepend(`<script src="${relative(destination, 'site/assets/static.js')}" defer></script>`);
  await mkdir(posix.dirname(destination), { recursive: true });
  await writeFile(destination, $.html());
  pageNames[destination.slice(5)] = $('title').text().replace(/\s+-\s+Mike Rechkemmer\s*$/, '') || route;
}
await writeFile('editor-pages.json', JSON.stringify(pageNames, null, 2) + '\n');

const completed = new Set();
while (true) {
  const batch = [...assets].filter(([target]) => !completed.has(target)).slice(0, 12);
  if (!batch.length) break;
  await Promise.all(batch.map(async ([target, url]) => {
    completed.add(target);
    if (url.includes('email-decode')) return;
    try {
      let bytes = await fetchFile(url);
      if (target.endsWith('.css')) bytes = cssUrls(bytes.toString('utf8'), url, target);
      await mkdir(posix.dirname(target), { recursive: true });
      await writeFile(target, bytes);
    } catch (error) { missing.push([url, error.message]); }
  }));
}
console.log(`Processed ${completed.size} asset URLs`);
console.log(JSON.stringify(missing, null, 2));
