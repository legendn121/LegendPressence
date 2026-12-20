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
const artSrc = v => { v = (v || '').trim(); if (!v) return ''; if (/^https:\/\//i.test(v)) return v; return ART.includes(v.toLowerCase()) ? `art/${v.toLowerCase()}.png` : ''; };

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
  // sidebar
  $('#profiles').replaceChildren(...S.store.profiles.map(p => h('button', {
    class: 'prof' + (p.id === sel && page === 'profile' ? ' sel' : ''), onclick: () => { sel = p.id; page = 'profile'; render(); }
  }, h('img', { src: `art/${ART.includes(p.icon) ? p.icon : 'legend'}.png`, alt: '' }), h('span', { text: p.name || 'Untitled' }), p.id === S.active ? h('span', { class: 'live', title: 'On Discord now' }) : null)));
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
  const inp = h('input', { value: p[key] || '', placeholder: ph || '', maxlength: max || 128, oninput: e => { p[key] = e.target.value; cnt.textContent = e.target.value.length + '/' + (max || 128); save(); preview(); } });
  const cnt = h('span', { class: 'count', text: (p[key] || '').length + '/' + (max || 128) });
  return h('div', {}, h('label', {}, label, cnt), inp);
}
function seg(opts, val, onpick) {
  return h('div', { class: 'seg' }, opts.map(([v, t]) => h('button', { class: v === val ? 'on' : null, onclick: () => onpick(v) }, t)));
}
function toggle(text, checked, onchange) {
  return h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), h('span', { class: 'sw' }), text);
}
function artPicker(p, key) {
  const cur = (p[key] || '').toLowerCase();
  return h('div', { class: 'art' },
    h('button', { class: 'none' + (!cur ? ' on' : ''), title: 'No picture', onclick: () => { p[key] = ''; save(); render(); } }, 'None'),
    ART.map(a => h('button', { class: cur === a ? 'on' : null, title: a, onclick: () => { p[key] = a; save(); render(); } }, h('img', { src: `art/${a}.png`, alt: a }))));
}

