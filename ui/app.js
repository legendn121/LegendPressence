'use strict';
const $ = s => document.querySelector(s);
const ART = ['minecraft', 'poetry', 'gaming', 'music', 'watching', 'live', 'studying', 'coding', 'legend'];
const TYPES = [
  [0, 'Playing'],
  [2, 'Listening to'],
  [3, 'Watching'],
  [5, 'Competing in'],
];
let S = null,
  sel = null,
  page = 'profile',
  saveT = null,
  lastKey = '';

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k);
  return e;
}
const api = (p, b) =>
  fetch(
    p,
    b === undefined
      ? {}
      : { method: 'POST', headers: { 'X-DStatus': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) },
  ).then(r => r.json());
const toast = m => {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
};
const prof = () => S.store.profiles.find(p => p.id === sel);
const SAMPLE = { instance: 'My instance', version: '1.21.11', loader: 'Fabric', pack: '', server: 'play.example.com' };
// What the second line says on Discord, in the app's language, like the app sends it.
const serverLine = v =>
  !v ? '' : v === 'Singleplayer' ? I18n.f('Singleplayer') : I18n.f('On {0}', v === 'a server' ? I18n.f('a server') : v);
const gameNow = () => S.game || SAMPLE;
const prismIconSrc = () => (S.game && S.game.icon) || Logos.prismIcon('grass');
const artSrc = v => {
  v = (v || '').trim();
  if (!v) return '';
  if (/^https:\/\//i.test(v)) return v;
  if (v.toLowerCase() === 'prism:icon') return prismIconSrc();
  return ART.includes(v.toLowerCase()) ? `art/${v.toLowerCase()}.png` : '';
};
const iconSrc = p => artSrc(p.icon) || artSrc(p.largeImage) || 'art/legend.png';
// {instance}, {version}, {loader} and {pack} are filled in while a Prism instance runs.
const fillText = t =>
  !t || t.indexOf('{') < 0
    ? t || ''
    : t
        .replace(/\{(instance|version|loader|pack|server)\}/g, (_, k) => gameNow()[k] || '')
        .replace(/\s+/g, ' ')
        .trim();
const picName = v => {
  v = (v || '').trim();
  if (!v) return 'No picture';
  if (v.toLowerCase() === 'prism:icon') return 'Instance icon from Prism';
  const l = Logos.byUrl(v);
  if (l) return l.name;
  if (ART.includes(v.toLowerCase())) return `Built-in: ${v.toLowerCase()}`;
  return /^https:/i.test(v) ? 'Your link' : `Art Assets: ${v}`;
};

function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    const r = await api('/api/save', S.store);
    if (r.ok) {
      S.connected = r.state.connected;
      if (r.relocalized && r.state.store) {
        S.store.profiles = r.state.store.profiles;
        render();
      }
    } else toast('Could not save');
  }, 500);
}

let themed = false;
let langSet = false;
function setState(st) {
  S = st;
  if (!langSet) {
    langSet = true;
    let code = S.store.lang;
    if (!code && !S.store.appId) {
      const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
      code = I18n.LANGS.some(x => x[0] === nav) ? nav : 'en';
      S.store.lang = code;
      save();
    }
    if (code && code !== 'en') I18n.set(code).then(render);
  }
  if (!themed) {
    themed = true;
    Themes.init(
      () => S.store.theme,
      t => {
        S.store.theme = t;
        save();
      },
    );
  }
  if (!sel || !prof()) sel = S.active || S.store.lastActive || (S.store.profiles[0] || {}).id;
  render();
}

function render() {
  // profile dock
  $('#profiles').replaceChildren(
    ...S.store.profiles.map(p =>
      h(
        'button',
        {
          class: 'tile' + (p.id === sel && page === 'profile' ? ' sel' : ''),
          role: 'listitem',
          title: p.name || 'Untitled',
          'aria-current': p.id === sel && page === 'profile' ? 'true' : null,
          'data-id': p.id,
          onclick: () => {
            sel = p.id;
            page = 'profile';
            render();
            popTile(p.id);
          },
        },
        h(
          'span',
          { class: 'ic' },
          h('img', { src: iconSrc(p), alt: '', loading: 'lazy' }),
          p.id === S.active ? h('span', { class: 'live', title: 'On Discord now' }) : null,
        ),
        h('span', { class: 'nm' + (p.name ? ' notr' : ''), dir: 'auto', text: p.name || 'Untitled' }),
      ),
    ),
  );
  $('#settingsBtn').classList.toggle('sel', page === 'settings');
  // top
  const pill = $('#pill'),
    on = !!S.active;
  pill.className = 'pill' + (on ? (S.connected ? ' on' : ' off') : '');
  const ap = S.store.profiles.find(p => p.id === S.active);
  $('#pillText').textContent = on
    ? S.connected
      ? S.user
        ? `Showing "${ap ? ap.name : ''}" as ${S.user}`
        : `Showing "${ap ? ap.name : ''}"`
      : 'Reconnecting to Discord…'
    : 'Not showing';
  $('#stop').hidden = !on;
  $('#go').textContent = on && S.active === sel ? 'Update on Discord' : 'Show on Discord';
  $('#go').hidden = page !== 'profile';
  $('#dock').classList.toggle('dim', page === 'setup');
  const err = $('#err');
  err.hidden = !S.error;
  err.replaceChildren(
    ...(S.error || '')
      .split('\n')
      .filter(Boolean)
      .map(l => h('div', { text: l })),
  );
  // editor
  const pg = page === 'settings' ? settingsPage() : page === 'setup' ? setupPage() : profilePage();
  const key = page + '|' + sel + '|' + (page === 'setup' ? step : '');
  if (key !== lastKey) {
    pg.classList.add('enter');
    lastKey = key;
  }
  $('#editor').replaceChildren(pg);
  preview();
}

