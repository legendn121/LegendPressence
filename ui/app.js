'use strict';
const $ = s => document.querySelector(s);
const ART = ['minecraft', 'poetry', 'gaming', 'music', 'watching', 'live', 'studying', 'coding', 'legend'];
const TYPES = [[0, 'Playing'], [2, 'Listening to'], [3, 'Watching'], [5, 'Competing in']];
let S = null, sel = null, page = 'profile', saveT = null;

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
}
const api = (p, b) => fetch(p, b === undefined ? {} : { method: 'POST', headers: { 'X-DStatus': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); };
const prof = () => S.store.profiles.find(p => p.id === sel);
const SAMPLE = { instance: 'My instance', version: '1.21.11', loader: 'Fabric', pack: '' };
const gameNow = () => S.game || SAMPLE;
const prismIconSrc = () => (S.game && S.game.icon) || Logos.prismIcon('grass');
const artSrc = v => {
  v = (v || '').trim(); if (!v) return '';
  if (/^https:\/\//i.test(v)) return v;
  if (v.toLowerCase() === 'prism:icon') return prismIconSrc();
  return ART.includes(v.toLowerCase()) ? `art/${v.toLowerCase()}.png` : '';
};
const iconSrc = p => artSrc(p.icon) || artSrc(p.largeImage) || 'art/legend.png';
// {instance}, {version}, {loader} and {pack} are filled in while a Prism instance runs.
const fillText = t => !t || t.indexOf('{') < 0 ? t || '' : t.replace(/\{(instance|version|loader|pack)\}/g, (_, k) => gameNow()[k] || '').replace(/\s+/g, ' ').trim();
const picName = v => { v = (v || '').trim(); if (!v) return 'No picture'; if (v.toLowerCase() === 'prism:icon') return 'Instance icon from Prism'; const l = Logos.byUrl(v); if (l) return l.name; if (ART.includes(v.toLowerCase())) return 'Built-in: ' + v.toLowerCase(); return /^https:/i.test(v) ? 'Your link' : 'Art Assets: ' + v; };

function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    const r = await api('/api/save', S.store);
    if (r.ok) { S.connected = r.state.connected; } else toast('Could not save');
  }, 500);
}

let themed = false;
function setState(st) {
  S = st;
  if (!themed) { themed = true; Themes.init(() => S.store.theme, t => { S.store.theme = t; save(); }); } if (!sel || !prof()) sel = S.active || S.store.lastActive || (S.store.profiles[0] || {}).id; render(); }

function render() {
  $('#ver').textContent = 'Version ' + S.version;
  // profile dock
  $('#profiles').replaceChildren(...S.store.profiles.map((p, i) => h('button', {
    class: 'tile' + (p.id === sel && page === 'profile' ? ' sel' : ''), role: 'listitem', title: p.name || 'Untitled', style: '--i:' + i,
    'aria-current': p.id === sel && page === 'profile' ? 'true' : null, 'data-id': p.id,
    onclick: e => { const t = e.currentTarget; sel = p.id; page = 'profile'; render(); popTile(p.id); }
  }, h('span', { class: 'ic' }, h('img', { src: iconSrc(p), alt: '', loading: 'lazy' }), p.id === S.active ? h('span', { class: 'live', title: 'On Discord now' }) : null),
    h('span', { class: 'nm', text: p.name || 'Untitled' }))));
  $('#settingsBtn').classList.toggle('sel', page === 'settings');
  // top
  const pill = $('#pill'), on = !!S.active;
  pill.className = 'pill' + (on ? (S.connected ? ' on' : ' off') : '');
  const ap = S.store.profiles.find(p => p.id === S.active);
  $('#pillText').textContent = on ? (S.connected ? `Showing "${ap ? ap.name : ''}"` + (S.user ? ` as ${S.user}` : '') : 'Reconnecting to Discord…') : 'Not showing';
  $('#stop').hidden = !on;
  $('#go').textContent = on && S.active === sel ? 'Update on Discord' : 'Show on Discord';
  $('#go').hidden = page !== 'profile';
  const err = $('#err'); err.hidden = !S.error; err.textContent = S.error || '';
  // editor
  $('#editor').replaceChildren(page === 'settings' ? settingsPage() : profilePage());
  preview();
}

