"""Генерирует BPMN-схему процесса «как будет» в двух форматах из одной раскладки:
process.bpmn (BPMN 2.0 с координатами, открывается в Camunda Modeler / bpmn.io)
и process-diagram.png (картинка для документов).

Учтены ответы руководителя: площадки заводит перевозчик в CRM, точки уточняют
экипажи перевозчика по маршрутному листу (GPS ≤ 20 м + обязательное фото),
оператор в конце проверяет результат и подтверждает новые площадки через CRM.
"""
from pathlib import Path
from xml.sax.saxutils import escape
import textwrap

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent / 'docs'
W, H = 1920, 900
LEFT, RIGHT, LABEL_W = 20, W - 20, 150

# ---------------- Раскладка ----------------
LANES = [
    ('Lane_Operator', 'Оператор (акимат)', 40, 320),
    ('Lane_Carrier', 'Перевозчик (CRM)', 320, 450),
    ('Lane_Crew', 'Экипаж перевозчика (обходчик, телефон)', 450, 730),
    ('Lane_System', 'Система контроля вывоза', 730, 880),
]

# id: (тип, дорожка, подпись, (x1, y1, x2, y2), стиль)
NODES = {
    'Event_Start': ('start', 'Lane_Operator', 'Старт', (200, 115, 240, 155), ''),
    'Task_Select': ('task', 'Lane_Operator', 'Сформировать список\nпо риску: общие точки →\nбез координат → приблиз.', (275, 95, 475, 175), ''),
    'Task_Route': ('task', 'Lane_Carrier', 'Включить площадки\nв маршрутный лист', (470, 350, 650, 415), ''),
    'Task_Arrive': ('task', 'Lane_Crew', 'Приехать к площадке\nпо маршруту, сверить\nномер и адрес', (650, 540, 820, 615), ''),
    'Gateway_Found': ('gateway', 'Lane_Crew', 'Площадка найдена?', (875, 552, 925, 602), ''),
    'Task_Point': ('task', 'Lane_Crew', '«Я на месте»: GPS ≤ 20 м\n+ обязательное чёткое фото', (980, 465, 1220, 525), ''),
    'Task_Issue': ('task', 'Lane_Crew', 'Сообщить проблему:\nпричина + комментарий', (980, 547, 1220, 607), 'red'),
    'Task_NewReq': ('task', 'Lane_Crew', 'Заявка на новую площадку:\nGPS + фото + адрес', (980, 639, 1220, 699), 'blue'),
    'Task_Review': ('task', 'Lane_Operator', 'Проверить фото, точность,\nсдвиг от старой точки', (1290, 110, 1480, 180), ''),
    'Gateway_Decision': ('gateway', 'Lane_Operator', 'Решение оператора', (1515, 120, 1565, 170), ''),
    'Task_ToCRM': ('task', 'Lane_Operator', 'Принять: внести\nкоординату в CRM (CSV)', (1622, 48, 1810, 103), ''),
    'Task_NewCRM': ('task', 'Lane_Operator', 'Завести новую\nплощадку в CRM', (1622, 118, 1810, 173), 'blue'),
    'Task_Exclude': ('task', 'Lane_Operator', 'Подтвердить исключение,\nисправить адрес в CRM', (1622, 188, 1810, 243), 'red'),
    'Event_Excluded': ('end', 'Lane_Operator', 'Исключение закрыто', (1695, 258, 1735, 298), ''),
    'Task_Return': ('task', 'Lane_Operator', 'Вернуть на повторный\nвыезд с причиной', (1080, 238, 1250, 300), 'red'),
    'Task_Recalc': ('task', 'Lane_System', 'Обновить геозону (100 м)\nи пересчитать вывозы', (1600, 770, 1850, 835), 'sys'),
    'Event_End': ('end', 'Lane_System', 'Ложные нарушения сняты', (1470, 782, 1510, 822), ''),
}