function field(p, key, label, ph, max, after) {
  const inp = h('input', {
    id: 'f-' + key,
    value: p[key] || '',
    placeholder: ph || '',
    maxlength: max || 128,
    oninput: e => {
      p[key] = e.target.value;
      cnt.textContent = e.target.value.length + '/' + (max || 128);
      save();
      preview();
      if (after) after();
    },
  });
  const cnt = h('span', { class: 'count', text: (p[key] || '').length + '/' + (max || 128) });
  return h('div', {}, h('label', { for: 'f-' + key }, label, cnt), inp);
}
function seg(opts, val, onpick, label) {
  return h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': label || null },
    opts.map(([v, t]) =>
      h('button', { class: v === val ? 'on' : null, 'aria-pressed': v === val ? 'true' : 'false', onclick: () => onpick(v) }, t),
    ),
  );
}
function num(p, key, label, max) {
  return h(
    'div',
    {},
    h('label', { for: 'f-' + key, text: label }),
    h('input', {
      id: 'f-' + key,
      type: 'number',
      min: 0,
      max,
      value: p[key] || '',
      inputmode: 'numeric',
      oninput: e => {
        const n = parseInt(e.target.value, 10);
        p[key] = n > 0 ? Math.min(n, max) : 0;
        save();
        preview();
      },
    }),
  );
}
function timerBox(p) {
  if (!p.timer) return null;
  const mode = p.timerMode || '';
  return h(
    'div',
    { class: 'timer-opts' },
    h(
      'div',
      { class: 'row one' },
      seg(
        [
          ['', 'Time since I started'],
          ['clock', "Today's time"],
          ['end', 'Count down to'],
        ],
        mode,
        v => {
          p.timerMode = v;
          save();
          render();
        },
        'Timer',
      ),
    ),
    mode === 'end'
      ? h(
          'div',
          { class: 'row one' },
          h(
            'div',
            {},
            h('label', { for: 'f-end', text: 'Count down to (your time)' }),
            h('input', {
              id: 'f-end',
              type: 'time',
              value: p.timerEnd || '',
              oninput: e => {
                p.timerEnd = e.target.value;
                save();
                preview();
              },
            }),
          ),
        )
      : null,
    mode === 'clock'
      ? h('p', { class: 'note', text: 'Shows how far into the day it is where you are, like a clock that started at midnight.' })
      : null,
  );
}
function toggle(text, checked, onchange) {
  return h(
    'label',
    { class: 'toggle' },
    h('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }),
    text,
  );
}

// A picture link that is a web page, not the picture itself, never shows on Discord.
const pagePic = v =>
  /^https:\/\/(www\.)?(tenor\.com\/view|giphy\.com\/gifs|imgur\.com\/(?!.*\.(png|jpe?g|gif|webp)$))/i.test((v || '').trim());
const animated = v => /\.(gif|webp|avif)(\?|$)|output=gif|\/giphy\.gif/i.test((v || '').trim());
function picRow(p, key, label, textKey) {
  const v = p[key] || '';
  const src = artSrc(v);
  const own = openSec.has('own-' + key) || (v && /^https:/i.test(v) && !Logos.byUrl(v)) || (v && !src);
  const btns = [h('button', { onclick: () => openLib(p, key) }, 'Choose a picture')];
  if (p.launcher === 'prism:game')
    btns.push(
      h(
        'button',
        {
          class: 'ghost',
          onclick: () => {
            p[key] = 'prism:icon';
            save();
            render();
          },
        },
        'Use the instance icon',
      ),
    );
  if (!own)
    btns.push(
      h(
        'button',
        {
          class: 'ghost',
          onclick: () => {
            openSec.add('own-' + key);
            render();
            setTimeout(() => {
              const i = document.getElementById('f-' + key);
              if (i) i.focus();
            }, 0);
          },
        },
        'Use my own link or GIF',
      ),
    );
  if (v)
    btns.push(
      h(
        'button',
        {
          class: 'ghost',
          onclick: () => {
            p[key] = '';
            save();
            render();
          },
        },
        'Remove',
      ),
    );
  const hint = h(
    'p',
    { class: 'note', id: 'hint-' + key, hidden: !(pagePic(v) || animated(v)) },
    pagePic(v)
      ? 'That link is a web page, not the picture itself, so Discord can\'t show it. Right-click the GIF, pick "Copy image address", and paste that instead.'
      : 'Animated pictures move on Discord too.',
  );
  const ownBox = own
    ? h(
        'div',
        { class: 'own' },
        h(
          'div',
          { class: 'row one' },
          field(p, key, 'Picture link', 'https://…/picture.gif', 256, () => {
            const nv = p[key] || '',
              e = document.getElementById('hint-' + key);
            if (e) {
              e.hidden = !(pagePic(nv) || animated(nv));
              e.textContent = pagePic(nv)
                ? 'That link is a web page, not the picture itself, so Discord can\'t show it. Right-click the GIF, pick "Copy image address", and paste that instead.'
                : 'Animated pictures move on Discord too.';
            }
            const im = document.querySelector('#pic-' + key + ' img');
            const ns = artSrc(nv);
            if (im && ns) im.src = ns;
          }),
        ),
        h('p', {
          class: 'sub tight',
          text: 'Any https link to a picture or GIF, or the name of one you uploaded to Art Assets.',
        }),
      )
    : null;
  return h(
    'div',
    { class: 'picblock' },
    label ? h('label', { text: label }) : null,
    h(
      'div',
      { class: 'pic-row', id: 'pic-' + key },
      h('div', { class: 'pic-now' }, src ? h('img', { src, alt: picName(v) }) : h('span', { class: 'none', text: 'None' })),
      h('div', { class: 'pic-info' }, h('b', { text: picName(v) }), h('div', { class: 'btns' }, btns)),
    ),
    ownBox,
    hint,
  );
}

// Rows that open on click. A row that is in use shows what it is set to.
const openSec = new Set();
function section(id, title, sub, set, ...body) {
  return h(
    'details',
    {
      class: 'sec',
      open: openSec.has(id) || null,
      ontoggle: e => {
        e.currentTarget.open ? openSec.add(id) : openSec.delete(id);
      },
    },
    h(
      'summary',
      {},
      h('span', { class: 'sec-t' }, title, sub ? h('small', { text: sub }) : null),
      set ? h('span', { class: 'sec-set', text: set }) : null,
      h('span', { class: 'chev', 'aria-hidden': 'true' }),
    ),
    h('div', { class: 'sec-body' }, body),
  );
}

function profilePage() {
  const p = prof();
  if (!p) return h('div', { class: 'page' }, h('p', { text: 'Make a profile to get started.' }));
  const iconBtn = h(
    'button',
    { class: 'pick', title: 'Change the profile icon', onclick: () => openLib(p, 'icon') },
    h('img', { src: iconSrc(p), alt: 'Profile icon' }),
  );
  const name = h('input', {
    value: p.name,
    maxlength: 40,
    class: 'notr',
    'aria-label': 'Profile name',
    oninput: e => {
      p.name = e.target.value;
      save();
      const t = document.querySelector(`#profiles .tile[data-id="${p.id}"] .nm`);
      if (t) t.textContent = p.name;
    },
  });
  const has = (...k) => k.some(x => p[x] && String(p[x]).trim());
  const auto = !p.launcher ? '' : p.launcher === 'prism:game' ? 'Prism' : 'On';
  if (p.launcher && !openSec.has('_seen-' + p.id)) {
    openSec.add('_seen-' + p.id);
    openSec.add('auto-' + p.id);
  }
  return h(
    'div',
    { class: 'page' },
    h('div', { class: 'titlebar' }, iconBtn, name),
    h(
      'div',
      { class: 'box' },
      h(
        'div',
        { class: 'row one' },
        seg(
          TYPES,
          p.type,
          v => {
            p.type = v;
            save();
            render();
          },
          'What you are doing',
        ),
      ),
      h(
        'div',
        { class: 'row' },
        field(p, 'details', 'First line', 'Writing poetry'),
        field(p, 'state', 'Second line', 'Symphonic Poems'),
      ),
      picRow(p, 'largeImage', 'Picture'),
      toggle('Show a timer', p.timer, v => {
        p.timer = v;
        save();
        render();
      }),
      timerBox(p),
    ),
    h(
      'div',
      { class: 'secs' },
      autoSection(p, auto),
      section(
        'badge',
        'Small badge',
        'A little picture in the corner of the big one',
        has('smallImage') ? 'On' : '',
        picRow(p, 'smallImage', ''),
      ),
      section(
        'hover',
        'Hover text',
        '',
        has('largeText', 'smallText') ? 'On' : '',
        h('div', { class: 'row' }, field(p, 'largeText', 'Big picture', 'Minecraft'), field(p, 'smallText', 'Small badge', '')),
      ),
      section(
        'buttons',
        'Buttons',
        '',
        has('button1', 'button2') ? 'On' : '',
        quickLinks(p),
        h(
          'div',
          { class: 'row' },
          field(p, 'button1', 'Button 1 text', 'Watch my stream', 32),
          field(p, 'button1Url', 'Button 1 link', 'https://', 512),
        ),
        h(
          'div',
          { class: 'row' },
          field(p, 'button2', 'Button 2 text', '', 32),
          field(p, 'button2Url', 'Button 2 link', 'https://', 512),
        ),
      ),
      section(
        'party',
        'Party size',
        '',
        p.partySize > 0 ? `${p.partySize}/${p.partyMax || '?'}` : '',
        h('div', { class: 'row' }, num(p, 'partySize', 'People in the party', 999), num(p, 'partyMax', 'Out of', 999)),
      ),
      section(
        'links',
        'Clickable text',
        '',
        has('detailsUrl', 'stateUrl', 'largeUrl') ? 'On' : '',
        h(
          'div',
          { class: 'row' },
          field(p, 'detailsUrl', 'First line link', 'https://', 256),
          field(p, 'stateUrl', 'Second line link', 'https://', 256),
        ),
        h('div', { class: 'row one' }, field(p, 'largeUrl', 'Picture link', 'https://', 256)),
      ),
      section(
        'member',
        'Member list text',
        'What shows under your name in the server list',
        p.show === 2 ? '' : p.show === 1 ? 'Second line' : 'App name',
        h(
          'div',
          { class: 'row one' },
          seg(
            [
              [2, 'First line'],
              [1, 'Second line'],
              [0, 'App name'],
            ],
            p.show,
            v => {
              p.show = v;
              save();
              render();
            },
            'Member list text',
          ),
        ),
      ),
      section(
        'app',
        'Different Discord app',
        '',
        has('appId') ? 'On' : '',
        h('div', { class: 'row one' }, field(p, 'appId', 'Application ID for this profile', 'Uses the one in Settings', 20)),
      ),
    ),
    h(
      'div',
      { class: 'foot' },
      h('button', { class: 'ghost', onclick: shareProfile }, 'Copy share code'),
      h('button', { class: 'ghost', onclick: duplicate }, 'Duplicate'),
      h('button', { class: 'ghost danger', onclick: remove }, 'Delete profile'),
    ),
  );
}

function autoSection(p, chip) {
  const mode = !p.launcher ? '' : p.launcher === 'prism:game' ? 'prism' : 'exe';
  const pick = m => {
    if (m === mode) return;
    p.launcher = m === 'prism' ? 'prism:game' : m === 'exe' ? p._exe || 'prismlauncher.exe' : '';
    if (m === 'prism' && !p.details) p.details = '{instance}';
    save();
    render();
  };
  const g = S.game;
  return section(
    'auto-' + p.id,
    'Switch on by itself',
    '',
    chip,
    h(
      'div',
      { class: 'row one' },
      seg(
        [
          ['', 'Off'],
          ['exe', 'A program is open'],
          ['prism', 'Minecraft runs in Prism'],
        ],
        mode,
        pick,
        'Switch on by itself',
      ),
    ),
    h('p', { class: 'sub tight', text: 'When it stops, your old status comes back.' }),
    mode === 'exe' ? h('div', { class: 'row one' }, field(p, 'launcher', 'Program name', 'prismlauncher.exe', 64)) : null,
    mode === 'prism'
      ? h(
          'div',
          {},
          toggle("Show which server I'm on", !!p.showServer, v => {
            p.showServer = v;
            save();
            render();
          }),
          h('p', { class: 'sub tight', text: 'Goes on the second line. Servers with only a number address show as "a server".' }),
          toggle('Add a button with the server address', !!p.serverButton, v => {
            p.serverButton = v;
            save();
            render();
          }),
          h('p', { class: 'sub tight', text: 'Opens mcsrvstat.us, where friends see the address and if the server is online.' }),
          h('p', { class: 'note', text: 'Type these words in any text box and they get filled in while you play:' }),
          h(
            'div',
            { class: 'vars' },
            ['{instance}', '{version}', '{loader}', '{pack}', '{server}'].map(v => h('code', { text: v })),
          ),
          g
            ? h(
                'p',
                { class: 'note' },
                h('span', { text: g.version ? `Playing now: ${g.instance} (${g.version}).` : `Playing now: ${g.instance}.` }),
                g.server
                  ? [
                      ' ',
                      h('span', {
                        text:
                          g.server === 'Singleplayer'
                            ? 'In singleplayer.'
                            : `Server: ${g.server === 'a server' ? 'a server' : g.server}.`,
                      }),
                    ]
                  : null,
              )
            : h('p', { class: 'note', text: 'No instance is running right now, so the preview uses an example.' }),
          h('p', {
            class: 'sub tight',
            text: "Instance icons you added yourself can't show on Discord, so the Prism logo shows instead.",
          }),
        )
      : null,
  );
}

function langPicker() {
  const sel = h(
    'select',
    {
      id: 'f-lang',
      'aria-label': 'Language',
      class: 'notr',
      onchange: e => {
        S.store.lang = e.target.value;
        save();
        I18n.set(e.target.value).then(render);
      },
    },
    I18n.LANGS.map(([c, n]) => h('option', { value: c, selected: (S.store.lang || 'en') === c }, n)),
  );
  return h('div', { class: 'lang' }, sel);
}
async function refresh() {
  const st = await api('/api/state');
  S.tray = st.tray;
  render();
}

// ---- First-time setup: one step at a time, so nobody has to find the
// Application ID box on their own.
let step = 1;
function setupPage() {
  const st = S.store;
  const ok = /^\d{17,20}$/.test(st.appId || '');
  const dots = h('span', { class: 'step-n', text: `Step ${step} of 3` });
  const nav = (back, next, nextOk = true, nextText = 'Next') =>
    h(
      'div',
      { class: 'foot' },
      back
        ? h(
            'button',
            {
              class: 'ghost',
              onclick: () => {
                step--;
                render();
              },
            },
            'Back',
          )
        : h(
            'button',
            {
              class: 'ghost',
              onclick: () => {
                page = 'profile';
                render();
              },
            },
            'Skip for now',
          ),
      next ? h('button', { class: 'primary', disabled: !nextOk || null, onclick: next }, nextText) : null,
    );
  let body;
  if (step === 1) {
    body = [
      h('h3', { text: 'Make your Discord app' }),
      h('p', {
        class: 'sub',
        text: 'Discord shows statuses for apps. You make your own free app once, and its name is what people see after "Playing".',
      }),
      h(
        'ol',
        { class: 'steps' },
        h(
          'li',
          {},
          h(
            'button',
            { onclick: () => openLink('https://discord.com/developers/applications') },
            'Open the Discord Developer Portal',
          ),
        ),
        h('li', { text: 'Sign in if it asks, then click "New Application" at the top right.' }),
        h('li', { text: 'Type a name, like Legend or Gaming. You can change it later.' }),
        h('li', { text: 'Tick the box and click Create.' }),
      ),
      nav(false, () => {
        step = 2;
        render();
      }),
    ];
  } else if (step === 2) {
    const inp = h('input', {
      id: 'f-setup-id',
      value: st.appId || '',
      placeholder: 'Paste it here',
      inputmode: 'numeric',
      maxlength: 24,
      oninput: e => {
        st.appId = e.target.value.replace(/\D/g, '');
        if (e.target.value !== st.appId) e.target.value = st.appId;
        save();
        const good = /^\d{17,20}$/.test(st.appId);
        msg.className = 'check-msg ' + (good ? 'good' : st.appId ? 'bad' : '');
        msg.textContent = good ? 'That looks right.' : st.appId ? 'An Application ID is 17 to 20 numbers.' : '';
        nextBtn.disabled = !good;
      },
    });
    const msg = h('p', {
      class: 'check-msg ' + (ok ? 'good' : st.appId ? 'bad' : ''),
      role: 'status',
      text: ok ? 'That looks right.' : st.appId ? 'An Application ID is 17 to 20 numbers.' : '',
    });
    const nm = h('input', {
      value: st.appName || '',
      placeholder: 'The name you typed, like Legend',
      maxlength: 40,
      oninput: e => {
        st.appName = e.target.value.trim();
        save();
        preview();
      },
    });
    const n = nav(
      true,
      () => {
        step = 3;
        render();
      },
      ok,
    );
    const nextBtn = n.querySelector('.primary');
    body = [
      h('h3', { text: 'Copy its Application ID' }),
      h('p', {
        class: 'sub',
        text: 'Your new app opens on the General Information page. Under "Application ID", click Copy, then paste it here.',
      }),
      h('label', { for: 'f-setup-id', text: 'Application ID' }),
      inp,
      msg,
      h('label', { text: 'App name (only for the preview here)', style: 'margin-top:14px' }),
      nm,
      n,
    ];
  } else {
    const picks = S.store.profiles.filter(x => x.launcher !== 'prism:game').slice(0, 8);
    body = [
      h('h3', { text: 'Pick your first status' }),
      h('p', { class: 'sub', text: 'You can change any of it later.' }),
      h(
        'div',
        { class: 'starter' },
        picks.map(x =>
          h(
            'button',
            {
              class: x.id === sel ? 'on' : null,
              onclick: () => {
                sel = x.id;
                render();
              },
            },
            h('img', { src: iconSrc(x), alt: '' }),
            h('span', { text: x.name }),
          ),
        ),
      ),
      h('p', { class: 'sub tight', text: 'Make sure the Discord app is open on this PC.' }),
      nav(
        true,
        async () => {
          page = 'profile';
          st.setupDone = true;
          await go();
        },
        !!sel,
        'Show it on Discord',
      ),
    ];
  }
  return h(
    'div',
    { class: 'page setup' },
    h(
      'div',
      { class: 'titlebar' },
      h('h2', { class: 'title', text: 'Set up' }),
      h('div', { class: 'setup-r' }, step === 1 ? langPicker() : null, dots),
    ),
    h('div', { class: 'box' }, body),
  );
}

// ---- Your links: saved once in Settings, added to any profile with one click
const LINK_KINDS = [
  ['github', 'GitHub', 'My GitHub', 'https://github.com/yourname'],
  ['youtube', 'YouTube', 'My YouTube', 'https://www.youtube.com/@yourname'],
  ['tiktok', 'TikTok', 'My TikTok', 'https://www.tiktok.com/@yourname'],
  ['twitch', 'Twitch', 'Watch on Twitch', 'https://www.twitch.tv/yourname'],
  ['kick', 'Kick', 'Watch on Kick', 'https://kick.com/yourname'],
  ['x', 'X', 'My X', 'https://x.com/yourname'],
  ['instagram', 'Instagram', 'My Instagram', 'https://www.instagram.com/yourname'],
  ['steam', 'Steam', 'My Steam', 'https://steamcommunity.com/id/yourname'],
  ['site', 'Website', 'My website', 'https://example.com'],
];
const linkOf = k => (S.store.links || []).find(l => l.kind === k && l.url);
function quickLinks(p) {
  const saved = LINK_KINDS.filter(([k]) => linkOf(k));
  if (!saved.length)
    return h(
      'p',
      { class: 'sub tight quick-empty' },
      'Links you save in Settings can be added here with one click.',
      ' ',
      h(
        'a',
        {
          href: '#',
          onclick: e => {
            e.preventDefault();
            page = 'settings';
            openSec.add('links');
            render();
          },
        },
        'Open Settings',
      ),
    );
  const put = ([k, , label]) => {
    const url = linkOf(k).url;
    if ([p.button1Url, p.button2Url].includes(url)) {
      toast('That button is already there');
      return;
    }
    if (!(p.button1 || '').trim()) {
      p.button1 = label;
      p.button1Url = url;
    } else if (!(p.button2 || '').trim()) {
      p.button2 = label;
      p.button2Url = url;
    } else {
      toast('Both buttons are in use. Clear one first.');
      return;
    }
    save();
    render();
    toast(label + ' added');
  };
  return h(
    'div',
    { class: 'quick' },
    h('span', { class: 'quick-l', text: 'Add with one click:' }),
    saved.map(x => h('button', { class: 'chip-btn', onclick: () => put(x) }, '+ ', h('span', { text: x[2] }))),
  );
}
function linksBox(st) {
  st.links = st.links || [];
  const row = ([k, name, , ph]) => {
    const cur = st.links.find(l => l.kind === k);
    const inp = h('input', {
      id: 'f-link-' + k,
      value: cur ? cur.url : '',
      placeholder: ph,
      maxlength: 256,
      inputmode: 'url',
      oninput: e => {
        const v = e.target.value.trim();
        st.links = st.links.filter(l => l.kind !== k);
        if (v) st.links.push({ kind: k, url: v });
        bad.hidden = !v || /^https:\/\//i.test(v);
        save();
      },
    });
    const bad = h('small', { class: 'bad-link', hidden: !cur || /^https:\/\//i.test(cur.url), text: 'Start it with https://' });
    return h('div', {}, h('label', { for: 'f-link-' + k }, name, bad), inp);
  };
  const rows = [];
  for (let i = 0; i < LINK_KINDS.length; i += 2)
    rows.push(h('div', { class: 'row' }, row(LINK_KINDS[i]), LINK_KINDS[i + 1] ? row(LINK_KINDS[i + 1]) : h('div')));
  return section(
    'links',
    'Your links',
    'Saved once, then added to any profile as a button',
    st.links.length ? String(st.links.length) : '',
    rows,
  );
}

function settingsPage() {
  const st = S.store;
  const inp = (key, ph, max) =>
    h('input', {
      value: st[key] || '',
      placeholder: ph,
      maxlength: max,
      oninput: e => {
        st[key] = e.target.value.trim();
        save();
        preview();
      },
    });
  const portal = h(
    'a',
    {
      href: '#',
      class: 'notr',
      onclick: e => {
        e.preventDefault();
        openLink('https://discord.com/developers/applications');
      },
    },
    'discord.com/developers/applications',
  );
  return h(
    'div',
    { class: 'page' },
    h('div', { class: 'titlebar' }, h('h2', { class: 'title', text: 'Settings' })),
    h(
      'div',
      { class: 'box' },
      h('h3', { text: 'Your Discord application' }),
      h(
        'div',
        { class: 'row' },
        h('div', {}, h('label', { text: 'Application ID' }), inp('appId', 'Paste it here', 20)),
        h('div', {}, h('label', { text: 'Its name (for the preview only)' }), inp('appName', 'My Status', 40)),
      ),
      h(
        'button',
        {
          onclick: () => {
            page = 'setup';
            step = 1;
            render();
          },
        },
        'Walk me through it',
      ),
    ),
    h(
      'div',
      { class: 'box' },
      h('h3', { text: 'Look and language' }),
      Themes.picker(),
      h('div', { class: 'th-pick' }, h('div', { class: 'th-label', text: 'Language' }), langPicker()),
    ),
    h(
      'div',
      { class: 'box' },
      h('h3', { text: 'Start-up and tray' }),
      toggle('Show my last status when this app opens', st.autoApply, v => {
        st.autoApply = v;
        save();
      }),
      toggle('Keep running in the tray when I close the window', st.tray !== false, v => {
        st.tray = v;
        save();
        setTimeout(refresh, 600);
      }),
      h('p', { class: 'sub tight', text: 'Needed for statuses that switch by themselves.' }),
    ),
    h(
      'div',
      { class: 'secs' },
      linksBox(st),
      rotateBox(st),
      shareBox(),
      section(
        'art',
        'Upload the built-in pictures',
        'Only for poetry, studying and the others drawn for this app',
        '',
        h(
          'ol',
          { class: 'steps' },
          h('li', {}, h('button', { onclick: exportArt }, 'Save the pictures to a folder')),
          h('li', {}, 'Open the Discord Developer Portal and click your app:', ' ', portal),
          h('li', { text: 'Go to Rich Presence, then Art Assets, and upload them with the same names.' }),
          h('li', { text: 'Save. New pictures can take a few minutes to show up on Discord.' }),
        ),
      ),
    ),
    aboutBox(),
  );
}

const EVERY = [
  [20, '20 seconds'],
  [30, '30 seconds'],
  [60, '1 minute'],
  [120, '2 minutes'],
  [300, '5 minutes'],
  [600, '10 minutes'],
  [1800, '30 minutes'],
];
function rotateBox(st) {
  const r = st.rotate || (st.rotate = { on: false, every: 60, ids: [] });
  r.ids = r.ids || [];
  const sel = h(
    'select',
    {
      id: 'f-every',
      onchange: e => {
        r.every = +e.target.value;
        save();
      },
    },
    EVERY.map(([v, t]) => h('option', { value: v, selected: (r.every || 60) === v }, t)),
  );
  return section(
    'turns',
    'Take turns',
    'Switch between profiles on a timer',
    r.on ? 'On' : '',
    toggle('Take turns showing these profiles', r.on, v => {
      r.on = v;
      save();
      render();
    }),
    h(
      'div',
      { class: 'row one', style: 'margin-top:10px' },
      h('div', {}, h('label', { for: 'f-every', text: 'Switch every' }), sel),
    ),
    h(
      'div',
      { class: 'picks' },
      st.profiles.map(p =>
        h(
          'label',
          { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: r.ids.includes(p.id),
            onchange: e => {
              r.ids = e.target.checked ? [...r.ids, p.id] : r.ids.filter(x => x !== p.id);
              save();
            },
          }),
          p.name || 'Untitled',
        ),
      ),
    ),
    r.on && r.ids.length < 2 ? h('p', { class: 'note', text: 'Tick at least two profiles.' }) : null,
  );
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
    const keep = [
      'name',
      'icon',
      'type',
      'show',
      'details',
      'state',
      'largeImage',
      'largeText',
      'smallImage',
      'smallText',
      'timer',
      'timerMode',
      'timerEnd',
      'partySize',
      'partyMax',
      'button1',
      'button1Url',
      'button2',
      'button2Url',
      'detailsUrl',
      'stateUrl',
      'largeUrl',
      'launcher',
    ];
    const p = {};
    for (const k of keep) if (k in o) p[k] = typeof o[k] === 'string' ? o[k].slice(0, 512) : o[k];
    return p;
  } catch {
    return null;
  }
}
async function shareProfile() {
  const code = encodeCode(prof());
  try {
    await navigator.clipboard.writeText(code);
    toast('Share code copied');
  } catch {
    window.prompt(I18n.f('Copy this share code:'), code);
  }
}
function shareBox() {
  const ta = h('textarea', { id: 'f-code', rows: 3, placeholder: 'LP1:…', 'aria-label': 'Share code' });
  return section(
    'code',
    'Add a profile from a share code',
    '',
    '',
    ta,
    h(
      'div',
      { style: 'margin-top:8px' },
      h(
        'button',
        {
          onclick: () => {
            const p = decodeCode(ta.value);
            if (!p) {
              toast('That share code does not work');
              return;
            }
            p.id = newId(p.name);
            p.name = (p.name || 'Shared profile').slice(0, 40);
            S.store.profiles.push(p);
            sel = p.id;
            page = 'profile';
            save();
            render();
            toast('Profile added');
          },
        },
        'Add profile',
      ),
    ),
  );
}

const REPO = 'https://github.com/legendn121/LegendPressence';
function aboutBox() {
  const link = (u, t) =>
    h(
      'a',
      {
        href: '#',
        onclick: e => {
          e.preventDefault();
          openLink(u);
        },
      },
      t,
    );
  return h(
    'div',
    { class: 'about' },
    h(
      'p',
      {},
      `Legend Presence ${S.version}. Made by Legend.`,
      ' ',
      h('span', { class: 'mail notr', text: 'LegendN121121@gmail.com' }),
    ),
    h('p', {
      text: 'Free and open source under the MIT License. Your profiles stay on this PC, and the app never asks for your Discord password or token. Not affiliated with Discord.',
    }),
    h(
      'p',
      { class: 'links' },
      link(REPO + '/blob/main/PRIVACY.md', 'Privacy policy'),
      link(REPO + '/blob/main/TERMS.md', 'Terms of use'),
      link(REPO, 'Source code'),
      link(REPO + '/releases', 'Updates'),
    ),
    h(
      'button',
      {
        onclick: async () => {
          await api('/api/quit', {});
          document.body.replaceChildren(h('p', { class: 'closed', text: 'Closed. Your status is off.' }));
        },
      },
      'Stop and close the app',
    ),
  );
}

function preview() {
  const p = page === 'profile' ? prof() : S.store.profiles.find(x => x.id === (S.active || sel));
  if (!p) return;
  const type = (TYPES.find(t => t[0] === p.type) || TYPES[0])[1];
  const appName = S.store.appName || I18n.f('Your app name');
  const det = fillText(p.details);
  let stt = fillText(p.state);
  if (p.launcher === 'prism:game' && p.showServer && gameNow().server) stt = serverLine(gameNow().server);
  const shown = p.show === 2 ? det || appName : p.show === 1 ? stt || appName : appName;
  $('#pvUser').textContent = S.user || I18n.f('You');
  $('#pvLine').replaceChildren(h('span', { text: type }), ' ', h('span', { class: 'notr', text: shown }));
  $('#pvHead').textContent = type;
  $('#pvName').textContent = appName;
  $('#pvDetails').textContent = det;
  $('#pvState').textContent =
    stt + (stt && p.partySize > 0 && p.partyMax >= p.partySize ? ' ' + I18n.f('({0} of {1})', p.partySize, p.partyMax) : '');
  const big = artSrc(p.largeImage),
    small = artSrc(p.smallImage);
  const bi = $('#pvBig');
  bi.style.visibility = big ? 'visible' : 'hidden';
  if (big) bi.src = big;
  bi.alt = big ? fillText(p.largeText) || 'Big picture' : '';
  bi.title = fillText(p.largeText);
  $('#pvSmall').alt = small ? fillText(p.smallText) || 'Small picture' : '';
  $('#pvSmall').title = fillText(p.smallText);
  const si = $('#pvSmall');
  si.style.display = small && big ? '' : 'none';
  if (small) si.src = small;
  $('#pvDetails').classList.toggle('link', !!(p.details && p.detailsUrl));
  $('#pvState').classList.toggle('link', !!(p.state && p.stateUrl));
  const btns = [
    [fillText(p.button1), p.button1Url],
    [fillText(p.button2), p.button2Url],
  ].filter(b => (b[0] || '').trim());
  const srv = gameNow().server;
  if (p.launcher === 'prism:game' && p.serverButton && srv && srv !== 'Singleplayer' && srv !== 'a server' && btns.length < 2)
    btns.push([I18n.f('Server: {0}', srv).slice(0, 32), 'https://mcsrvstat.us/server/' + encodeURIComponent(srv)]);
  $('#pvButtons').replaceChildren(
    ...btns.map(([t, u]) => h('button', { text: t, title: u || 'No link yet', onclick: () => openLink(u) })),
  );
  $('#pvHint').textContent = btns.length
    ? 'Click a button here to test its link. On Discord, only other people see your buttons.'
    : '';
  $('#pvTime').dataset.on = p.timer ? '1' : '';
  tick();
}
function tick() {
  const t = $('#pvTime');
  if (!t) return;
  if (!t.dataset.on) {
    t.textContent = '';
    return;
  }
  const p = prof();
  const now = Math.floor(Date.now() / 1000);
  const f = n => String(n).padStart(2, '0');
  const fmt = s => (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + f(Math.floor(s / 60) % 60) + ':' + f(s % 60);
  const mode = p ? p.timerMode || '' : '';
  if (mode === 'end') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(p.timerEnd || '');
    if (!m) {
      t.textContent = 'Pick a time to count down to';
      return;
    }
    const d = new Date();
    d.setHours(+m[1], +m[2], 0, 0);
    if (d <= new Date()) d.setDate(d.getDate() + 1);
    t.textContent = `${fmt(Math.max(0, Math.floor(d / 1000) - now))} left`;
    return;
  }
  let start = S.active && p && S.active === p.id && S.start ? S.start : now;
  if (p && p.launcher === 'prism:game' && S.game && S.game.since) start = S.game.since;
  if (mode === 'clock') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    start = Math.floor(d / 1000);
  }
  t.textContent = `${fmt(Math.max(0, now - start))} elapsed`;
}

