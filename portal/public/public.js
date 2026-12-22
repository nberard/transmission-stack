// Page of a public link (/p/<token>): download a file, or the files of a folder, without an account.
'use strict';

const $ = (sel) => document.querySelector(sel);
const token = location.pathname.split('/')[2];

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const UNITS = ['o', 'Ko', 'Mo', 'Go', 'To'];
function size(n) {
  if (n == null) return '';
  let i = 0;
  while (n >= 1024 && i < UNITS.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1).replace('.', ',')} ${UNITS[i]}`;
}
const date = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
const ICONS = { video: '🎬', audio: '🎵', image: '🖼️', archive: '📦', other: '📄' };
const KIND = {
  video: /\.(mp4|m4v|mkv|webm|avi|mov|wmv|ts|m2ts|flv|mpg|mpeg)$/i, audio: /\.(mp3|flac|m4a|ogg|opus|wav|aac|wma)$/i,
  image: /\.(jpe?g|png|gif|webp)$/i, archive: /\.(zip|rar|7z|tar|gz|iso)$/i,
};
const kindOf = (name) => Object.keys(KIND).find((k) => KIND[k].test(name)) || 'other';
// What a browser reads by itself (no conversion for public links: that costs the server too much)
const browserPlays = (name) => /\.(mp4|m4v|webm|mp3|m4a|ogg|opus|flac|wav)$/i.test(name);
const fileUrl = (rel) => `/p/${token}/f/${encodePath(rel)}`;

function preview(name, url) {
  const box = $('#preview');
  const isAudio = kindOf(name) === 'audio';
  const media = h(isAudio ? 'audio' : 'video', { controls: true, autoplay: true, preload: 'metadata', src: `${url}?inline=1`, class: 'public-media' });
  media.addEventListener('error', () => box.replaceChildren(h('p', { class: 'muted' }, 'Ton navigateur ne sait pas lire ce fichier : télécharge-le, ou ouvre le lien dans VLC.')));
  box.replaceChildren(h('p', { class: 'small muted' }, name), media);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function fileActions(name, url) {
  return [
    h('a', { class: 'btn primary', href: url, download: name }, '↓ Télécharger'),
    browserPlays(name) ? h('button', { class: 'btn secondary', type: 'button', onclick: () => preview(name, url) }, '▶ Lire') : null,
  ];
}

async function load() {
  const rel = decodeURIComponent(location.hash.slice(1));
  let data;
  try {
    const res = await fetch(`/api/p/${encodeURIComponent(token)}${rel ? `?path=${encodeURIComponent(rel)}` : ''}`);
    data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  } catch (err) {
    document.title = 'Lien indisponible';
    $('#title').textContent = 'Lien indisponible';
    $('#info').textContent = err.message;
    $('#crumbs').hidden = true;
    $('#list').replaceChildren();
    return;
  }
  document.title = data.name;
  $('#title').textContent = data.name;
  const until = data.expires ? `jusqu'au ${date(data.expires)}` : 'sans date de fin';
  $('#info').textContent = `Partagé par ${data.by} · lien valable ${until}${data.type === 'file' ? ` · ${size(data.size)}` : ''}`;

  if (data.type === 'file') {
    $('#actions').replaceChildren(...fileActions(data.name, fileUrl(data.name)).filter(Boolean));
    return;
  }

  // Folder: breadcrumbs from the hash (#sub/folder), then its files
  const parts = data.path ? data.path.split('/') : [];
  $('#crumbs').hidden = !parts.length;
  $('#crumbs').replaceChildren(
    h('a', { href: '#' }, data.name),
    ...parts.flatMap((part, i) => [' / ', h('a', { href: `#${encodePath(parts.slice(0, i + 1).join('/'))}` }, part)]),
  );
  if (!data.entries.length) {
    $('#list').replaceChildren(h('p', { class: 'empty' }, 'Dossier vide'));
    return;
  }
  $('#list').replaceChildren(...data.entries.map((e) => {
    const path = data.path ? `${data.path}/${e.name}` : e.name;
    const url = fileUrl(path);
    const nameEl = e.type === 'dir' ? h('a', { href: `#${encodePath(path)}` }, e.name) : h('a', { href: url, download: e.name }, e.name);
    const actions = e.type === 'dir' ? [] : [
      browserPlays(e.name) ? h('button', { class: 'btn secondary small', type: 'button', onclick: () => preview(e.name, url) }, '▶ Lire') : null,
      h('a', { class: 'btn secondary small', href: url, download: e.name, title: 'Télécharger' }, '↓'),
    ];
    return h('div', { class: 'item file-row' },
      h('span', { class: 'icon' }, e.type === 'dir' ? '📁' : ICONS[kindOf(e.name)]),
      h('span', { class: 'name' }, nameEl, h('div', { class: 'muted small' }, e.size != null ? size(e.size) : '')),
      h('span', { class: 'item-actions' }, actions),
    );
  }));
}

window.addEventListener('hashchange', load);
load();
