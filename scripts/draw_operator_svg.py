"""Рисует экран оператора 1920×1080 (16:9) в SVG для переноса в Figma.

Результат: docs/figma/operator-1920x1080.svg. Вкладка «Точки» открыта; данные
для вкладок «Проблемы» и «Новые» оставлены в VARIANTS на случай, если понадобятся.
"""
from pathlib import Path
from xml.sax.saxutils import escape

OUTDIR = Path(__file__).resolve().parent.parent / 'docs' / 'figma'
C = {
    'ink': '#0b1f1a', 'ink2': '#3b4f49', 'muted': '#74867f', 'line': '#e3e9e6', 'bg': '#eef2f0',
    'surface': '#ffffff', 'brand': '#0f766e', 'brand2': '#14b8a6', 'brandInk': '#063b35',
    'ok': '#12a150', 'warn': '#f59e0b', 'danger': '#e5484d', 'approx': '#3b82f6',
    'pending': '#8b5cf6', 'revisit': '#d6409f', 'none': '#f59e0b', 'shared': '#e5484d', 'confirmed': '#12a150',
}
out = []


def rect(x, y, w, h, fill, r=0, stroke=None, op=None, name=None, dash=None):
    a = f' id="{escape(name)}"' if name else ''
    s = f' stroke="{stroke}" stroke-width="1"' if stroke else ''
    o = f' fill-opacity="{op}"' if op is not None else ''
    d = f' stroke-dasharray="{dash}"' if dash else ''
    out.append(f'<rect{a} x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{o}{s}{d}/>')


def text(x, y, s, size=14, weight=400, fill='ink', family='Inter', anchor='start'):
    out.append(f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" '
               f'fill="{C.get(fill, fill)}" text-anchor="{anchor}">{escape(s)}</text>')


def pin(x, y, color, num=''):
    out.append(f'<g id="Маркер"><path d="M{x} {y+39}C{x} {y+39} {x+13} {y+24.5} {x+13} {y+15}A13 13 0 0 0 {x-13} {y+15}'
               f'C{x-13} {y+24.5} {x} {y+39} {x} {y+39}Z" fill="{color}" stroke="#fff" stroke-width="2.5"/>')
    if num:
        text(x, y + 19, num, 11, 700, 'surface', anchor='middle')
    out.append('</g>')


def chip(x, y, label, color):
    w = 22 + len(label) * 6.6
    rect(x, y, w, 24, color, 12, op=0.12)
    out.append(f'<circle cx="{x+12}" cy="{y+12}" r="4" fill="{color}"/>')
    text(x + 21, y + 16, label, 12, 600, color)
    return w


def button(x, y, w, label, kind):
    fill = {'primary': C['brand'], 'ghost': C['surface']}[kind]
    rect(x, y, w, 44, fill, 14, stroke=C['line'] if kind == 'ghost' else None)
    text(x + w / 2, y + 27, label, 14, 600, 'surface' if kind == 'primary' else 'ink', anchor='middle')