async function exportArt() {
  const r = await api('/api/export-art', {});
  toast(r.ok ? 'Saved. The folder is open.' : r.message || 'Could not save the pictures');
}
async function openLink(u) {
  u = (u || '').trim();
  if (!/^https:\/\//i.test(u)) {
    toast('Add a link that starts with https:// first');
    return;
  }
  const r = await api('/api/open', { url: u });
  toast(r.ok ? 'Opened in your browser' : r.message || 'Could not open the link');
}
function newId(base) {
  return (
    (base || 'profile')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 20) +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}
function addProfile() {
  const p = {
    id: newId('profile'),
    name: 'New profile',
    icon: 'legend',
    type: 0,
    show: 2,
    details: '',
    state: '',
    largeImage: 'legend',
    timer: true,
  };
  S.store.profiles.push(p);
  sel = p.id;
  page = 'profile';
  save();
  render();
}
function duplicate() {
  const p = prof();
  const c = { ...p, id: newId(p.name), name: p.name + ' copy' };
  S.store.profiles.push(c);
  sel = c.id;
  save();
  render();
  toast('Duplicated');
}
function remove() {
  const p = prof();
  if (!p || !confirmDelete(p)) return;
  S.store.profiles = S.store.profiles.filter(x => x.id !== p.id);
  sel = (S.store.profiles[0] || {}).id;
  save();
  render();
  toast('Deleted');
}
function confirmDelete(p) {
  return window.confirm(I18n.f('Delete the "{0}" profile?', p.name));
}

