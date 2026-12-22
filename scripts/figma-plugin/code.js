// Плагин «Kontur operator screen» для приложения Figma.
// 1) Цветовые переменные «Контур / цвета».
// 2) Доска «Компоненты · Контур»: Button, Tab, QueueRow, StatusChip, MapPin, PlatformRow,
//    RoleSwitch, ZoneChip, Field, RadioOption, BottomTab, FAB, MetricCard — с вариантами
//    и состояниями hover/click для прототипа.
// 3) Экран «06 · Оператор · Проверка» 1920×1080 из этих компонентов.
// Старые доска и экран оператора заменяются, экраны обходчика не трогаются.

const HEX = {
  ink: '#0b1f1a', ink2: '#3b4f49', muted: '#74867f', line: '#e3e9e6', bg: '#eef2f0', surface: '#ffffff',
  brand: '#0f766e', brandDark: '#0b5f58', brand2: '#14b8a6', brandInk: '#063b35',
  ok: '#12a150', warn: '#f59e0b', danger: '#e5484d', dangerDark: '#c93a3f', map: '#edf0e8', park: '#cce6c7',
};
const ST = {
  shared: ['Общая точка', '#e5484d'], none: ['Нет координат', '#f59e0b'], approx: ['Приблизительная', '#3b82f6'],
  revisit: ['Повторный выезд', '#d6409f'], pending: ['У оператора', '#8b5cf6'], issue: ['Проблема у оператора', '#64748b'],
  confirmed: ['Подтверждена', '#12a150'], excluded: ['Исключение', '#94a3b8'],
};
for (const k of Object.keys(ST)) HEX['st_' + k] = ST[k][1];

const rgb = (h) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
const V = {};
const varName = (k) => (k.startsWith('st_') ? 'status/' + k.slice(3) : 'color/' + k);

async function setupVariables() {
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  let col = cols.find((c) => c.name === 'Контур / цвета');
  if (!col) col = figma.variables.createVariableCollection('Контур / цвета');
  const mode = col.modes[0].modeId;
  const existing = await figma.variables.getLocalVariablesAsync('COLOR');
  for (const k of Object.keys(HEX)) {
    let v = existing.find((x) => x.name === varName(k) && x.variableCollectionId === col.id);
    if (!v) v = figma.variables.createVariable(varName(k), col, 'COLOR');
    v.setValueForMode(mode, Object.assign(rgb(HEX[k]), { a: 1 }));
    v.scopes = ['ALL_FILLS', 'STROKE_COLOR'];
    V[k] = v;
  }
}
function solid(k, opacity = 1) {
  const base = { type: 'SOLID', color: rgb(HEX[k] || k), opacity };
  // Полупрозрачные оттенки не привязываем: привязка к переменной сбрасывает прозрачность.
  return [V[k] && opacity >= 1 ? figma.variables.setBoundVariableForPaint(base, 'color', V[k]) : base];
}

const F = {};
async function loadFonts() {
  await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
  for (const [family, style] of [['Inter', 'Regular'], ['Inter', 'Medium'], ['Inter', 'Semi Bold'], ['Inter', 'Bold'], ['Manrope', 'ExtraBold']]) {
    try { await figma.loadFontAsync({ family, style }); F[family + style] = { family, style }; }
    catch (e) { F[family + style] = { family: 'Inter', style: 'Bold' }; }
  }
}
const FONT = { r: () => F.InterRegular, m: () => F.InterMedium, s: () => F['InterSemi Bold'], b: () => F.InterBold, h: () => F.ManropeExtraBold };

function T(chars, size, w = 'r', color = 'ink', name) {
  const t = figma.createText();
  t.fontName = FONT[w]();
  t.fontSize = size;
  t.characters = chars;
  t.fills = solid(color);
  if (name) t.name = name;
  return t;
}
function AL(dir, o = {}) {
  const f = figma.createFrame();
  f.layoutMode = dir;
  f.itemSpacing = o.gap || 0;
  const p = o.p || [0, 0, 0, 0];
  f.paddingTop = p[0]; f.paddingRight = p[1]; f.paddingBottom = p[2]; f.paddingLeft = p[3];
  f.primaryAxisSizingMode = 'AUTO';
  f.counterAxisSizingMode = 'AUTO';
  f.counterAxisAlignItems = o.align || 'MIN';
  if (o.justify) f.primaryAxisAlignItems = o.justify;
  f.fills = o.fill ? solid(o.fill) : [];
  if (o.stroke) { f.strokes = solid(o.stroke); f.strokeWeight = 1; }
  if (o.r) f.cornerRadius = o.r;
  f.clipsContent = false;
  if (o.name) f.name = o.name;
  return f;
}
function add(parent, child, h, v) {
  parent.appendChild(child);
  if (h) child.layoutSizingHorizontal = h;
  if (v) child.layoutSizingVertical = v;
  return child;
}
function spacer(parent, dir) {
  const s = figma.createFrame();
  s.name = 'spacer'; s.fills = []; s.resize(1, 1);
  parent.appendChild(s);
  if (dir === 'H') s.layoutSizingHorizontal = 'FILL'; else s.layoutSizingVertical = 'FILL';
  return s;
}
const shadow = [{ type: 'DROP_SHADOW', color: { r: 0.04, g: 0.12, b: 0.1, a: 0.06 }, offset: { x: 0, y: 8 }, radius: 24, spread: 0, visible: true, blendMode: 'NORMAL' }];
const change = (to) => ({ type: 'NODE', destinationId: to.id, navigation: 'CHANGE_TO', transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.15 }, preserveScrollPosition: false });
async function setReactions(node, list) { if (node.setReactionsAsync) await node.setReactionsAsync(list); else node.reactions = list; }