function profilePage() {
  const p = prof();
  if (!p) return h('div', { class: 'page' }, h('p', { text: 'Make a profile to get started.' }));
  const iconBtn = h('button', { class: 'pick', title: 'Change icon', onclick: () => { const i = (ART.indexOf(p.icon) + 1) % ART.length; p.icon = ART[i]; save(); render(); } }, h('img', { src: `art/${ART.includes(p.icon) ? p.icon : 'legend'}.png`, alt: '' }));
  const name = h('input', { value: p.name, maxlength: 40, oninput: e => { p.name = e.target.value; save(); $('#profiles .sel span').textContent = p.name; } });
  return h('div', { class: 'page' },
    h('div', { class: 'titlebar' }, iconBtn, name),
    h('div', { class: 'box' }, h('h3', { text: 'What people see' }), h('p', { class: 'sub', text: 'The word in front comes from Discord, which only allows these four.' }),
      h('div', { class: 'row one' }, seg(TYPES, p.type, v => { p.type = v; save(); render(); })),
      h('div', { class: 'row' }, field(p, 'details', 'Description', 'Writing poetry'), field(p, 'state', 'Second line', 'Symphonic Poems')),
      h('label', { text: 'Name in the member list' }),
      h('div', { class: 'row one' }, seg([[2, 'Description'], [1, 'Second line'], [0, 'App name']], p.show, v => { p.show = v; save(); render(); })),
      toggle('Show how long I\'ve been at it', p.timer, v => { p.timer = v; save(); preview(); })),
    h('div', { class: 'box' }, h('h3', { text: 'Pictures' }), h('p', { class: 'sub', text: 'Pick one of the built-in pictures, or paste a picture name from your Art Assets or an https link.' }),
      h('label', { text: 'Big picture' }), artPicker(p, 'largeImage'),
      h('div', { class: 'row', style: 'margin-top:12px' }, field(p, 'largeImage', 'Or a picture name or link', 'https://…', 256), field(p, 'largeText', 'Hover text', 'Minecraft')),
      h('label', { text: 'Small badge' }), artPicker(p, 'smallImage'),
      h('div', { class: 'row', style: 'margin-top:12px' }, field(p, 'smallImage', 'Or a picture name or link', '', 256), field(p, 'smallText', 'Hover text', ''))),
    h('div', { class: 'box' }, h('h3', { text: 'Buttons' }), h('p', { class: 'sub', text: 'Up to two. Each one opens its link when someone clicks it.' }),
      h('div', { class: 'row' }, field(p, 'button1', 'Button 1 text', 'Watch my stream', 32), field(p, 'button1Url', 'Button 1 link', 'https://', 512)),
      h('div', { class: 'row' }, field(p, 'button2', 'Button 2 text', '', 32), field(p, 'button2Url', 'Button 2 link', 'https://', 512)),
      h('p', { class: 'note', text: 'Discord hides your own buttons from you, so they never show on your side. Your friends can see and click them. To test a link, click the button in the preview.' })),
    h('div', { class: 'box' }, h('h3', { text: 'Clickable text (optional)' }), h('p', { class: 'sub', text: 'Make the description, the second line or the big picture open a link when someone clicks it.' }),
      h('div', { class: 'row' }, field(p, 'detailsUrl', 'Description link', 'https://', 256), field(p, 'stateUrl', 'Second line link', 'https://', 256)),
      h('div', { class: 'row one' }, field(p, 'largeUrl', 'Big picture link', 'https://', 256))),
    h('div', { class: 'box' }, h('h3', { text: 'Switch on by itself (optional)' }), h('p', { class: 'sub', text: 'While this program is open, this status shows by itself. When you close it, your old status comes back.' }),
      h('div', { class: 'row one' }, field(p, 'launcher', 'Program name', 'prismlauncher.exe', 64))),
    h('div', { class: 'box' }, h('h3', { text: 'Different Discord app (optional)' }), h('p', { class: 'sub', text: 'Leave empty to use the Application ID from Settings. Use another one if you want this profile to show a different app name.' }),
      h('div', { class: 'row one' }, field(p, 'appId', 'Application ID for this profile', 'Uses the one in Settings', 20))),
    h('div', { class: 'foot' },
      h('button', { class: 'ghost', onclick: duplicate }, 'Duplicate'),
      h('button', { class: 'ghost danger', onclick: remove }, 'Delete profile')));
}

function settingsPage() {
  const st = S.store;
  const inp = (key, ph, max) => h('input', { value: st[key] || '', placeholder: ph, maxlength: max, oninput: e => { st[key] = e.target.value.trim(); save(); preview(); } });
  return h('div', { class: 'page' },
    h('div', { class: 'titlebar' }, h('h2', { style: 'font-size:26px', text: 'Settings' })),
    h('div', { class: 'box' }, h('h3', { text: 'Your Discord application' }), h('p', { class: 'sub', text: 'You only set this up once.' }),
      h('div', { class: 'row' }, h('div', {}, h('label', { text: 'Application ID' }), inp('appId', '17 to 20 digits', 20)),
        h('div', {}, h('label', { text: 'Its name (for the preview only)' }), inp('appName', 'My Status', 40)))),
    h('div', { class: 'box' }, h('h3', { text: 'Upload the pictures (one time)' }),
      h('ol', { class: 'steps' },
        h('li', {}, 'Open ', h('a', { href: 'https://discord.com/developers/applications', target: '_blank' }, 'discord.com/developers/applications'), ' and click your app.'),
        h('li', { text: 'Go to Rich Presence, then Art Assets.' }),
        h('li', {}, 'Upload the pictures from the Art Assets folder. Keep their names (minecraft, poetry, gaming…).', h('div', { style: 'margin:6px 0 4px' }, h('button', { onclick: exportArt }, 'Save the pictures to a folder'))),
        h('li', { text: 'Save. New pictures can take a few minutes to show up on Discord.' }))),
    h('div', { class: 'box' }, h('h3', { text: 'Theme' }), h('p', { class: 'sub', text: 'Pick the look you like. It is saved for next time.' }), Themes.picker()),
    h('div', { class: 'box' }, h('h3', { text: 'Start-up' }),
      toggle('Show my last status when this app opens', st.autoApply, v => { st.autoApply = v; save(); })),
    h('div', { class: 'box' }, h('h3', { text: 'Close' }), h('p', { class: 'sub', text: 'Closing the window keeps your status on Discord. This stops it and closes the app.' }),
      h('button', { onclick: async () => { await api('/api/quit', {}); document.body.innerHTML = '<p style="padding:40px">Closed. Your status is off.</p>'; } }, 'Stop and close the app')));
}