async function go() {
  clearTimeout(saveT);
  await api('/api/save', S.store);
  const btn = $('#go');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  const r = await api('/api/apply', { id: sel });
  btn.disabled = false;
  setState(r.state);
  S.error = r.error;
  render();
  if (r.ok) toast('Now showing on Discord');
}

// ---- Picture library
let libFor = null,
  libCat = 'All';
const BUILTIN = 'Built-in';
function libItems() {
  const builtin = ART.map(a => ({ name: a[0].toUpperCase() + a.slice(1), cat: BUILTIN, url: a, src: `art/${a}.png` }));
  return [...Logos.all.map(l => ({ ...l, src: l.url })), ...builtin];
}
function openLib(p, key) {
  libFor = { p, key };
  $('#libTitle').textContent =
    key === 'icon' ? 'Pick a profile icon' : key === 'smallImage' ? 'Pick a small badge' : 'Pick a big picture';
  $('#libSearch').value = '';
  drawLib();
  $('#lib').showModal();
  setTimeout(() => $('#libSearch').focus(), 30);
}
function drawLib() {
  const q = $('#libSearch').value.trim().toLowerCase();
  const cats = ['All', ...Logos.cats, BUILTIN];
  $('#libCats').replaceChildren(
    ...cats.map(c =>
      h(
        'button',
        {
          class: c === libCat ? 'on' : null,
          'aria-pressed': c === libCat ? 'true' : 'false',
          onclick: () => {
            libCat = c;
            drawLib();
          },
        },
        c,
      ),
    ),
  );
  const cur = libFor ? libFor.p[libFor.key] || '' : '';
  const list = libItems().filter(
    x =>
      (libCat === 'All' || x.cat === libCat) &&
      (!q || x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q) || I18n.t(x.name).toLowerCase().includes(q)),
  );
  $('#libGrid').replaceChildren(
    ...(list.length
      ? list.map(x =>
          h(
            'button',
            { class: x.url === cur ? 'on' : null, title: `${I18n.t(x.name)} (${I18n.t(x.cat)})`, onclick: () => pickLib(x) },
            h('span', { class: 'th' }, h('img', { src: x.src, alt: '', loading: 'lazy' })),
            h('span', { text: x.name }),
          ),
        )
      : [
          h('p', {
            class: 'empty',
            text: 'Nothing matches. You can still paste any https picture link in the box under the picture.',
          }),
        ]),
  );
}
function pickLib(x) {
  const { p, key } = libFor;
  const old = p[key];
  p[key] = x.url;
  if (key === 'largeImage') {
    if (!p.largeText || p.largeText === (Logos.byUrl(old) || {}).name) p.largeText = x.cat === BUILTIN ? p.largeText : x.name;
    if (!p.icon || p.icon === old || p.icon === 'legend') p.icon = x.url; // the profile icon follows the big picture
  }
  $('#lib').close();
  save();
  render();
  toast(x.name + ' picked');
}
$('#libSearch').oninput = drawLib;
$('#libClose').onclick = () => $('#lib').close();
$('#lib').addEventListener('click', e => {
  if (e.target === $('#lib')) $('#lib').close();
});