function comp(name, dir = 'HORIZONTAL') {
  const c = figma.createComponent();
  c.name = name;
  c.layoutMode = dir;
  c.primaryAxisSizingMode = 'AUTO';
  c.counterAxisSizingMode = 'AUTO';
  c.counterAxisAlignItems = 'CENTER';
  c.fills = [];
  return c;
}
function textProp(set, propName, def, layerName) {
  const key = set.addComponentProperty(propName, 'TEXT', def);
  for (const v of set.type === 'COMPONENT_SET' ? set.children : [set]) {
    for (const t of v.findAll((n) => n.type === 'TEXT' && n.name === layerName)) t.componentPropertyReferences = { characters: key };
  }
  return key;
}
function setText(inst, values) {
  const props = {};
  for (const k of Object.keys(inst.componentProperties)) {
    const base = k.split('#')[0];
    if (values[base] !== undefined) props[k] = values[base];
  }
  inst.setProperties(props);
  return inst;
}
const pick = (set, name) => set.children.find((n) => n.name === name);
function makeSet(list, parent, name) {
  const set = figma.combineAsVariants(list, parent);
  set.name = name;
  set.layoutMode = 'HORIZONTAL'; set.layoutWrap = 'WRAP';
  set.itemSpacing = 20; set.counterAxisSpacing = 20;
  set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO';
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 20;
  set.strokes = [{ type: 'SOLID', color: rgb('#8b5cf6') }]; set.strokeWeight = 1; set.dashPattern = [6, 4]; set.cornerRadius = 12;
  set.fills = [];
  return set;
}
async function hoverPair(set, base, hover) {
  await setReactions(pick(set, base), [{ trigger: { type: 'ON_HOVER' }, actions: [change(pick(set, hover))] }]);
}
async function hoverClick(set, def, hover, on) {
  await setReactions(pick(set, def), [
    { trigger: { type: 'ON_HOVER' }, actions: [change(pick(set, hover))] },
    { trigger: { type: 'ON_CLICK' }, actions: [change(pick(set, on))] },
  ]);
  await setReactions(pick(set, hover), [{ trigger: { type: 'ON_CLICK' }, actions: [change(pick(set, on))] }]);
}

function section(board, title, note) {
  const s = AL('VERTICAL', { gap: 12, name: title });
  add(board, s, 'FILL');
  s.appendChild(T(title, 20, 'h', 'ink'));
  if (note) s.appendChild(T(note, 13, 'r', 'muted'));
  return s;
}