function field(p, key, label, ph, max) {
  const inp = h('input', { id: 'f-' + key, value: p[key] || '', placeholder: ph || '', maxlength: max || 128, oninput: e => { p[key] = e.target.value; cnt.textContent = e.target.value.length + '/' + (max || 128); save(); preview(); } });
  const cnt = h('span', { class: 'count', text: (p[key] || '').length + '/' + (max || 128) });
  return h('div', {}, h('label', { for: 'f-' + key }, label, cnt), inp);
}
function seg(opts, val, onpick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label || null }, opts.map(([v, t]) => h('button', { class: v === val ? 'on' : null, 'aria-pressed': v === val ? 'true' : 'false', onclick: () => onpick(v) }, t)));
}
function num(p, key, label, max) {
  return h('div', {}, h('label', { for: 'f-' + key, text: label }),
    h('input', { id: 'f-' + key, type: 'number', min: 0, max, value: p[key] || '', inputmode: 'numeric', oninput: e => { const n = parseInt(e.target.value, 10); p[key] = n > 0 ? Math.min(n, max) : 0; save(); preview(); } }));
}
function timerBox(p) {
  if (!p.timer) return null;
  const mode = p.timerMode || '';
  return h('div', { class: 'timer-opts' },
    h('div', { class: 'row one' }, seg([['', 'Time since I started'], ['clock', "Today's time"], ['end', 'Count down to']], mode, v => { p.timerMode = v; save(); render(); }, 'Timer')),
    mode === 'end' ? h('div', { class: 'row one' }, h('div', {}, h('label', { for: 'f-end', text: 'Count down to (your time)' }),
      h('input', { id: 'f-end', type: 'time', value: p.timerEnd || '', oninput: e => { p.timerEnd = e.target.value; save(); preview(); } }))) : null,
    mode === 'clock' ? h('p', { class: 'note', text: "Shows how far into the day it is where you are, like a clock that started at midnight." }) : null);
}
function toggle(text, checked, onchange) {
  return h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), h('span', { class: 'sw' }), text);
}

function picRow(p, key, label) {
  const v = p[key] || '';
  const src = artSrc(v);
  const btns = [h('button', { onclick: () => openLib(p, key) }, 'Choose a picture')];
  if (p.launcher === 'prism:game') btns.push(h('button', { class: 'ghost', onclick: () => { p[key] = 'prism:icon'; save(); render(); } }, 'Use the instance icon'));
  if (v) btns.push(h('button', { class: 'ghost', onclick: () => { p[key] = ''; save(); render(); } }, 'Remove'));
  return h('div', {}, h('label', { text: label }),
    h('div', { class: 'pic-row' },
      h('div', { class: 'pic-now' }, src ? h('img', { src, alt: picName(v) }) : h('span', { class: 'none', text: 'None' })),
      h('div', { class: 'pic-info' }, h('b', { text: picName(v) }), h('div', { class: 'btns' }, btns))));
}