W, H = 1600, 900  # рисуем в 1600×900 и масштабируем ×1.2 → 1920×1080 (16:9)
SCALE, OW, OH = 1.2, 1920, 1080
DX = 160  # насколько шире карта, чем в 1440-версии
VARIANTS = {
    'points': dict(
        file='operator-1-points.svg', name='06 · Оператор', tab='Точки',
        queue_title='Точки на проверке', queue_hint=('Новые координаты от экипажей.', 'Откройте и примите решение.'),
        rows=[('4', 'P-000014 · мкр. Демо-1, 63', 'Юг · 9 м · 14:32', False),
              ('5', 'P-000021 · ул. Учебная, 2', 'Центр · сдвиг 186 м · 11 м · 13:05', True),
              ('1', 'P-000059 · мкр. Демо-2, 2', 'Север · сдвиг 4,8 км · 7 м · 12:40', False)],
        num='P-000021', sub='ул. Учебная, 2 · Центр · Перевозчик 1', chip=('У оператора', 'pending'),
        stamp='P-000021 · 21.12 13:05 · 53.25612, 69.40180 · ±11 м',
        metrics=[('Точность', '11 м', 'ok'), ('Сдвиг', '186 м', 'warn'), ('Резкость', 'хорошая', 'ok')],
        checks=[('✓  Точность ≤ 20 м', 'ok'), ('✓  Фото приложено, снято на месте', 'ok'),
                ('!  Сдвиг 186 м — в пределах ошибки реестра (≤ 400 м)', 'warn'),
                ('✓  Комментарий: «Площадка за ТЦ, у шлагбаума»', 'ok')],
        placeholder='Причина обязательна при возврате (от 5 символов)',
        buttons=('Вернуть на выезд', 'Принять в реестр ✓'), map='shift'),
    'issues': dict(
        file='operator-2-issues.svg', name='07 · Оператор · Проблема', tab='Проблемы',
        queue_title='Проблемы с площадками', queue_hint=('Экипаж не нашёл площадку или не смог', 'к ней подъехать.'),
        rows=[('4', 'P-000014 · мкр. Демо-1, 63', 'Юг · адрес не совпадает · 14:40', True),
              ('2', 'P-000007 · ул. Примерная, 14', 'Юг · нет доступа (шлагбаум) · 11:20', False)],
        num='P-000014', sub='мкр. Демо-1, 63 · Юг · Перевозчик 1', chip=('Проблема', 'issue'),
        stamp='P-000014 · 21.12 14:40 · 53.24702, 69.41301 · ±8 м',
        metrics=[('Причина', 'адрес', 'warn'), ('Точность', '8 м', 'ok'), ('Вывоз', 'каждый день', 'ink2')],
        checks=[('!  Адрес не совпадает с реестром', 'warn'),
                ('✓  Фото места приложено', 'ok'),
                ('✓  Экипаж был в 12 м от старой точки', 'ok'),
                ('Комментарий: «Дом 63 снесён, контейнеры у дома 65 —', 'ink2'),
                ('может, это они?»', 'ink2')],
        placeholder='Что делать с площадкой: решение и причина',
        buttons=('Вернуть на выезд', 'Подтвердить исключение ✓'), map='issue'),
    'new': dict(
        file='operator-3-new.svg', name='08 · Оператор · Новая площадка', tab='Новые',
        queue_title='Заявки на новые площадки', queue_hint=('Площадки, которых нет в реестре.', 'Заведите номер в CRM или отклоните.'),
        rows=[('—', 'Заявка · ул. Учебная, 4', 'Центр · 3 контейнера · 12 м · 15:02', True)],
        num='Новая площадка', sub='ул. Учебная, 4, за магазином · Перевозчик 1', chip=('Заявка', 'pending'),
        stamp='Новая · 21.12 15:02 · 53.25190, 69.39844 · ±12 м',
        metrics=[('Точность', '12 м', 'ok'), ('Контейнеров', '3', 'ink2'), ('Ближайшая', '38 м', 'warn')],
        checks=[('✓  Точность ≤ 20 м', 'ok'), ('✓  Фото приложено, снято на месте', 'ok'),
                ('!  В 38 м есть площадка P-000021 — не дубль ли?', 'warn'),
                ('✓  Перевозчик указан: Перевозчик 1', 'ok')],
        placeholder='Номер в CRM или причина отказа',
        buttons=('Отклонить', 'Завести в CRM ✓'), map='new'),
}


