"""Собирает все макеты v2 в один SVG для вставки в Figma (Ctrl+V).

Верхний ряд: экраны обходчика 375×812 (01–05). Ниже экран оператора
1920×1080, его рисует draw_operator_svg.py (запускается сам).
Результат: docs/figma/kontur-v2-screens.svg (всё), kontur-v2-mobile.svg
(только обходчик), operator-1920x1080.svg и по файлу на каждый мобильный экран.
"""
import re
import subprocess
import sys
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
OUTDIR = HERE.parent / 'docs' / 'figma'
C = {
    'ink': '#0b1f1a', 'ink2': '#3b4f49', 'muted': '#74867f', 'line': '#e3e9e6', 'bg': '#eef2f0',
    'surface': '#ffffff', 'brand': '#0f766e', 'brand2': '#14b8a6', 'brandInk': '#063b35', 'hero': '#06251f',
    'ok': '#12a150', 'warn': '#f59e0b', 'danger': '#e5484d',
}
ST = {  # статусы площадок, как в coordinate-audit/src/lib/rules.ts
    'shared': ('Общая точка', '#e5484d'), 'none': ('Нет координат', '#f59e0b'),
    'approx': ('Приблизительная', '#3b82f6'), 'revisit': ('Повторный выезд', '#d6409f'),
    'pending': ('У оператора', '#8b5cf6'), 'issue': ('Проблема у оператора', '#64748b'),
    'confirmed': ('Подтверждена', '#12a150'), 'excluded': ('Исключение', '#94a3b8'),
}
W, H = 375, 812


class Screen:
    def __init__(self, name):
        self.name, self.o = name, []

    def add(self, s):
        self.o.append(s)

    def rect(self, x, y, w, h, fill, r=0, stroke=None, op=None, sw=1, dash=None, name=None):
        a = f' id="{escape(name)}"' if name else ''
        s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
        o = f' fill-opacity="{op}"' if op is not None else ''
        d = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<rect{a} x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{o}{s}{d}/>')

    def circle(self, cx, cy, r, fill, stroke=None, sw=1, op=None):
        s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
        o = f' fill-opacity="{op}"' if op is not None else ''
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"{o}{s}/>')

    def text(self, x, y, s, size=14, weight=400, fill='ink', family='Inter', anchor='start'):
        self.add(f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" '
                 f'fill="{C.get(fill, fill)}" text-anchor="{anchor}">{escape(s)}</text>')

    def chip(self, x, y, key, anchor='start'):
        label, color = ST[key]
        w = 26 + len(label) * 6.4
        if anchor == 'end':
            x -= w
        self.rect(x, y, w, 24, color, 12, op=0.13)
        self.circle(x + 12, y + 12, 4, color)
        self.text(x + 21, y + 16, label, 11.5, 600, color)

    def button(self, x, y, w, label, kind='primary', h=48):
        fill = {'primary': C['brand'], 'ghost': C['surface'], 'danger': C['danger']}[kind]
        self.rect(x, y, w, h, fill, 14, stroke=C['line'] if kind == 'ghost' else None)
        self.text(x + w / 2, y + h / 2 + 5, label, 15, 600, 'ink' if kind == 'ghost' else 'surface', anchor='middle')

    def pin(self, x, y, color, num=''):
        self.add(f'<path d="M{x} {y+39}C{x} {y+39} {x+13} {y+24.5} {x+13} {y+15}A13 13 0 0 0 {x-13} {y+15}'
                 f'C{x-13} {y+24.5} {x} {y+39} {x} {y+39}Z" fill="{color}" stroke="#fff" stroke-width="2.5"/>')
        if num:
            self.text(x, y + 19, num, 11, 700, 'surface', anchor='middle')

    def svg(self, ox=0, oy=0):
        body = '\n'.join(self.o)
        return (f'<g id="{escape(self.name)}" transform="translate({ox} {oy})">\n'
                f'<rect x="0" y="0" width="{W}" height="{H}" fill="{C["bg"]}"/>\n{body}\n</g>')