function preview() {
  const p = page === 'profile' ? prof() : S.store.profiles.find(x => x.id === (S.active || sel));
  if (!p) return;
  const type = (TYPES.find(t => t[0] === p.type) || TYPES[0])[1];
  const appName = S.store.appName || 'Your app name';
  const shown = p.show === 2 ? (p.details || appName) : p.show === 1 ? (p.state || appName) : appName;
  $('#pvUser').textContent = S.user || 'You';
  $('#pvLine').textContent = `${type} ${shown}`;
  $('#pvHead').textContent = type;
  $('#pvName').textContent = appName;
  $('#pvDetails').textContent = p.details || '';
  $('#pvState').textContent = p.state || '';
  const big = artSrc(p.largeImage), small = artSrc(p.smallImage);
  const bi = $('#pvBig'); bi.style.visibility = big ? 'visible' : 'hidden'; if (big) bi.src = big;
  const si = $('#pvSmall'); si.style.display = small && big ? '' : 'none'; if (small) si.src = small;
  $('#pvDetails').classList.toggle('link', !!(p.details && p.detailsUrl));
  $('#pvState').classList.toggle('link', !!(p.state && p.stateUrl));
  const btns = [[p.button1, p.button1Url], [p.button2, p.button2Url]].filter(b => (b[0] || '').trim());
  $('#pvButtons').replaceChildren(...btns.map(([t, u]) => h('button', { text: t, title: u || 'No link yet', onclick: () => openLink(u) })));
  $('#pvHint').textContent = btns.length ? 'Click a button here to test its link. On Discord, only other people see your buttons.' : 'Pictures show on Discord once they are in your app\'s Art Assets, or if you use an https link.';
  $('#pvTime').dataset.on = p.timer ? '1' : '';
  tick();
}
function tick() {
  const t = $('#pvTime');
  if (!t.dataset.on) { t.textContent = ''; return; }
  const p = prof();
  const start = S.active && p && S.active === p.id && S.start ? S.start : Math.floor(Date.now() / 1000);
  const s = Math.max(0, Math.floor(Date.now() / 1000) - start);
  const f = n => String(n).padStart(2, '0');
  t.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + f(Math.floor(s / 60) % 60) + ':' + f(s % 60) + ' elapsed';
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

$('#go').onclick = go;
$('#stop').onclick = async () => { const r = await api('/api/clear', {}); setState(r.state); toast('Status removed'); };
$('#add').onclick = addProfile;
$('#settingsBtn').onclick = () => { page = 'settings'; render(); };
setInterval(tick, 1000);
setInterval(async () => { await api('/api/ping', {}); const st = await api('/api/state'); S.connected = st.connected; S.active = st.active; S.start = st.start; S.user = st.user; if (st.error !== S.error) { S.error = st.error; render(); } else { const pill = $('#pill'); pill.className = 'pill' + (S.active ? (S.connected ? ' on' : ' off') : ''); } }, 5000);
window.addEventListener('pagehide', () => navigator.sendBeacon('/api/bye'));
api('/api/ping', {}).then(() => api('/api/state')).then(st => { setState(st); if (!st.store.appId) { page = 'settings'; render(); } });