// ---- Dock: the mouse wheel scrolls sideways
function popTile(id) {
  const t = document.querySelector(`#profiles .tile[data-id="${id}"]`);
  if (!t) return;
  t.classList.add('pop');
  t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  setTimeout(() => t.classList.remove('pop'), 400);
}
$('#profiles').addEventListener(
  'wheel',
  e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  },
  { passive: false },
);
$('#go').onclick = go;
$('#stop').onclick = async () => {
  const r = await api('/api/clear', {});
  setState(r.state);
  toast('Status removed');
};
$('#add').onclick = addProfile;
$('#settingsBtn').onclick = () => {
  page = 'settings';
  render();
};
setInterval(tick, 1000);
setInterval(async () => {
  await api('/api/ping', {});
  const st = await api('/api/state');
  S.connected = st.connected;
  S.active = st.active;
  S.start = st.start;
  S.user = st.user;
  const g = JSON.stringify(st.game || null);
  if (g !== JSON.stringify(S.game || null)) {
    S.game = st.game;
    render();
  }
  if (st.error !== S.error) {
    S.error = st.error;
    render();
  } else {
    const pill = $('#pill');
    pill.className = 'pill' + (S.active ? (S.connected ? ' on' : ' off') : '');
  }
}, 5000);
window.addEventListener('pagehide', () => navigator.sendBeacon('/api/bye'));
api('/api/ping', {})
  .then(() => api('/api/state'))
  .then(st => {
    setState(st);
    if (!st.store.appId) {
      page = 'setup';
      step = 1;
      render();
    }
  });