def topbar(s):
    s.rect(16, 14, 36, 36, 'url(#mg)', 12)
    s.text(34, 38, 'К', 16, 800, 'surface', 'Manrope', 'middle')
    s.rect(110, 14, 190, 36, C['surface'], 12, stroke=C['line'])
    s.rect(114, 18, 92, 28, C['ink'], 9)
    s.text(160, 37, 'Обходчик', 12.5, 600, 'surface', anchor='middle')
    s.text(253, 37, 'Оператор', 12.5, 600, 'ink2', anchor='middle')
    s.rect(311, 14, 48, 36, C['surface'], 12, stroke=C['line'])
    s.text(335, 37, 'CSV', 12, 700, 'ink2', anchor='middle')


def tabs(s, active):
    s.rect(0, 740, W, 72, C['surface'], 0, stroke=C['line'])
    for i, (label, icon) in enumerate([('Маршрут', '☰'), ('Карта', '◎')]):
        cx = 94 + i * 120
        on = label == active
        if on:
            s.rect(cx - 46, 750, 92, 30, C['brand'], 15, op=0.12)
        s.text(cx, 771, icon, 15, 600, 'brand' if on else 'muted', anchor='middle')
        s.text(cx, 798, label, 11.5, 600, 'brand' if on else 'muted', anchor='middle')
    s.circle(318, 722, 30, C['brand'])
    s.text(318, 732, '+', 30, 500, 'surface', anchor='middle')


def row(s, y, rank, title, det, key):
    s.rect(16, y, 343, 70, C['surface'], 16, stroke=C['line'])
    s.rect(28, y + 19, 32, 32, C['bg'], 10)
    s.text(44, y + 40, str(rank), 13, 700, 'ink2', anchor='middle')
    s.text(72, y + 30, title, 13.5, 600)
    s.circle(77, y + 46, 4, ST[key][1])
    s.text(86, y + 50, det, 11.5, 500, ST[key][1])


def screen_route():
    s = Screen('01 · Обходчик · Маршрут')
    topbar(s)
    s.rect(16, 64, 343, 124, 'url(#mh)', 22)
    s.add('<circle cx="72" cy="126" r="38" fill="none" stroke="#ffffff" stroke-opacity="0.15" stroke-width="8"/>')
    s.add(f'<circle cx="72" cy="126" r="38" fill="none" stroke="{C["brand2"]}" stroke-width="8" '
          'stroke-dasharray="36 203" transform="rotate(-90 72 126)" stroke-linecap="round"/>')
    s.text(72, 132, '15%', 17, 800, 'surface', 'Manrope', 'middle')
    s.text(128, 104, 'ЗОНА ЮГ · СЕГОДНЯ', 10.5, 700, '#7fd1c2')
    s.text(128, 128, '9 из 60 площадок', 19, 800, 'surface', 'Manrope')
    s.text(128, 148, 'уже в реестре с точкой', 13, 400, '#a7d8cf')
    s.text(128, 168, 'Осталось объехать: 51', 12, 600, '#a7d8cf')
    for i, (lab, val, col) in enumerate([('Без точки', '14', C['warn']), ('Неточные', '30', '#3b82f6'),
                                          ('Ждут оператора', '1', '#8b5cf6')]):
        x = 16 + i * 117
        s.rect(x, 200, 109, 62, C['surface'], 16, stroke=C['line'])
        s.text(x + 12, 222, lab, 11, 500, 'muted')
        s.text(x + 12, 248, val, 20, 800, col, 'Manrope')
    s.rect(16, 274, 343, 44, C['surface'], 14, stroke=C['line'])
    s.text(32, 301, '⌕', 15, 600, 'muted')
    s.text(52, 301, 'Номер площадки или адрес', 14, 400, 'muted')
    x = 16
    for lab, on in [('Все 60', True), ('Без точки 14', False), ('Общие 6', False), ('Неточные 30', False)]:
        w = 18 + len(lab) * 6.4
        s.rect(x, 330, w, 30, C['ink'] if on else C['surface'], 15, stroke=None if on else C['line'])
        s.text(x + w / 2, 350, lab, 12, 600, 'surface' if on else 'ink2', anchor='middle')
        x += w + 6
    s.rect(16, 372, 343, 36, C['surface'], 12, stroke=C['line'])
    s.rect(20, 376, 166, 28, C['brand'], 9, op=0.12)
    s.text(103, 395, 'По маршруту', 12.5, 600, 'brand', anchor='middle')
    s.text(272, 395, 'Ближайшие', 12.5, 600, 'ink2', anchor='middle')
    rows = [(1, 'P-000059 · мкр. Демо-2, 2', 'Общая точка с P-000060', 'shared'),
            (2, 'P-000007 · ул. Примерная, 14', 'Нет координат · каждый день', 'none'),
            (3, 'P-000031 · пр. Учебный, 8', 'Повторный выезд · фото нечёткое', 'revisit'),
            (4, 'P-000014 · мкр. Демо-1, 63', 'Нет координат · 1 раз в день', 'none')]
    for i, r in enumerate(rows):
        row(s, 420 + i * 78, *r)
    tabs(s, 'Маршрут')
    return s