// ---------- Компоненты
async function makeComponents(board) {
  const K = {};

  // Палитра (образцы цветов, привязанных к переменным)
  const pal = section(board, 'Цвета', 'Переменные «Контур / цвета»: color/* и status/*');
  const swRow = AL('HORIZONTAL', { gap: 12, name: 'Палитра' }); swRow.layoutWrap = 'WRAP';
  add(pal, swRow, 'FILL');
  for (const k of Object.keys(HEX)) {
    const sw = AL('VERTICAL', { gap: 6, name: varName(k) });
    const box = figma.createRectangle(); box.resize(88, 48); box.cornerRadius = 10; box.fills = solid(k); box.strokes = solid('line'); box.strokeWeight = 1;
    sw.appendChild(box);
    sw.appendChild(T(varName(k), 11, 'm', 'ink2'));
    swRow.appendChild(sw);
  }

  // Button
  const btnStyles = {
    primary: { default: ['brand', null, 'surface'], hover: ['brandDark', null, 'surface'] },
    ghost: { default: ['surface', 'line', 'ink'], hover: ['bg', 'ink2', 'ink'] },
    danger: { default: ['danger', null, 'surface'], hover: ['dangerDark', null, 'surface'] },
    disabled: { default: ['line', null, 'muted'], hover: ['line', null, 'muted'] },
  };
  const sb = section(board, 'Button', 'kind × state; при наведении меняет цвет');
  const btns = [];
  for (const kind of Object.keys(btnStyles)) for (const state of ['default', 'hover']) {
    const [fill, stroke, text] = btnStyles[kind][state];
    const c = comp(`kind=${kind}, state=${state}`);
    c.primaryAxisAlignItems = 'CENTER';
    c.paddingTop = c.paddingBottom = 16; c.paddingLeft = c.paddingRight = 26;
    c.cornerRadius = 16; c.fills = solid(fill);
    if (stroke) { c.strokes = solid(stroke); c.strokeWeight = 1; }
    c.appendChild(T('Кнопка', 17, 's', text, 'label'));
    btns.push(c);
  }
  K.btn = makeSet(btns, sb, 'Button');
  textProp(K.btn, 'Текст', 'Кнопка', 'label');
  for (const kind of ['primary', 'ghost', 'danger']) await hoverPair(K.btn, `kind=${kind}, state=default`, `kind=${kind}, state=hover`);

  // FAB
  const fabs = [];
  for (const state of ['default', 'hover']) {
    const c = comp(`state=${state}`);
    c.primaryAxisSizingMode = 'FIXED'; c.counterAxisSizingMode = 'FIXED'; c.resize(60, 60);
    c.primaryAxisAlignItems = 'CENTER'; c.cornerRadius = 30;
    c.fills = solid(state === 'hover' ? 'brandDark' : 'brand'); c.effects = shadow;
    c.appendChild(T('+', 30, 'm', 'surface', 'icon'));
    fabs.push(c);
  }
  K.fab = makeSet(fabs, sb, 'FAB · новая площадка');
  await hoverPair(K.fab, 'state=default', 'state=hover');

  // StatusChip
  const sc = section(board, 'StatusChip', 'Статусы площадок, как в приложении (lib/rules.ts)');
  const chips = [];
  for (const k of Object.keys(ST)) {
    const c = comp(`status=${k}`);
    c.itemSpacing = 8; c.paddingTop = c.paddingBottom = 6; c.paddingLeft = c.paddingRight = 12;
    c.cornerRadius = 999; c.fills = solid('st_' + k, 0.13);
    const dot = figma.createEllipse(); dot.name = 'dot'; dot.resize(8, 8); dot.fills = solid('st_' + k);
    c.appendChild(dot);
    c.appendChild(T(ST[k][0], 14, 's', 'st_' + k, 'label'));
    chips.push(c);
  }
  K.chip = makeSet(chips, sc, 'StatusChip');

  // MapPin
  const mp = section(board, 'MapPin', 'Маркер на карте, цвет по статусу, номер в маршруте — свойство «Номер»');
  const pins = [];
  for (const k of Object.keys(ST)) {
    const c = figma.createComponent();
    c.name = `status=${k}`;
    c.resize(34, 45); c.fills = []; c.clipsContent = false;
    const svg = figma.createNodeFromSvg('<svg width="34" height="45" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg"><path d="M15 38C15 38 28 24 28 15A13 13 0 0 0 2 15C2 24 15 38 15 38Z" fill="#000" stroke="#ffffff" stroke-width="2.5"/></svg>');
    const vec = svg.findOne((n) => n.type === 'VECTOR');
    c.appendChild(vec); svg.remove();
    vec.name = 'shape'; vec.x = 0; vec.y = 0; vec.resize(34, 45);
    vec.fills = solid('st_' + k);
    const num = T('1', 13, 'b', 'surface', 'number');
    c.appendChild(num);
    num.textAlignHorizontal = 'CENTER'; num.resize(34, num.height); num.x = 0; num.y = 9;
    pins.push(c);
  }
  K.pin = makeSet(pins, mp, 'MapPin');
  textProp(K.pin, 'Номер', '1', 'number');

  // Tab
  const tb = section(board, 'Tab', 'Вкладки оператора: наведение и клик делают вкладку активной');
  const tabs = [];
  for (const state of ['default', 'hover', 'active']) {
    const on = state === 'active';
    const c = comp(`state=${state}`);
    c.itemSpacing = 10; c.paddingTop = c.paddingBottom = 11; c.paddingLeft = c.paddingRight = 18;
    c.cornerRadius = 14; c.fills = solid(on ? 'ink' : state === 'hover' ? 'bg' : 'surface');
    if (!on) { c.strokes = solid(state === 'hover' ? 'ink2' : 'line'); c.strokeWeight = 1; }
    c.appendChild(T('Вкладка', 16, 's', on ? 'surface' : 'ink2', 'label'));
    const badge = AL('HORIZONTAL', { p: [2, 9, 2, 9], r: 999, name: 'badge' });
    badge.fills = solid(on ? 'surface' : 'bg', on ? 0.2 : 1);
    badge.appendChild(T('0', 13, 'b', on ? 'surface' : 'ink2', 'count'));
    c.appendChild(badge);
    tabs.push(c);
  }
  K.tab = makeSet(tabs, tb, 'Tab');
  textProp(K.tab, 'Текст', 'Вкладка', 'label');
  textProp(K.tab, 'Число', '0', 'count');
  await hoverClick(K.tab, 'state=default', 'state=hover', 'state=active');

  // RoleSwitch
  const roles = [];
  for (const role of ['crew', 'operator']) {
    const c = comp(`role=${role}`);
    c.itemSpacing = 4; c.paddingTop = c.paddingBottom = c.paddingLeft = c.paddingRight = 5;
    c.cornerRadius = 16; c.fills = solid('surface'); c.strokes = solid('line'); c.strokeWeight = 1;
    for (const [label, key] of [['Обходчик', 'crew'], ['Оператор', 'operator']]) {
      const on = key === role;
      const seg = AL('HORIZONTAL', { p: [10, 20, 10, 20], r: 12, name: label });
      if (on) seg.fills = solid('ink');
      seg.appendChild(T(label, 16, 's', on ? 'surface' : 'ink2', key === 'operator' ? 'operator-label' : 'crew-label'));
      c.appendChild(seg);
    }
    roles.push(c);
  }
  K.role = makeSet(roles, tb, 'RoleSwitch');
  textProp(K.role, 'Оператор', 'Оператор', 'operator-label');
  await setReactions(pick(K.role, 'role=crew'), [{ trigger: { type: 'ON_CLICK' }, actions: [change(pick(K.role, 'role=operator'))] }]);
  await setReactions(pick(K.role, 'role=operator'), [{ trigger: { type: 'ON_CLICK' }, actions: [change(pick(K.role, 'role=crew'))] }]);

  // ZoneChip
  const zc = comp('ZoneChip');
  zc.itemSpacing = 10; zc.paddingTop = zc.paddingBottom = 8; zc.paddingLeft = zc.paddingRight = 14;
  zc.cornerRadius = 12; zc.fills = solid('surface'); zc.strokes = solid('line'); zc.strokeWeight = 1;
  zc.appendChild(T('Зона', 14, 'm', 'ink2', 'zone'));
  zc.appendChild(T('0/12', 14, 'b', 'brand', 'progress'));
  tb.appendChild(zc);
  textProp(zc, 'Зона', 'Зона', 'zone');
  textProp(zc, 'Прогресс', '0/12', 'progress');
  K.zone = zc;

  // BottomTab
  const bts = [];
  for (const state of ['default', 'active']) {
    const on = state === 'active';
    const c = comp(`state=${state}`, 'VERTICAL');
    c.itemSpacing = 4; c.paddingTop = c.paddingBottom = 8; c.paddingLeft = c.paddingRight = 22;
    c.cornerRadius = 16; c.fills = on ? solid('brand', 0.12) : [];
    c.appendChild(T('☰', 16, 's', on ? 'brand' : 'muted', 'icon'));
    c.appendChild(T('Раздел', 12, 's', on ? 'brand' : 'muted', 'label'));
    bts.push(c);
  }
  K.bottomTab = makeSet(bts, tb, 'BottomTab · мобильная навигация');
  textProp(K.bottomTab, 'Текст', 'Раздел', 'label');
  textProp(K.bottomTab, 'Иконка', '☰', 'icon');
  await setReactions(pick(K.bottomTab, 'state=default'), [{ trigger: { type: 'ON_CLICK' }, actions: [change(pick(K.bottomTab, 'state=active'))] }]);

  // Строки списков
  const rs = section(board, 'Строки списков', 'QueueRow — очередь оператора, PlatformRow — маршрут обходчика');
  const rows = [];
  for (const state of ['default', 'hover', 'selected']) {
    const c = comp(`state=${state}`);
    c.primaryAxisSizingMode = 'FIXED'; c.resize(412, 80);
    c.itemSpacing = 14; c.paddingTop = c.paddingBottom = c.paddingLeft = c.paddingRight = 16;
    c.cornerRadius = 18; c.fills = solid(state === 'hover' ? 'bg' : 'surface');
    c.strokes = solid(state === 'selected' ? 'brand' : 'line'); c.strokeWeight = state === 'selected' ? 2 : 1;
    const rank = AL('HORIZONTAL', { r: 12, fill: state === 'hover' ? 'surface' : 'bg', name: 'rank', justify: 'CENTER', align: 'CENTER' });
    rank.primaryAxisSizingMode = 'FIXED'; rank.counterAxisSizingMode = 'FIXED'; rank.resize(40, 40);
    rank.appendChild(T('1', 15, 'b', 'ink2', 'rank-text'));
    c.appendChild(rank);
    const col = AL('VERTICAL', { gap: 4, name: 'text' });
    add(c, col, 'FILL');
    add(col, T('P-000000 · адрес', 16, 's', 'ink', 'title'), 'FILL');
    add(col, T('детали', 14, 'r', 'muted', 'details'), 'FILL');
    rows.push(c);
  }
  K.row = makeSet(rows, rs, 'QueueRow');
  textProp(K.row, 'Номер', '1', 'rank-text');
  textProp(K.row, 'Площадка', 'P-000000 · адрес', 'title');
  textProp(K.row, 'Детали', 'детали', 'details');
  await hoverClick(K.row, 'state=default', 'state=hover', 'state=selected');

  const prows = [];
  for (const state of ['default', 'hover']) {
    const c = comp(`state=${state}`, 'VERTICAL');
    c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'FIXED'; c.resize(343, 80);
    c.counterAxisAlignItems = 'MIN';
    c.itemSpacing = 8; c.paddingTop = c.paddingBottom = 14; c.paddingLeft = c.paddingRight = 14;
    c.cornerRadius = 16; c.fills = solid(state === 'hover' ? 'bg' : 'surface'); c.strokes = solid('line'); c.strokeWeight = 1;
    const top = AL('HORIZONTAL', { gap: 12, align: 'CENTER', name: 'top' });
    add(c, top, 'FILL');
    const rank = AL('HORIZONTAL', { r: 10, fill: state === 'hover' ? 'surface' : 'bg', name: 'rank', justify: 'CENTER', align: 'CENTER' });
    rank.primaryAxisSizingMode = 'FIXED'; rank.counterAxisSizingMode = 'FIXED'; rank.resize(32, 32);
    rank.appendChild(T('1', 13, 'b', 'ink2', 'rank-text'));
    top.appendChild(rank);
    const col = AL('VERTICAL', { gap: 2, name: 'text' });
    add(top, col, 'FILL');
    add(col, T('P-000000 · адрес', 14, 's', 'ink', 'title'), 'FILL');
    add(col, T('частота вывоза', 12, 'r', 'muted', 'details'), 'FILL');
    const st = pick(K.chip, 'status=none').createInstance(); st.name = 'status';
    c.appendChild(st);
    prows.push(c);
  }
  K.prow = makeSet(prows, rs, 'PlatformRow');
  textProp(K.prow, 'Номер', '1', 'rank-text');
  textProp(K.prow, 'Площадка', 'P-000000 · адрес', 'title');
  textProp(K.prow, 'Детали', 'частота вывоза', 'details');
  await hoverPair(K.prow, 'state=default', 'state=hover');

  // Поля и выбор
  const fs = section(board, 'Поля и выбор', 'Field — поле ввода, RadioOption — причина «Не нашли», MetricCard — показатель');
  const fields = [];
  for (const state of ['default', 'focus', 'error']) {
    const c = comp(`state=${state}`, 'VERTICAL');
    c.counterAxisSizingMode = 'FIXED'; c.resize(343, 70); c.counterAxisAlignItems = 'MIN'; c.itemSpacing = 8;
    c.appendChild(T('Подпись', 13, 's', 'ink2', 'label'));
    const box = AL('HORIZONTAL', { p: [12, 14, 12, 14], r: 12, fill: 'surface', stroke: state === 'focus' ? 'brand' : state === 'error' ? 'danger' : 'line', name: 'box' });
    if (state !== 'default') box.strokeWeight = 2;
    add(c, box, 'FILL');
    box.appendChild(T('Значение', 15, 'r', 'ink', 'value'));
    fields.push(c);
  }
  K.field = makeSet(fields, fs, 'Field');
  textProp(K.field, 'Подпись', 'Подпись', 'label');
  textProp(K.field, 'Значение', 'Значение', 'value');
  await setReactions(pick(K.field, 'state=default'), [{ trigger: { type: 'ON_CLICK' }, actions: [change(pick(K.field, 'state=focus'))] }]);

  const radios = [];
  for (const state of ['default', 'hover', 'selected']) {
    const on = state === 'selected';
    const c = comp(`state=${state}`);
    c.primaryAxisSizingMode = 'FIXED'; c.resize(343, 46);
    c.itemSpacing = 12; c.paddingLeft = c.paddingRight = 14;
    c.cornerRadius = 12; c.fills = on ? solid('danger', 0.07) : solid(state === 'hover' ? 'bg' : 'surface');
    c.strokes = solid(on ? 'danger' : 'line'); c.strokeWeight = 1;
    const ring = figma.createEllipse(); ring.name = 'radio'; ring.resize(18, 18);
    ring.fills = solid('surface'); ring.strokes = solid(on ? 'danger' : 'line'); ring.strokeWeight = on ? 5 : 2;
    c.appendChild(ring);
    c.appendChild(T('Причина', 15, on ? 's' : 'm', 'ink', 'label'));
    radios.push(c);
  }
  K.radio = makeSet(radios, fs, 'RadioOption');
  textProp(K.radio, 'Текст', 'Причина', 'label');
  await hoverClick(K.radio, 'state=default', 'state=hover', 'state=selected');

  const mc = comp('MetricCard', 'VERTICAL');
  mc.counterAxisAlignItems = 'MIN'; mc.itemSpacing = 4; mc.paddingTop = mc.paddingBottom = 12; mc.paddingLeft = mc.paddingRight = 14;
  mc.cornerRadius = 12; mc.fills = solid('bg');
  mc.appendChild(T('Показатель', 12, 'm', 'muted', 'label'));
  mc.appendChild(T('0', 20, 'h', 'ink', 'value'));
  fs.appendChild(mc);
  textProp(mc, 'Подпись', 'Показатель', 'label');
  textProp(mc, 'Значение', '0', 'value');
  K.metric = mc;

  return K;
}