function profilePage() {
  const p = prof();
  if (!p) return h('div', { class: 'page' }, h('p', { text: 'Make a profile to get started.' }));
  const iconBtn = h('button', { class: 'pick', title: 'Change the profile icon', onclick: () => openLib(p, 'icon') }, h('img', { src: iconSrc(p), alt: 'Profile icon' }));
  const name = h('input', { value: p.name, maxlength: 40, 'aria-label': 'Profile name', oninput: e => { p.name = e.target.value; save(); const t = document.querySelector(`#profiles .tile[data-id="${p.id}"] .nm`); if (t) t.textContent = p.name; } });
  return h('div', { class: 'page' },
    h('div', { class: 'titlebar' }, iconBtn, name),
    h('div', { class: 'box' }, h('h3', { text: 'What people see' }), h('p', { class: 'sub', text: 'The word in front comes from Discord, which only allows these four.' }),
      h('div', { class: 'row one' }, seg(TYPES, p.type, v => { p.type = v; save(); render(); })),
      h('div', { class: 'row' }, field(p, 'details', 'Description', 'Writing poetry'), field(p, 'state', 'Second line', 'Symphonic Poems')),
      h('label', { text: 'Name in the member list' }),
      h('div', { class: 'row one' }, seg([[2, 'Description'], [1, 'Second line'], [0, 'App name']], p.show, v => { p.show = v; save(); render(); })),
      toggle('Show a timer', p.timer, v => { p.timer = v; save(); render(); }), timerBox(p)),
    h('div', { class: 'box' }, h('h3', { text: 'Party size (optional)' }), h('p', { class: 'sub', text: 'Shows something like "(2 of 4)" after the second line. Leave both empty to hide it.' }),
      h('div', { class: 'row' }, num(p, 'partySize', 'People in the party', 999), num(p, 'partyMax', 'Out of', 999))),
    h('div', { class: 'box' }, h('h3', { text: 'Pictures' }), h('p', { class: 'sub', text: 'Pick a logo from the library, or paste a picture name from your Art Assets or an https link.' }),
      picRow(p, 'largeImage', 'Big picture'),
      h('div', { class: 'row' }, field(p, 'largeImage', 'Or a picture name or link', 'https://…', 256), field(p, 'largeText', 'Hover text', 'Minecraft')),
      picRow(p, 'smallImage', 'Small badge'),
      h('div', { class: 'row' }, field(p, 'smallImage', 'Or a picture name or link', '', 256), field(p, 'smallText', 'Hover text', ''))),
    h('div', { class: 'box' }, h('h3', { text: 'Buttons' }), h('p', { class: 'sub', text: 'Up to two. Each one opens its link when someone clicks it.' }),
      h('div', { class: 'row' }, field(p, 'button1', 'Button 1 text', 'Watch my stream', 32), field(p, 'button1Url', 'Button 1 link', 'https://', 512)),
      h('div', { class: 'row' }, field(p, 'button2', 'Button 2 text', '', 32), field(p, 'button2Url', 'Button 2 link', 'https://', 512)),
      h('p', { class: 'note', text: 'Discord hides your own buttons from you, so they never show on your side. Your friends can see and click them. To test a link, click the button in the preview.' })),
    h('div', { class: 'box' }, h('h3', { text: 'Clickable text (optional)' }), h('p', { class: 'sub', text: 'Make the description, the second line or the big picture open a link when someone clicks it.' }),
      h('div', { class: 'row' }, field(p, 'detailsUrl', 'Description link', 'https://', 256), field(p, 'stateUrl', 'Second line link', 'https://', 256)),
      h('div', { class: 'row one' }, field(p, 'largeUrl', 'Big picture link', 'https://', 256))),
    autoBox(p),
    h('div', { class: 'box' }, h('h3', { text: 'Different Discord app (optional)' }), h('p', { class: 'sub', text: 'Leave empty to use the Application ID from Settings. Use another one if you want this profile to show a different app name.' }),
      h('div', { class: 'row one' }, field(p, 'appId', 'Application ID for this profile', 'Uses the one in Settings', 20))),
    h('div', { class: 'foot' },
      h('button', { class: 'ghost', onclick: shareProfile }, 'Copy share code'),
      h('button', { class: 'ghost', onclick: duplicate }, 'Duplicate'),
      h('button', { class: 'ghost danger', onclick: remove }, 'Delete profile')));
}

function autoBox(p) {
  const mode = !p.launcher ? '' : p.launcher === 'prism:game' ? 'prism' : 'exe';
  const pick = m => {
    if (m === mode) return;
    p.launcher = m === 'prism' ? 'prism:game' : m === 'exe' ? (p._exe || 'prismlauncher.exe') : '';
    if (m === 'prism' && !p.details) p.details = '{instance}';
    save(); render();
  };
  return h('div', { class: 'box' }, h('h3', { text: 'Switch on by itself (optional)' }),
    h('p', { class: 'sub', text: 'This status shows by itself while something is running. When it stops, your old status comes back.' }),
    h('div', { class: 'row one' }, seg([['', 'Off'], ['exe', 'While a program is open'], ['prism', 'While a Prism instance is running']], mode, pick, 'Switch on by itself')),
    mode === 'exe' ? h('div', { class: 'row one' }, field(p, 'launcher', 'Program name', 'prismlauncher.exe', 64)) : null,
    mode === 'prism' ? h('div', {},
      h('p', { class: 'note', text: 'When you start an instance in Prism Launcher, this profile shows its name and icon. Type these words in any text box and they get filled in:' }),
      h('div', { class: 'vars' }, ['{instance}', '{version}', '{loader}', '{pack}'].map(v => h('code', { text: v }))),
      h('p', { class: 'note', text: S.game ? `Playing now: ${S.game.instance}${S.game.version ? ' on ' + S.game.version : ''}.` : 'No instance is running right now, so the preview uses an example.' }),
      h('p', { class: 'note', text: "Prism's own icons and Modrinth modpack icons show on Discord. A custom icon you added yourself only lives on your PC, so the Prism logo shows instead." })) : null);
}