def screen_map():
    s = Screen('02 · Обходчик · Карта')
    s.rect(0, 0, W, 740, '#edf0e8', name='Карта (подложка OSM)')
    for (x, y, w, h) in [(0, 180, 375, 16), (0, 420, 375, 20), (0, 610, 375, 12), (90, 0, 14, 740),
                         (240, 0, 20, 740), (0, 300, 375, 7)]:
        s.rect(x, y, w, h, '#ffffff')
    s.rect(270, 470, 90, 110, '#cce6c7', 14)
    s.rect(120, 220, 100, 60, '#e2e5dd', 8)
    topbar(s)
    s.rect(16, 64, 343, 40, C['surface'], 12, stroke=C['line'])
    s.text(30, 89, 'Зона Юг · 12 площадок · ваш маршрут', 12.5, 600, 'ink2')
    for k, x, y, n in [('shared', 60, 130, '1'), ('none', 170, 330, '2'), ('revisit', 300, 210, '3'),
                       ('none', 70, 470, '4'), ('approx', 200, 540, '5'), ('confirmed', 320, 380, ''),
                       ('pending', 130, 560, '')]:
        s.pin(x, y, ST[k][1], n)
    s.circle(160, 420, 34, '#3b82f6', op=0.14)
    s.circle(160, 420, 8, '#3b82f6', stroke='#ffffff', sw=3)
    s.rect(16, 620, 343, 72, C['surface'], 16, stroke=C['line'])
    x = 30
    for k in ['shared', 'none', 'approx']:
        s.circle(x + 5, 646, 5, ST[k][1])
        s.text(x + 15, 650, ST[k][0], 11, 600, 'ink2')
        x += 28 + len(ST[k][0]) * 6.3
    s.circle(35, 672, 5, ST['revisit'][1])
    s.text(45, 676, 'Повторный выезд', 11, 600, 'ink2')
    s.circle(165, 672, 5, '#3b82f6')
    s.text(175, 676, 'вы здесь · точность 9 м', 11, 600, 'ink2')
    tabs(s, 'Карта')
    return s


def sheet(s, y):
    s.rect(0, 0, W, H, C['ink'], op=0.45)
    s.rect(0, y, W, H - y + 30, C['surface'], 24)
    s.rect(W / 2 - 20, y + 8, 40, 4, C['line'], 2)