// ---------- Экран оператора
async function buildOperator(K, ox, oy) {
  const btn = (kind, label) => setText(pick(K.btn, `kind=${kind}, state=default`).createInstance(), { 'Текст': label });
  const root = AL('VERTICAL', { gap: 20, p: [24, 32, 32, 32], fill: 'bg', name: '06 · Оператор · Проверка' });
  root.primaryAxisSizingMode = 'FIXED'; root.counterAxisSizingMode = 'FIXED';
  root.resize(1920, 1080); root.clipsContent = true; root.x = ox; root.y = oy;

  const top = AL('HORIZONTAL', { gap: 14, align: 'CENTER', name: 'Шапка' });
  add(root, top, 'FILL');
  const mark = AL('HORIZONTAL', { r: 14, justify: 'CENTER', align: 'CENTER', name: 'Логотип' });
  mark.primaryAxisSizingMode = 'FIXED'; mark.counterAxisSizingMode = 'FIXED'; mark.resize(48, 48);
  mark.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[1, 1, -0.5], [-1, 1, 0.5]], gradientStops: [{ position: 0, color: Object.assign(rgb(HEX.brand2), { a: 1 }) }, { position: 1, color: Object.assign(rgb(HEX.brandInk), { a: 1 }) }] }];
  mark.appendChild(T('К', 22, 'h', 'surface'));
  top.appendChild(mark);
  const brand = AL('VERTICAL', { gap: 2, name: 'Название' });
  brand.appendChild(T('Контур', 24, 'h', 'ink'));
  brand.appendChild(T('уточнение координат площадок', 13, 'r', 'muted'));
  top.appendChild(brand);
  spacer(top, 'H');
  top.appendChild(setText(pick(K.role, 'role=operator').createInstance(), { 'Оператор': 'Оператор · 6' }));
  spacer(top, 'H');
  top.appendChild(btn('ghost', 'Выгрузить CSV'));

  const tabsRow = AL('HORIZONTAL', { gap: 10, align: 'CENTER', name: 'Вкладки' });
  add(root, tabsRow, 'FILL');
  for (const [label, n, on] of [['Точки', '3', true], ['Проблемы', '2', false], ['Новые', '1', false], ['История', '9', false]]) {
    const inst = setText(pick(K.tab, on ? 'state=active' : 'state=default').createInstance(), { 'Текст': label, 'Число': n });
    inst.name = 'Вкладка ' + label;
    tabsRow.appendChild(inst);
  }
  spacer(tabsRow, 'H');
  tabsRow.appendChild(T('Прогресс по зонам', 14, 'm', 'muted'));
  for (const [z, val] of [['Север', 4], ['Юг', 2], ['Восток', 1], ['Запад', 1], ['Центр', 1]]) {
    const zi = setText(K.zone.createInstance(), { 'Зона': z, 'Прогресс': `${val}/12` }); zi.name = 'Зона ' + z;
    tabsRow.appendChild(zi);
  }

  const body = AL('HORIZONTAL', { gap: 20, name: 'Основная часть' });
  add(root, body, 'FILL', 'FILL');

  const q = AL('VERTICAL', { gap: 14, p: [24, 24, 24, 24], r: 22, fill: 'surface', stroke: 'line', name: 'Очередь' });
  q.effects = shadow;
  body.appendChild(q);
  q.resize(460, 100); q.layoutSizingHorizontal = 'FIXED'; q.layoutSizingVertical = 'FILL';
  add(q, T('Точки на проверке', 22, 'h', 'ink'), 'FILL');
  const hint = add(q, T('Новые координаты от экипажей. Откройте точку и примите решение.', 14, 'r', 'muted'), 'FILL');
  hint.textAutoResize = 'HEIGHT';
  for (const [r, t, d, sel] of [
    ['4', 'P-000014 · мкр. Демо-1, 63', 'Юг · 9 м · 14:32', false],
    ['5', 'P-000021 · ул. Учебная, 2', 'Центр · сдвиг 186 м · 11 м · 13:05', true],
    ['1', 'P-000059 · мкр. Демо-2, 2', 'Север · сдвиг 4,8 км · 7 м · 12:40', false],
  ]) {
    const inst = setText(pick(K.row, sel ? 'state=selected' : 'state=default').createInstance(), { 'Номер': r, 'Площадка': t, 'Детали': d });
    inst.name = t.split(' · ')[0];
    add(q, inst, 'FILL');
  }

  const map = figma.createFrame();
  map.name = 'Карта (подложка OSM)';
  map.fills = solid('map'); map.cornerRadius = 22; map.strokes = solid('line'); map.strokeWeight = 1; map.clipsContent = true;
  map.resize(836, 860);
  add(body, map, 'FILL', 'FILL');
  for (const [x, y, w, h] of [[0, 150, 2000, 22], [0, 420, 2000, 26], [0, 680, 2000, 16], [0, 290, 2000, 10], [140, 0, 18, 1200], [400, 0, 26, 1200], [620, 0, 18, 1200]]) {
    const r = figma.createRectangle(); r.name = 'Дорога'; r.resize(w, h); r.x = x; r.y = y; r.fills = solid('surface'); map.appendChild(r);
  }
  const park = figma.createRectangle(); park.name = 'Парк'; park.resize(150, 140); park.x = 460; park.y = 500; park.cornerRadius = 16; park.fills = solid('park'); map.appendChild(park);
  const zone = figma.createEllipse(); zone.name = 'Радиус зачёта 100 м'; zone.resize(300, 300); zone.x = 130; zone.y = 220;
  zone.fills = solid('st_approx', 0.08); zone.strokes = solid('st_approx'); zone.strokeWeight = 2; zone.dashPattern = [8, 6]; map.appendChild(zone);
  const shiftLine = figma.createNodeFromSvg(`<svg width="200" height="110" viewBox="0 0 200 110" xmlns="http://www.w3.org/2000/svg"><line x1="0" y1="110" x2="200" y2="0" stroke="${HEX.ink2}" stroke-width="2.5" stroke-dasharray="8 6"/></svg>`);
  shiftLine.name = 'Сдвиг 186 м'; map.appendChild(shiftLine); shiftLine.x = 280; shiftLine.y = 260;
  const shiftLabel = AL('HORIZONTAL', { p: [4, 10, 4, 10], r: 8, fill: 'surface', name: 'Подпись сдвига' });
  shiftLabel.appendChild(T('186 м', 14, 'b', 'ink2'));
  map.appendChild(shiftLabel); shiftLabel.x = 350; shiftLabel.y = 290;
  const oldPt = figma.createEllipse(); oldPt.name = 'Старая точка реестра'; oldPt.resize(18, 18); oldPt.x = 271; oldPt.y = 361;
  oldPt.fills = solid('surface'); oldPt.strokes = solid('st_approx'); oldPt.strokeWeight = 4; map.appendChild(oldPt);
  const acc = figma.createEllipse(); acc.name = 'Точность 11 м'; acc.resize(56, 56); acc.x = 452; acc.y = 232; acc.fills = solid('st_pending', 0.15); map.appendChild(acc);
  for (const [k, n, x, y] of [['pending', '5', 463, 214], ['shared', '1', 560, 90], ['approx', '', 200, 560], ['confirmed', '', 640, 700], ['revisit', '3', 70, 220], ['none', '4', 680, 380]]) {
    const p = setText(pick(K.pin, `status=${k}`).createInstance(), { 'Номер': n });
    p.name = k === 'pending' ? 'Новая точка экипажа' : 'Маркер · ' + ST[k][0];
    map.appendChild(p); p.x = x; p.y = y;
  }
  const legend = AL('HORIZONTAL', { gap: 22, p: [12, 18, 12, 18], r: 14, fill: 'surface', align: 'CENTER', name: 'Легенда' });
  legend.effects = shadow;
  for (const [label, c] of [['○ старая точка', 'st_approx'], ['● новая точка экипажа', 'st_pending'], ['- - радиус зачёта 100 м', 'st_approx']]) legend.appendChild(T(label, 14, 's', c));
  map.appendChild(legend); legend.x = 20; legend.y = 20;

  const rv = AL('VERTICAL', { gap: 18, p: [24, 24, 24, 24], r: 22, fill: 'surface', stroke: 'line', name: 'Решение' });
  rv.effects = shadow;
  body.appendChild(rv);
  rv.resize(520, 100); rv.layoutSizingHorizontal = 'FIXED'; rv.layoutSizingVertical = 'FILL';
  const head = AL('HORIZONTAL', { gap: 12, name: 'Заголовок' });
  add(rv, head, 'FILL');
  const ht = AL('VERTICAL', { gap: 4 });
  add(head, ht, 'FILL');
  ht.appendChild(T('P-000021', 26, 'h', 'ink'));
  ht.appendChild(T('ул. Учебная, 2 · Центр · Перевозчик 1', 14, 'r', 'muted'));
  head.appendChild(pick(K.chip, 'status=pending').createInstance());
  const photo = figma.createFrame();
  photo.name = 'Фото с места (клик — на весь экран)';
  photo.cornerRadius = 16; photo.clipsContent = true;
  photo.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[1, 0.3, 0], [-0.3, 1, 0]], gradientStops: [{ position: 0, color: { r: 0.58, g: 0.66, b: 0.6, a: 1 } }, { position: 1, color: { r: 0.28, g: 0.34, b: 0.31, a: 1 } }] }];
  photo.resize(472, 220);
  add(rv, photo, 'FILL');
  const stamp = AL('HORIZONTAL', { p: [8, 12, 8, 12], name: 'Штамп' });
  stamp.fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.55 }];
  stamp.appendChild(T('P-000021 · 21.12 13:05 · 53.25612, 69.40180 · ±11 м', 13, 'm', 'surface'));
  photo.appendChild(stamp);
  stamp.primaryAxisSizingMode = 'FIXED'; stamp.resize(472, stamp.height);
  stamp.x = 0; stamp.y = 220 - stamp.height;
  stamp.constraints = { horizontal: 'STRETCH', vertical: 'MAX' };
  const metrics = AL('HORIZONTAL', { gap: 10, name: 'Показатели' });
  add(rv, metrics, 'FILL');
  for (const [l, val] of [['Точность', '11 м'], ['Сдвиг', '186 м'], ['Резкость', 'хорошая']]) {
    const m = setText(K.metric.createInstance(), { 'Подпись': l, 'Значение': val }); m.name = l;
    add(metrics, m, 'FILL');
  }
  const checks = AL('VERTICAL', { gap: 8, name: 'Автопроверка' });
  add(rv, checks, 'FILL');
  checks.appendChild(T('Автопроверка', 16, 's', 'ink'));
  for (const [s, c] of [['✓  Точность ≤ 20 м', 'ok'], ['✓  Фото приложено, снято на месте', 'ok'], ['!  Сдвиг 186 м — в пределах ошибки реестра (≤ 400 м)', 'warn'], ['✓  Комментарий: «Площадка за ТЦ, у шлагбаума»', 'ok']]) {
    const t = add(checks, T(s, 14, 'm', c), 'FILL'); t.textAutoResize = 'HEIGHT';
  }
  const dec = setText(pick(K.field, 'state=default').createInstance(), { 'Подпись': 'Решение оператора', 'Значение': 'Причина обязательна при возврате (от 5 символов)' });
  dec.name = 'Решение оператора';
  add(rv, dec, 'FILL');
  spacer(rv, 'V');
  const actions = AL('HORIZONTAL', { gap: 12, name: 'Действия' });
  add(rv, actions, 'FILL');
  actions.appendChild(btn('ghost', 'Вернуть на выезд'));
  add(actions, btn('primary', 'Принять в реестр ✓'), 'FILL');
  return root;
}