# id, откуда, куда, точки, подпись, позиция подписи
FLOWS = [
    ('Flow_1', 'Event_Start', 'Task_Select', [(240, 135), (275, 135)], None, None),
    ('Flow_2', 'Task_Select', 'Task_Route', [(375, 175), (375, 382), (470, 382)], None, None),
    ('Flow_3', 'Task_Route', 'Task_Arrive', [(650, 382), (780, 382), (780, 540)], None, None),
    ('Flow_4', 'Task_Arrive', 'Gateway_Found', [(820, 577), (875, 577)], None, None),
    ('Flow_Found', 'Gateway_Found', 'Task_Point', [(900, 552), (900, 495), (980, 495)], 'да', (908, 503)),
    ('Flow_NotFound', 'Gateway_Found', 'Task_Issue', [(925, 577), (980, 577)], 'нет', (933, 556)),
    ('Flow_New', 'Gateway_Found', 'Task_NewReq', [(900, 602), (900, 669), (980, 669)], 'не в реестре', (887, 676)),
    ('Flow_5', 'Task_Point', 'Task_Review', [(1220, 495), (1340, 495), (1340, 180)], None, None),
    ('Flow_6', 'Task_Issue', 'Task_Review', [(1220, 577), (1390, 577), (1390, 180)], None, None),
    ('Flow_7', 'Task_NewReq', 'Task_Review', [(1220, 669), (1440, 669), (1440, 180)], None, None),
    ('Flow_8', 'Task_Review', 'Gateway_Decision', [(1480, 145), (1515, 145)], None, None),
    ('Flow_Accept', 'Gateway_Decision', 'Task_ToCRM', [(1540, 120), (1540, 75), (1622, 75)], 'точка ок', (1550, 80)),
    ('Flow_NewOk', 'Gateway_Decision', 'Task_NewCRM', [(1565, 145), (1622, 145)], 'новая', (1576, 126)),
    ('Flow_Excl', 'Gateway_Decision', 'Task_Exclude', [(1540, 170), (1540, 215), (1622, 215)], 'не найдена', (1544, 220)),
    ('Flow_Ret', 'Gateway_Decision', 'Task_Return', [(1528, 158), (1528, 270), (1250, 270)], 'возврат', (1450, 276)),
    ('Flow_9', 'Task_Return', 'Task_Arrive', [(1080, 270), (720, 270), (720, 540)], 'повторный выезд', (728, 276)),
    ('Flow_10', 'Task_Exclude', 'Event_Excluded', [(1715, 243), (1715, 258)], None, None),
    ('Flow_11', 'Task_ToCRM', 'Task_Recalc', [(1810, 75), (1885, 75), (1885, 802), (1850, 802)], None, None),
    ('Flow_12', 'Task_NewCRM', 'Task_Recalc', [(1810, 145), (1845, 145), (1845, 770)], None, None),
    ('Flow_13', 'Task_Recalc', 'Event_End', [(1600, 802), (1510, 802)], None, None),
]