def screen_card():
    s = Screen('03 · Обходчик · Карточка площадки')
    topbar(s)
    sheet(s, 36)
    s.rect(16, 60, 44, 44, C['warn'], 12)
    s.text(70, 82, 'P-000014', 20, 800, 'ink', 'Manrope')
    s.text(70, 100, 'мкр. Демо-1, 63', 13, 400, 'muted')
    s.chip(359, 70, 'none', anchor='end')
    x = 16
    for lab in ['Юг', '4 контейнера', '1 раз в день', 'Перевозчик 1']:
        w = 20 + len(lab) * 6.6
        s.rect(x, 116, w, 26, C['bg'], 8)
        s.text(x + 10, 133, lab, 11.5, 500, 'ink2')
        x += w + 6
    s.rect(16, 152, 343, 50, C['warn'], 12, op=0.14)
    s.text(28, 172, 'Почему в маршруте: нет координат — вывоз не', 12, 500, '#8a5a00')
    s.text(28, 190, 'засчитывается никогда. Вывоз каждый день.', 12, 500, '#8a5a00')
    s.rect(16, 212, 343, 174, C['surface'], 18, stroke=C['line'])
    s.circle(42, 240, 12, C['ok'])
    s.text(42, 245, '✓', 13, 700, 'surface', anchor='middle')
    s.text(64, 236, 'Встаньте у контейнеров и нажмите', 14, 600)
    s.text(64, 254, '«Я на месте»', 14, 600)
    s.text(32, 282, 'Точность GPS', 12, 500, 'muted')
    s.text(343, 282, '9 м', 14, 800, 'ok', 'Manrope', 'end')
    s.rect(32, 292, 311, 8, C['bg'], 4)
    s.rect(32, 292, 250, 8, C['ok'], 4)
    s.rect(232, 288, 2, 16, C['ink'])
    s.text(32, 318, 'порог 20 м · замер 0:12 назад', 11, 400, 'muted')
    s.rect(32, 328, 150, 46, C['bg'], 10)
    s.text(42, 344, 'Координаты', 10, 500, 'muted')
    s.text(42, 364, '53.24718, 69.41276', 12.5, 700)
    s.rect(192, 328, 151, 46, C['bg'], 10)
    s.text(202, 344, 'Сдвиг', 10, 500, 'muted')
    s.text(202, 364, '—', 12.5, 700)
    s.rect(16, 396, 343, 140, C['surface'], 18, stroke=C['line'])
    s.circle(42, 424, 12, C['ok'])
    s.text(42, 429, '✓', 13, 700, 'surface', anchor='middle')
    s.text(64, 429, 'Сфотографируйте площадку', 14, 600)
    s.text(343, 429, 'обязательно', 11, 700, 'danger', anchor='end')
    s.rect(32, 448, 84, 70, 'url(#mph)', 10)
    s.rect(32, 504, 84, 14, '#000000', 0, op=0.55)
    s.text(36, 514, 'P-000014 · 14:32', 7.5, 600, 'surface')
    s.text(128, 470, 'Фото чёткое', 13, 700, 'ok')
    s.text(128, 490, '46 КБ · штамп номера, времени', 11, 400, 'muted')
    s.text(128, 506, 'и координат', 11, 400, 'muted')
    s.rect(16, 546, 343, 104, C['surface'], 18, stroke=C['line'])
    s.circle(42, 574, 12, C['brand'])
    s.text(42, 579, '3', 12, 700, 'surface', anchor='middle')
    s.text(64, 579, 'Комментарий', 14, 600)
    s.text(343, 579, 'по желанию', 11, 600, 'muted', anchor='end')
    s.rect(32, 594, 311, 44, C['surface'], 10, stroke=C['line'])
    s.text(44, 621, 'Контейнеры стоят во дворе, за аркой', 13, 400)
    y = 674
    for t in ['✓  Точность 9 м ≤ 20 м', '✓  Замер свежий', '✓  Фото приложено']:
        s.text(20, y, t, 12, 500, 'ok')
        y += 18
    s.button(16, 740, 112, 'Не нашли', 'ghost')
    s.button(136, 740, 223, 'Отправить оператору')
    return s


def screen_issue():
    s = Screen('04 · Обходчик · Не нашли / проблема')
    topbar(s)
    sheet(s, 150)
    s.text(16, 190, 'Не нашли площадку P-000014', 18, 800, 'ink', 'Manrope')
    s.text(16, 210, 'Оператор проверит и решит, что делать с точкой', 12.5, 400, 'muted')
    reasons = ['Нет контейнеров по адресу', 'Адрес не совпадает', 'Нет доступа (шлагбаум, двор)',
               'Площадка перенесена', 'Контейнеры другого перевозчика', 'Другое']
    for i, r in enumerate(reasons):
        y = 226 + i * 50
        on = i == 1
        s.rect(16, y, 343, 42, C['danger'] if on else C['surface'], 12, op=0.07 if on else None,
               stroke=C['danger'] if on else C['line'])
        s.circle(36, y + 21, 8, C['surface'], stroke=C['danger'] if on else C['line'], sw=2)
        if on:
            s.circle(36, y + 21, 4, C['danger'])
        s.text(54, y + 26, r, 13.5, 600 if on else 500, 'ink')
    s.text(16, 548, 'Что не так', 13, 600)
    s.rect(16, 558, 343, 70, C['surface'], 12, stroke=C['line'])
    s.text(28, 582, 'Дом 63 снесён, контейнеры у дома 65 —', 13, 400)
    s.text(28, 600, 'может, это они?', 13, 400)
    s.text(16, 648, 'Описание обязательно, от 5 символов. Точка уйдёт', 11.5, 400, 'muted')
    s.text(16, 664, 'оператору во вкладку «Проблемы».', 11.5, 400, 'muted')
    s.button(16, 740, 112, 'Отмена', 'ghost')
    s.button(136, 740, 223, 'Сообщить оператору', 'danger')
    return s