function settingsPage() {
  const st = S.store;
  const inp = (key, ph, max) => h('input', { value: st[key] || '', placeholder: ph, maxlength: max, oninput: e => { st[key] = e.target.value.trim(); save(); preview(); } });
  return h('div', { class: 'page' },
    h('div', { class: 'titlebar' }, h('h2', { style: 'font-size:26px', text: 'Settings' })),
    h('div', { class: 'box' }, h('h3', { text: 'Your Discord application' }), h('p', { class: 'sub', text: 'You only set this up once.' }),
      h('div', { class: 'row' }, h('div', {}, h('label', { text: 'Application ID' }), inp('appId', '17 to 20 digits', 20)),
        h('div', {}, h('label', { text: 'Its name (for the preview only)' }), inp('appName', 'My Status', 40)))),
    h('div', { class: 'box' }, h('h3', { text: 'Upload the built-in pictures (optional)' }),
      h('ol', { class: 'steps' },
        h('li', {}, 'Open ', h('a', { href: '#', onclick: e => { e.preventDefault(); openLink('https://discord.com/developers/applications'); } }, 'discord.com/developers/applications'), ' and click your app.'),
        h('li', { text: 'Go to Rich Presence, then Art Assets.' }),
        h('li', {}, 'Only needed for the built-in pictures (poetry, studying, legend…). Logos from the library work without uploading. Upload the pictures from the Art Assets folder and keep their names.', h('div', { style: 'margin:6px 0 4px' }, h('button', { onclick: exportArt }, 'Save the pictures to a folder'))),
        h('li', { text: 'Save. New pictures can take a few minutes to show up on Discord.' }))),
    h('div', { class: 'box' }, h('h3', { text: 'Theme' }), h('p', { class: 'sub', text: 'Pick the look you like. It is saved for next time.' }), Themes.picker()),
    rotateBox(st),
    shareBox(),
    h('div', { class: 'box' }, h('h3', { text: 'Start-up' }),
      toggle('Show my last status when this app opens', st.autoApply, v => { st.autoApply = v; save(); })),
    h('div', { class: 'box' }, h('h3', { text: 'Close' }), h('p', { class: 'sub', text: 'Closing the window keeps your status on Discord. This stops it and closes the app.' }),
      h('button', { onclick: async () => { await api('/api/quit', {}); document.body.innerHTML = '<p style="padding:40px">Closed. Your status is off.</p>'; } }, 'Stop and close the app')),
    aboutBox());
}

const EVERY = [[20, '20 seconds'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes'], [1800, '30 minutes']];
function rotateBox(st) {
  const r = st.rotate || (st.rotate = { on: false, every: 60, ids: [] });
  r.ids = r.ids || [];
  const sel = h('select', { id: 'f-every', onchange: e => { r.every = +e.target.value; save(); } },
    EVERY.map(([v, t]) => h('option', { value: v, selected: (r.every || 60) === v }, t)));
  return h('div', { class: 'box' }, h('h3', { text: 'Take turns (optional)' }),
    h('p', { class: 'sub', text: 'Switch between some of your profiles on a timer while a status is showing. A launcher profile still takes over while its program is open.' }),
    toggle('Take turns showing these profiles', r.on, v => { r.on = v; save(); render(); }),
    h('div', { class: 'row one', style: 'margin-top:10px' }, h('div', {}, h('label', { for: 'f-every', text: 'Switch every' }), sel)),
    h('div', { class: 'picks' }, st.profiles.map(p => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: r.ids.includes(p.id), onchange: e => { r.ids = e.target.checked ? [...r.ids, p.id] : r.ids.filter(x => x !== p.id); save(); } }), p.name || 'Untitled'))),
    r.on && r.ids.length < 2 ? h('p', { class: 'note', text: 'Tick at least two profiles.' }) : null);
}