# ---------------- BPMN XML ----------------
def build_bpmn() -> str:
    tag = {'start': 'startEvent', 'end': 'endEvent', 'task': 'task', 'gateway': 'exclusiveGateway'}
    inc = {k: [] for k in NODES}
    out = {k: [] for k in NODES}
    for fid, s, t, *_ in FLOWS:
        out[s].append(fid)
        inc[t].append(fid)
    name = lambda s: escape(s.replace('\n', ' '), {'"': '&quot;'})
    x = ['<?xml version="1.0" encoding="UTF-8"?>',
         '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" '
         'xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" '
         'xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" '
         'xmlns:di="http://www.omg.org/spec/DD/20100524/DI" '
         'id="Definitions_CoordinateAudit" targetNamespace="https://example.edu/coordinate-audit">',
         '  <bpmn:collaboration id="Collab_CoordinateAudit">',
         '    <bpmn:participant id="Participant_Main" name="Уточнение координат контейнерных площадок" processRef="Process_CoordinateAudit" />',
         '  </bpmn:collaboration>',
         '  <bpmn:process id="Process_CoordinateAudit" name="Уточнение координат контейнерных площадок (как будет)" isExecutable="false">',
         '    <bpmn:laneSet id="LaneSet_Main">']
    for lid, lname, *_ in LANES:
        x.append(f'      <bpmn:lane id="{lid}" name="{name(lname)}">')
        x += [f'        <bpmn:flowNodeRef>{nid}</bpmn:flowNodeRef>' for nid, n in NODES.items() if n[1] == lid]
        x.append('      </bpmn:lane>')
    x.append('    </bpmn:laneSet>')
    for nid, (kind, _, label, _, _) in NODES.items():
        x.append(f'    <bpmn:{tag[kind]} id="{nid}" name="{name(label)}">')
        x += [f'      <bpmn:incoming>{f}</bpmn:incoming>' for f in inc[nid]]
        x += [f'      <bpmn:outgoing>{f}</bpmn:outgoing>' for f in out[nid]]
        x.append(f'    </bpmn:{tag[kind]}>')
    for fid, s, t, _, label, _ in FLOWS:
        nm = f' name="{name(label)}"' if label else ''
        x.append(f'    <bpmn:sequenceFlow id="{fid}"{nm} sourceRef="{s}" targetRef="{t}" />')
    x.append('  </bpmn:process>')
    x.append('  <bpmndi:BPMNDiagram id="Diagram_1">')
    x.append('    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Collab_CoordinateAudit">')
    x.append(f'      <bpmndi:BPMNShape id="Participant_Main_di" bpmnElement="Participant_Main" isHorizontal="true"><dc:Bounds x="{LEFT}" y="{LANES[0][2]}" width="{RIGHT - LEFT}" height="{LANES[-1][3] - LANES[0][2]}" /></bpmndi:BPMNShape>')
    for lid, _, top, bottom in LANES:
        x.append(f'      <bpmndi:BPMNShape id="{lid}_di" bpmnElement="{lid}" isHorizontal="true"><dc:Bounds x="{LEFT + 30}" y="{top}" width="{RIGHT - LEFT - 30}" height="{bottom - top}" /></bpmndi:BPMNShape>')
    for nid, (kind, _, _, (x1, y1, x2, y2), _) in NODES.items():
        marker = ' isMarkerVisible="true"' if kind == 'gateway' else ''
        x.append(f'      <bpmndi:BPMNShape id="{nid}_di" bpmnElement="{nid}"{marker}><dc:Bounds x="{x1}" y="{y1}" width="{x2 - x1}" height="{y2 - y1}" /></bpmndi:BPMNShape>')
    for fid, _, _, pts, _, _ in FLOWS:
        x.append(f'      <bpmndi:BPMNEdge id="{fid}_di" bpmnElement="{fid}">')
        x += [f'        <di:waypoint x="{px}" y="{py}" />' for px, py in pts]
        x.append('      </bpmndi:BPMNEdge>')
    x += ['    </bpmndi:BPMNPlane>', '  </bpmndi:BPMNDiagram>', '</bpmn:definitions>', '']
    return '\n'.join(x)

