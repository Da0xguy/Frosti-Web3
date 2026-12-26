import fs from 'fs';
import path from 'path';
import { transform } from 'lightningcss';
import type { Plugin } from 'vite';

/** Loads the plain stylesheet only where the normal one would come out broken. */
const LOADER = (href: string) =>
  `<script>(function(){var s=window.CSS&&CSS.supports;if(!(window.CSSLayerBlockRule&&s&&s('color','oklch(0 0 0)')&&s('translate','1px')&&s('height','1svh')&&s('overflow','clip')))document.write('<link rel="stylesheet" href="${href}">')})()</script>`;

/** Drops `:where()` wrappers around a single selector, which older browsers reject whole rules for. */
function unwrapWhere(css: string): string {
  let out = '';
  for (let i = 0; i < css.length; ) {
    if (!css.startsWith(':where(', i)) {
      out += css[i++];
      continue;
    }
    let depth = 1;
    let list = false;
    let end = i + 7;
    for (; end < css.length && depth; end++) {
      if (css[end] === '(') depth++;
      else if (css[end] === ')') depth--;
      else if (css[end] === ',' && depth === 1) list = true;
    }
    out += list ? css.slice(i, end) : css.slice(i + 7, end - 1);
    i = end;
  }
  return out;
}

/** Takes rules out of their `@layer` blocks, keeping their order. */
function unwrapLayers(css: string): string {
  let out = '';
  let quote = '';
  const blocks: boolean[] = [];
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote || c === '\\') {
      out += c;
      if (c === '\\') out += css[++i] ?? '';
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    const layer = c === '@' && /^@layer\b[^{};]*[{;]/.exec(css.slice(i, i + 300));
    if (layer) {
      if (layer[0].endsWith('{')) blocks.push(true);
      i += layer[0].length - 1;
      continue;
    }
    if (c === '{') blocks.push(false);
    if (c === '}' && blocks.pop()) continue;
    out += c;
  }
  return out;
}

export function toLegacyCss(source: string): string {
  // Tailwind only sets its defaults in browsers it knows about; here they always apply
  const open = source.replace(/@supports \(+-webkit-hyphens:\s*none\)[^{]*\{/g, '@supports (display:block){');
  const lowered = transform({
    filename: 'legacy.css',
    code: Buffer.from(unwrapLayers(open)),
    minify: true,
    targets: { chrome: 80 << 16, safari: 14 << 16, ios_saf: 14 << 16, firefox: 78 << 16, samsung: 13 << 16 },
  }).code.toString();
  return unwrapWhere(lowered)
    .replace(/([{;])([a-z-]+):([^;{}]*\d[sd]vh[^;{}]*)/g, (_, at, prop, value) => `${at}${prop}:${value.replace(/(\d)[sd]vh/g, '$1vh')};${prop}:${value}`)
    .replace(/([{;])(overflow(?:-[xy])?):clip/g, '$1$2:hidden;$2:clip')
    .replace(/([{;])translate:([^;{}]+)/g, (all, at, value) => {
      const [x, y = '0'] = value.match(/(?:[^\s()]|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
      return x && x !== 'none' ? `${at}transform:translate(${x},${y})` : all;
    });
}

/** Adds a second stylesheet for phones and browsers from before 2023. */
export function legacyCss(): Plugin {
  let dir = 'dist';
  return {
    name: 'legacy-css',
    apply: 'build',
    configResolved(config) {
      dir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle: {
      sequential: true,
      handler() {
        const page = path.join(dir, 'index.html');
        const html = fs.readFileSync(page, 'utf8');
        const href = html.match(/href="(\/assets\/[^"]+\.css)"/)?.[1];
        if (!href) throw new Error('legacy-css: no stylesheet in index.html');
        const target = href.replace(/\.css$/, '-legacy.css');
        fs.writeFileSync(path.join(dir, target), toLegacyCss(fs.readFileSync(path.join(dir, href), 'utf8')));
        fs.writeFileSync(page, html.replace('</head>', `  ${LOADER(target)}\n  </head>`));
      },
    },
  };
}