// Share codes: a profile as text you can send to a friend. The Application ID is left out.
function encodeCode(p) {
  const { id, appId, ...rest } = p;
  return 'LP1:' + btoa(unescape(encodeURIComponent(JSON.stringify(rest))));
}
function decodeCode(code) {
  const m = /LP1:([A-Za-z0-9+/=]+)/.exec(code || '');
  if (!m) return null;
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    if (!o || typeof o !== 'object') return null;
    const keep = ['name', 'icon', 'type', 'show', 'details', 'state', 'largeImage', 'largeText', 'smallImage', 'smallText', 'timer', 'timerMode', 'timerEnd', 'partySize', 'partyMax', 'button1', 'button1Url', 'button2', 'button2Url', 'detailsUrl', 'stateUrl', 'largeUrl', 'launcher'];
    const p = {};
    for (const k of keep) if (k in o) p[k] = typeof o[k] === 'string' ? o[k].slice(0, 512) : o[k];
    return p;
  } catch { return null; }
}
async function shareProfile() {
  const code = encodeCode(prof());
  try { await navigator.clipboard.writeText(code); toast('Share code copied'); }
  catch { window.prompt('Copy this share code:', code); }
}
function shareBox() {
  const ta = h('textarea', { id: 'f-code', rows: 3, placeholder: 'LP1:…', 'aria-label': 'Share code' });
  return h('div', { class: 'box' }, h('h3', { text: 'Add a profile from a share code' }),
    h('p', { class: 'sub', text: 'A friend can send you a profile with "Copy share code". Paste it here. Codes never include an Application ID.' }),
    ta, h('div', { style: 'margin-top:8px' }, h('button', { onclick: () => {
      const p = decodeCode(ta.value);
      if (!p) { toast('That share code does not work'); return; }
      p.id = newId(p.name); p.name = (p.name || 'Shared profile').slice(0, 40);
      S.store.profiles.push(p); sel = p.id; page = 'profile'; save(); render(); toast('Profile added');
    } }, 'Add profile')));
}

const REPO = 'https://github.com/legendn121/LegendPressence';
function aboutBox() {
  const link = (u, t) => h('a', { href: '#', onclick: e => { e.preventDefault(); openLink(u); } }, t);
  return h('div', { class: 'box about' }, h('h3', { text: 'About and privacy' }),
    h('p', {}, 'Legend Presence ' + S.version + '. Made by Legend. Questions or bugs: ', h('span', { class: 'mail', text: 'LegendN121121@gmail.com' })),
    h('p', { class: 'sub', text: 'Free and open source under the MIT License. No ads, no accounts, no payments.' }),
    h('p', { class: 'sub', text: 'Your profiles stay on this PC. The app talks to the Discord app on this PC, never asks for your Discord password or token, and sends nothing to me.' }),
    h('p', { class: 'sub', text: 'Pictures in the logo library load from Wikimedia Commons, Steam, GitHub and wsrv.nl. For Modrinth modpack instances, the app asks Modrinth for the pack icon.' }),
    h('p', { class: 'sub', text: 'Not made by or affiliated with Discord. Game and app names and logos belong to their owners.' }),
    h('p', { class: 'links' }, link(REPO + '/blob/main/PRIVACY.md', 'Privacy policy'), link(REPO + '/blob/main/TERMS.md', 'Terms of use'), link(REPO, 'Source code'), link(REPO + '/releases', 'Updates')));
}