# ---------------- PNG ----------------
def build_png() -> Image.Image:
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    fdir = Path(r'C:\Windows\Fonts')
    f_lane = ImageFont.truetype(str(fdir / 'arialbd.ttf'), 17)
    f_task = ImageFont.truetype(str(fdir / 'arial.ttf'), 14)
    f_tag = ImageFont.truetype(str(fdir / 'arialbd.ttf'), 13)
    f_title = ImageFont.truetype(str(fdir / 'arialbd.ttf'), 20)
    navy, line, muted = '#0b3b33', '#3f6b5f', '#5d7269'
    fills = {'': '#e7f5f0', 'red': '#fdeeee', 'blue': '#e8f2fd', 'sys': '#eef2f0'}
    borders = {'': navy, 'red': '#b4373c', 'blue': '#1d5fa8', 'sys': navy}

    d.text((LEFT, 10), 'Процесс «как будет»: уточнение координат контейнерных площадок', font=f_title, fill=navy)
    for _, title, top, bottom in LANES:
        d.rectangle((LEFT, top, RIGHT, bottom), fill='#fbfdfc', outline='#c9d8d2', width=2)
        d.rectangle((LEFT, top, LEFT + LABEL_W, bottom), fill='#e9f1ee')
        d.line((LEFT + LABEL_W, top, LEFT + LABEL_W, bottom), fill='#c9d8d2', width=2)
        lines = textwrap.wrap(title, 13)
        yy = (top + bottom - len(lines) * 22) // 2
        for s in lines:
            d.text((LEFT + 12, yy), s, font=f_lane, fill=navy)
            yy += 22

    def arrow(pts, label, lxy):
        d.line(pts, fill=line, width=3, joint='curve')
        (px, py), (x, y) = pts[-2], pts[-1]
        if abs(x - px) >= abs(y - py):
            s = 1 if x > px else -1
            tip = [(x, y), (x - s * 11, y - 6), (x - s * 11, y + 6)]
        else:
            s = 1 if y > py else -1
            tip = [(x, y), (x - 6, y - s * 11), (x + 6, y - s * 11)]
        d.polygon(tip, fill=line)
        if label:
            tw = d.textlength(label, font=f_tag)
            d.rectangle((lxy[0] - 3, lxy[1] - 1, lxy[0] + tw + 3, lxy[1] + 16), fill='white')
            d.text(lxy, label, font=f_tag, fill='#1f5a4c')

    for _, _, _, pts, label, lxy in FLOWS:
        arrow(pts, label, lxy)

    for kind, _, label, (x1, y1, x2, y2), style in NODES.values():
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        if kind == 'task':
            d.rounded_rectangle((x1, y1, x2, y2), radius=12, fill=fills[style], outline=borders[style], width=2)
            rows = label.split('\n')
            yy = cy - len(rows) * 18 / 2
            for r in rows:
                tw = d.textlength(r, font=f_task)
                d.text((cx - tw / 2, yy), r, font=f_task, fill=navy)
                yy += 18
        elif kind == 'gateway':
            r = (x2 - x1) / 2
            pts = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
            d.polygon(pts, fill='#fff6dc', outline='#8b6d1f')
            d.line(pts + [pts[0]], fill='#8b6d1f', width=2)
            d.line((cx - 8, cy - 8, cx + 8, cy + 8), fill='#8b6d1f', width=3)
            d.line((cx - 8, cy + 8, cx + 8, cy - 8), fill='#8b6d1f', width=3)
            tw = d.textlength(label, font=f_tag)
            d.text((x1 - tw + 6, y2 + 14) if cy > 300 else (x1 - tw + 6, y1 - 32), label, font=f_tag, fill=muted)
        else:
            end = kind == 'end'
            d.ellipse((x1, y1, x2, y2), fill='white', outline=navy, width=4 if end else 2)
            tw = d.textlength(label, font=f_tag)
            d.text((cx - tw / 2, y2 + 6), label, font=f_tag, fill=muted)

    legend = [('#e7f5f0', navy, 'основной путь'), ('#fdeeee', '#b4373c', 'проблема / возврат'), ('#e8f2fd', '#1d5fa8', 'новая площадка')]
    lx = LEFT
    for fill, border, text in legend:
        d.rounded_rectangle((lx, H - 14, lx + 26, H - 2), radius=4, fill=fill, outline=border, width=2)
        d.text((lx + 32, H - 16), text, font=f_tag, fill=muted)
        lx += 60 + d.textlength(text, font=f_tag)
    return im


if __name__ == '__main__':
    (ROOT / 'process.bpmn').write_text(build_bpmn(), encoding='utf-8')
    build_png().save(ROOT / 'process-diagram.png', optimize=True)
    print('process.bpmn и process-diagram.png обновлены')