def screen_new():
    s = Screen('05 · Обходчик · Новая площадка')
    topbar(s)
    sheet(s, 90)
    s.text(16, 130, 'Новая площадка', 18, 800, 'ink', 'Manrope')
    s.text(16, 150, 'Её нет в реестре — оператор заведёт номер', 12.5, 400, 'muted')
    s.rect(16, 164, 343, 64, C['bg'], 14)
    s.text(28, 186, 'Точность GPS', 12, 500, 'muted')
    s.text(347, 186, '12 м', 14, 800, 'ok', 'Manrope', 'end')
    s.rect(28, 198, 319, 8, C['surface'], 4)
    s.rect(28, 198, 230, 8, C['ok'], 4)
    s.text(28, 222, '53.25190, 69.39844', 11, 600, 'ink2')
    s.rect(16, 238, 343, 52, C['warn'], 12, op=0.14)
    s.text(28, 259, 'В 38 м уже есть площадка P-000021.', 12, 600, '#8a5a00')
    s.text(28, 277, 'Проверьте, не она ли это.', 12, 500, '#8a5a00')
    y = 310
    for lab, val in [('Адрес или ориентир', 'ул. Учебная, 4, за магазином'), ('Контейнеров', '3'),
                     ('Перевозчик', 'Перевозчик 1')]:
        s.text(16, y, lab, 12, 600, 'ink2')
        s.rect(16, y + 8, 343, 42, C['surface'], 12, stroke=C['line'])
        s.text(28, y + 34, val, 13.5, 400)
        y += 68
    s.rect(16, y, 343, 92, C['brand'], 14, op=0.06, stroke=C['brand'], dash='6 5')
    s.text(187, y + 40, 'Сфотографировать площадку', 13.5, 600, 'brand', anchor='middle')
    s.text(187, y + 62, 'обязательно · со штампом координат', 11, 400, 'muted', anchor='middle')
    y += 104
    s.rect(16, y, 343, 42, C['surface'], 12, stroke=C['line'])
    s.text(28, y + 26, 'Комментарий (по желанию)', 13, 400, 'muted')
    s.button(16, 740, 112, 'Отмена', 'ghost')
    s.button(136, 740, 223, 'Отправить заявку')
    return s


DEFS = ('<defs>'
        f'<linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{C["brand2"]}"/>'
        f'<stop offset="1" stop-color="{C["brandInk"]}"/></linearGradient>'
        f'<linearGradient id="mh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{C["brand"]}"/>'
        f'<stop offset="1" stop-color="{C["hero"]}"/></linearGradient>'
        '<linearGradient id="mph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#94a89a"/>'
        '<stop offset="1" stop-color="#47574f"/></linearGradient></defs>')


def wrap(parts, w, h):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{DEFS}\n'
            + '\n'.join(parts) + '\n</svg>')


def main():
    subprocess.run([sys.executable, str(HERE / 'draw_operator_svg.py')], check=True, stdout=subprocess.DEVNULL)
    screens = [screen_route(), screen_map(), screen_card(), screen_issue(), screen_new()]
    gap = 80
    mobile = []
    for i, s in enumerate(screens):
        mobile.append(s.svg(i * (W + gap), 0))
        (OUTDIR / f'screen-0{i + 1}.svg').write_text(wrap([s.svg()], W, H), encoding='utf-8')
    (OUTDIR / 'kontur-v2-mobile.svg').write_text(wrap(mobile, 5 * W + 4 * gap, H), encoding='utf-8')
    inner = re.sub(r'^<svg[^>]*>\n?|</svg>\s*$', '',
                   (OUTDIR / 'operator-1920x1080.svg').read_text(encoding='utf-8').strip())
    op = f'<g id="06 · Оператор" transform="translate(0 1000)">\n{inner}\n</g>'
    path = OUTDIR / 'kontur-v2-screens.svg'
    path.write_text(wrap(mobile + [op], 1920 if 5 * W + 4 * gap < 1920 else 5 * W + 4 * gap, 2080), encoding='utf-8')
    print(path)


if __name__ == '__main__':
    main()