def draw(v):
    out.clear()
    out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{OW}" height="{OH}" viewBox="0 0 {OW} {OH}">')
    out.append('<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
               f'<stop offset="0" stop-color="{C["brand2"]}"/><stop offset="1" stop-color="{C["brandInk"]}"/></linearGradient>'
               '<linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#94a89a"/>'
               '<stop offset="1" stop-color="#47574f"/></linearGradient></defs>')
    out.append(f'<g transform="scale({SCALE})">')
    rect(0, 0, W, H, C['bg'], name=v['name'])
    # Topbar
    rect(24, 14, 36, 36, 'url(#g)', 12)
    text(42, 38, 'К', 16, 800, 'surface', 'Manrope', 'middle')
    text(70, 31, 'Контур', 19, 800, 'ink', 'Manrope')
    text(70, 46, 'уточнение координат площадок', 11, 400, 'muted')
    rect(680, 12, 240, 40, C['surface'], 14, stroke=C['line'])
    text(740, 37, 'Обходчик', 13, 600, 'ink2', anchor='middle')
    rect(802, 16, 114, 32, C['ink'], 10)
    text(859, 37, 'Оператор · 6', 13, 600, 'surface', anchor='middle')
    button(1270 + DX, 10, 146, 'Выгрузить CSV', 'ghost')
    # Tabs + zone progress
    x = 24
    for label, n in [('Точки', '3'), ('Проблемы', '2'), ('Новые', '1'), ('История', '9')]:
        on = label == v['tab']
        w = 50 + len(label) * 7.6
        rect(x, 70, w, 36, C['ink'] if on else C['surface'], 12, stroke=None if on else C['line'])
        text(x + 14, 93, label, 13, 600, 'surface' if on else 'ink2')
        rect(x + w - 30, 79, 20, 18, C['surface'] if on else C['bg'], 9, op=0.2 if on else None)
        text(x + w - 20, 92, n, 11, 700, 'surface' if on else 'ink2', anchor='middle')
        x += w + 8
    x = 900 + DX
    for z, val in [('Север', 4), ('Юг', 2), ('Восток', 1), ('Запад', 1), ('Центр', 1)]:
        w = 62 + len(z) * 7
        rect(x, 74, w, 28, C['surface'], 10, stroke=C['line'])
        text(x + 10, 92, z, 12, 500, 'ink2')
        text(x + w - 10, 92, f'{val}/12', 12, 700, 'brand', anchor='end')
        x += w + 8
    # Queue
    rect(24, 122, 360, 754, C['surface'], 18, stroke=C['line'], name='Очередь')
    text(44, 156, v['queue_title'], 18, 800, 'ink', 'Manrope')
    text(44, 178, v['queue_hint'][0], 12, 400, 'muted')
    text(44, 194, v['queue_hint'][1], 12, 400, 'muted')
    y = 214
    for rank, title, det, sel in v['rows']:
        rect(40, y, 328, 66, C['surface'], 16, stroke=C['line'])
        if sel:
            out.append(f'<rect x="40" y="{y}" width="328" height="66" rx="16" fill="none" stroke="{C["brand"]}" stroke-width="2"/>')
        rect(54, y + 17, 32, 32, C['bg'], 10)
        text(70, y + 38, rank, 13, 700, 'ink2', anchor='middle')
        text(98, y + 29, title, 13, 600)
        text(98, y + 48, det, 12, 400, 'muted')
        y += 76
    # Map
    rect(400, 122, 600 + DX, 754, '#edf0e8', 18, stroke=C['line'], name='Карта (подложка OSM)')
    out.append('<g id="Дороги">')
    for (x1, y1, w1, h1) in [(400, 260, 760, 18), (400, 500, 760, 22), (400, 720, 760, 14), (520, 122, 16, 754),
                             (730, 122, 22, 754), (920, 122, 14, 754), (1080, 122, 16, 754), (400, 370, 760, 8)]:
        rect(x1, y1, w1, h1, '#ffffff')
    out.append('</g>')
    rect(780, 560, 150, 110, '#cce6c7', 14, name='Парк')
    for k, px, py in [('shared', 860, 180), ('approx', 560, 620), ('confirmed', 960, 700), ('revisit', 470, 300)]:
        pin(px, py, C[k])
    rect(416, 138, 470, 40, C['surface'], 12)
    if v['map'] == 'shift':
        out.append(f'<circle id="Радиус зачёта 100 м" cx="630" cy="410" r="110" fill="{C["approx"]}" fill-opacity="0.08" '
                   f'stroke="{C["approx"]}" stroke-width="1.5" stroke-dasharray="6 5"/>')
        out.append(f'<line id="Сдвиг 186 м" x1="630" y1="410" x2="800" y2="320" stroke="{C["ink2"]}" stroke-width="2" stroke-dasharray="6 4"/>')
        rect(705, 352, 64, 22, C['surface'], 8)
        text(737, 367, '186 м', 12, 700, 'ink2', anchor='middle')
        out.append(f'<circle id="Старая точка реестра" cx="630" cy="410" r="7" fill="#fff" stroke="{C["approx"]}" stroke-width="3"/>')
        out.append(f'<circle id="Точность 11 м" cx="800" cy="320" r="22" fill="{C["pending"]}" fill-opacity="0.15"/>')
        pin(800, 282, C['pending'])
        pin(940, 420, C['none'])
        legend = [('○ старая точка', 'approx'), ('● новая точка экипажа', 'pending'), ('- - радиус зачёта 100 м', 'approx')]
    elif v['map'] == 'issue':
        out.append(f'<circle id="Где был экипаж ±8 м" cx="660" cy="430" r="20" fill="#64748b" fill-opacity="0.18"/>')
        out.append(f'<circle cx="660" cy="430" r="6" fill="#64748b" stroke="#fff" stroke-width="2"/>')
        pin(648, 386, C['none'], '4')
        rect(680, 360, 150, 24, C['surface'], 8)
        text(690, 377, 'точка реестра · 12 м', 12, 600, 'ink2')
        pin(940, 420, C['none'])
        legend = [('● точка из реестра', 'none'), ('● где был экипаж', '#64748b'), ('причина: адрес не совпадает', 'ink2')]
    else:
        out.append(f'<circle id="Заявка ±12 м" cx="700" cy="440" r="24" fill="{C["pending"]}" fill-opacity="0.15"/>')
        pin(700, 400, C['pending'], '+')
        pin(800, 282, C['none'], '5')
        out.append(f'<line x1="700" y1="440" x2="800" y2="320" stroke="{C["warn"]}" stroke-width="2" stroke-dasharray="6 4"/>')
        rect(720, 366, 120, 22, C['surface'], 8)
        text(780, 381, 'P-000021 · 38 м', 12, 700, 'warn', anchor='middle')
        legend = [('● новая площадка', 'pending'), ('● соседняя из реестра', 'none'), ('- - расстояние 38 м', 'warn')]
    x = 432
    for lab, col in legend:
        text(x, 162, lab, 12, 600, col)
        x += 22 + len(lab) * 6.6
    # Review panel
    out.append(f'<g transform="translate({DX} 0)">')
    rect(1016, 122, 400, 754, C['surface'], 18, stroke=C['line'], name='Решение')
    text(1036, 158, v['num'], 20, 800, 'ink', 'Manrope')
    text(1036, 178, v['sub'], 12, 400, 'muted')
    chip_col = {'pending': C['pending'], 'issue': '#64748b'}[v['chip'][1]]
    chip(1396 - (22 + len(v['chip'][0]) * 6.6), 142, v['chip'][0], chip_col)
    rect(1036, 196, 360, 170, 'url(#ph)', 14, name='Фото с места')
    rect(1036, 340, 360, 26, '#000000', 0, op=0.55)
    text(1046, 357, v['stamp'], 11, 500, 'surface')
    x = 1036
    for label, val, color in v['metrics']:
        rect(x, 380, 114, 54, C['bg'], 10)
        text(x + 10, 398, label, 10, 500, 'muted')
        text(x + 10, 422, val, 15, 800, color, 'Manrope')
        x += 123
    text(1036, 462, 'Автопроверка', 13, 600)
    y = 484
    for s, color in v['checks']:
        text(1036, y, s, 12, 500, color)
        y += 20
    text(1036, 600, 'Решение оператора', 13, 600)
    rect(1036, 612, 360, 84, C['surface'], 12, stroke=C['line'])
    text(1048, 636, v['placeholder'], 13, 400, 'muted')
    button(1036, 812, 150, v['buttons'][0], 'ghost')
    button(1194, 812, 202, v['buttons'][1], 'primary')
    out.append('</g></g></svg>')
    return '\n'.join(out)


def main():
    OUTDIR.mkdir(parents=True, exist_ok=True)
    v = VARIANTS['points']
    (OUTDIR / 'operator-1920x1080.svg').write_text(draw(v), encoding='utf-8')
    print(OUTDIR / 'operator-1920x1080.svg')


if __name__ == '__main__':
    main()