function preview() {
  const p = page === 'profile' ? prof() : S.store.profiles.find(x => x.id === (S.active || sel));
  if (!p) return;
  const type = (TYPES.find(t => t[0] === p.type) || TYPES[0])[1];
  const appName = S.store.appName || 'Your app name';
  const det = fillText(p.details), stt = fillText(p.state);
  const shown = p.show === 2 ? (det || appName) : p.show === 1 ? (stt || appName) : appName;
  $('#pvUser').textContent = S.user || 'You';
  $('#pvLine').textContent = `${type} ${shown}`;
  $('#pvHead').textContent = type;
  $('#pvName').textContent = appName;
  $('#pvDetails').textContent = det;
  $('#pvState').textContent = stt + (stt && p.partySize > 0 && p.partyMax >= p.partySize ? ` (${p.partySize} of ${p.partyMax})` : '');
  const big = artSrc(p.largeImage), small = artSrc(p.smallImage);
  const bi = $('#pvBig'); bi.style.visibility = big ? 'visible' : 'hidden'; if (big) bi.src = big;
  bi.alt = big ? (fillText(p.largeText) || 'Big picture') : ''; bi.title = fillText(p.largeText);
  $('#pvSmall').alt = small ? (fillText(p.smallText) || 'Small picture') : ''; $('#pvSmall').title = fillText(p.smallText);
  const si = $('#pvSmall'); si.style.display = small && big ? '' : 'none'; if (small) si.src = small;
  $('#pvDetails').classList.toggle('link', !!(p.details && p.detailsUrl));
  $('#pvState').classList.toggle('link', !!(p.state && p.stateUrl));
  const btns = [[p.button1, p.button1Url], [p.button2, p.button2Url]].filter(b => (b[0] || '').trim());
  $('#pvButtons').replaceChildren(...btns.map(([t, u]) => h('button', { text: t, title: u || 'No link yet', onclick: () => openLink(u) })));
  $('#pvHint').textContent = btns.length ? 'Click a button here to test its link. On Discord, only other people see your buttons.' : 'Logos from the library and https links show on Discord right away. Built-in pictures need uploading once.';
  $('#pvTime').dataset.on = p.timer ? '1' : '';
  tick();
}
function tick() {
  const t = $('#pvTime');
  if (!t.dataset.on) { t.textContent = ''; return; }
  const p = prof();
  const now = Math.floor(Date.now() / 1000);
  const f = n => String(n).padStart(2, '0');
  const fmt = s => (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + f(Math.floor(s / 60) % 60) + ':' + f(s % 60);
  const mode = p ? p.timerMode || '' : '';
  if (mode === 'end') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(p.timerEnd || '');
    if (!m) { t.textContent = 'Pick a time to count down to'; return; }
    const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1);
    t.textContent = fmt(Math.max(0, Math.floor(d / 1000) - now)) + ' left'; return;
  }
  let start = S.active && p && S.active === p.id && S.start ? S.start : now;
  if (p && p.launcher === 'prism:game' && S.game && S.game.since) start = S.game.since;
  if (mode === 'clock') { const d = new Date(); d.setHours(0, 0, 0, 0); start = Math.floor(d / 1000); }
  t.textContent = fmt(Math.max(0, now - start)) + ' elapsed';
}