async function main() {
  await loadFonts();
  await setupVariables();
  const page = figma.currentPage;
  let ox = 0, oy = 1000;
  for (const n of page.children.slice()) {
    if (n.name.startsWith('06 · Оператор')) { ox = n.x; oy = n.y; n.remove(); }
    else if (n.name === 'Компоненты · Оператор' || n.name === 'Компоненты · Контур') n.remove();
  }
  const board = AL('VERTICAL', { gap: 40, p: [40, 40, 40, 40], r: 24, fill: 'surface', name: 'Компоненты · Контур' });
  board.counterAxisSizingMode = 'FIXED'; board.resize(1600, 100);
  let right = 0;
  for (const n of page.children) if (n !== board) right = Math.max(right, n.x + n.width);
  board.x = Math.max(right, ox + 1920) + 200; board.y = 0;
  add(board, T('Компоненты «Контур»', 32, 'h', 'ink'), 'FILL');
  const K = await makeComponents(board);
  const root = await buildOperator(K, ox, oy);
  figma.currentPage.selection = [root];
  figma.viewport.scrollAndZoomIntoView([root, board]);
  figma.closePlugin('Готово: компоненты «Контур» и экран оператора');
}

main().catch((e) => figma.closePlugin('Ошибка: ' + (e && e.message ? e.message : String(e))));