async function exportArt() {
  const r = await api('/api/export-art', {});
  toast(r.ok ? 'Saved. The folder is open.' : (r.message || 'Could not save the pictures'));
}
async function openLink(u) {
  u = (u || '').trim();
  if (!/^https:\/\//i.test(u)) { toast('Add a link that starts with https:// first'); return; }
  const r = await api('/api/open', { url: u });
  toast(r.ok ? 'Opened in your browser' : (r.message || 'Could not open the link'));
}
function newId(base) { return (base || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20) + '-' + Math.random().toString(36).slice(2, 6); }
function addProfile() {
  const p = { id: newId('profile'), name: 'New profile', icon: 'legend', type: 0, show: 2, details: '', state: '', largeImage: 'legend', timer: true };
  S.store.profiles.push(p); sel = p.id; page = 'profile'; save(); render();
}
function duplicate() { const p = prof(); const c = { ...p, id: newId(p.name), name: p.name + ' copy' }; S.store.profiles.push(c); sel = c.id; save(); render(); toast('Duplicated'); }
function remove() {
  const p = prof(); if (!p || !confirmDelete(p)) return;
  S.store.profiles = S.store.profiles.filter(x => x.id !== p.id); sel = (S.store.profiles[0] || {}).id; save(); render(); toast('Deleted');
}
function confirmDelete(p) { return window.confirm(`Delete the "${p.name}" profile?`); }

async function go() {
  clearTimeout(saveT); await api('/api/save', S.store);
  const btn = $('#go'); btn.disabled = true; btn.textContent = 'Sending…';
  const r = await api('/api/apply', { id: sel });
  btn.disabled = false;
  setState(r.state); S.error = r.error;
  render();
  if (r.ok) toast('Now showing on Discord');
}

// ---- Picture library
let libFor = null, libCat = 'All';
const BUILTIN = 'Built-in';
function libItems() {
  const builtin = ART.map(a => ({ name: a[0].toUpperCase() + a.slice(1), cat: BUILTIN, url: a, src: `art/${a}.png` }));
  return [...Logos.all.map(l => ({ ...l, src: l.url })), ...builtin];
}
function openLib(p, key) {
  libFor = { p, key };
  $('#libTitle').textContent = key === 'icon' ? 'Pick a profile icon' : key === 'smallImage' ? 'Pick a small badge' : 'Pick a big picture';
  $('#libSearch').value = '';
  drawLib();
  $('#lib').showModal();
  setTimeout(() => $('#libSearch').focus(), 30);
}
function drawLib() {
  const q = $('#libSearch').value.trim().toLowerCase();
  const cats = ['All', ...Logos.cats, BUILTIN];
  $('#libCats').replaceChildren(...cats.map(c => h('button', { class: c === libCat ? 'on' : null, 'aria-pressed': c === libCat ? 'true' : 'false', onclick: () => { libCat = c; drawLib(); } }, c)));
  const cur = libFor ? (libFor.p[libFor.key] || '') : '';
  const list = libItems().filter(x => (libCat === 'All' || x.cat === libCat) && (!q || x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q)));
  $('#libGrid').replaceChildren(...(list.length ? list.map(x => h('button', { class: x.url === cur ? 'on' : null, title: x.name + ' (' + x.cat + ')', onclick: () => pickLib(x) },
    h('span', { class: 'th' }, h('img', { src: x.src, alt: '', loading: 'lazy' })), h('span', { text: x.name }))) : [h('p', { class: 'empty', text: 'Nothing matches. You can still paste any https picture link in the box under the picture.' })]));
}
function pickLib(x) {
  const { p, key } = libFor;
  const old = p[key];
  p[key] = x.url;
  if (key === 'largeImage') {
    if (!p.largeText || p.largeText === (Logos.byUrl(old) || {}).name) p.largeText = x.cat === BUILTIN ? p.largeText : x.name;
    if (!p.icon || p.icon === old || p.icon === 'legend') p.icon = x.url; // the profile icon follows the big picture
  }
  $('#lib').close(); save(); render();
  toast(x.name + ' picked');
}
$('#libSearch').oninput = drawLib;
$('#libClose').onclick = () => $('#lib').close();
$('#lib').addEventListener('click', e => { if (e.target === $('#lib')) $('#lib').close(); });

// ---- Dock: a little pop on the picked tile, and the mouse wheel scrolls sideways
function popTile(id) {
  const t = document.querySelector(`#profiles .tile[data-id="${id}"]`);
  if (!t) return;
  t.classList.add('pop'); t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  setTimeout(() => t.classList.remove('pop'), 400);
}
$('#profiles').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.currentTarget.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
document.body.classList.add('intro');
setTimeout(() => document.body.classList.remove('intro'), 1400);

$('#go').onclick = go;
$('#stop').onclick = async () => { const r = await api('/api/clear', {}); setState(r.state); toast('Status removed'); };
$('#add').onclick = addProfile;
$('#settingsBtn').onclick = () => { page = 'settings'; render(); };
setInterval(tick, 1000);
setInterval(async () => { await api('/api/ping', {}); const st = await api('/api/state'); S.connected = st.connected; S.active = st.active; S.start = st.start; S.user = st.user; const g = JSON.stringify(st.game || null); if (g !== JSON.stringify(S.game || null)) { S.game = st.game; render(); } if (st.error !== S.error) { S.error = st.error; render(); } else { const pill = $('#pill'); pill.className = 'pill' + (S.active ? (S.connected ? ' on' : ' off') : ''); } }, 5000);
window.addEventListener('pagehide', () => navigator.sendBeacon('/api/bye'));
api('/api/ping', {}).then(() => api('/api/state')).then(st => { setState(st); if (!st.store.appId) { page = 'settings'; render(); } });
