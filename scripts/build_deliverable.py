from pathlib import Path
from xml.etree import ElementTree as ET
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT=Path(__file__).resolve().parent.parent/'docs'
source=ROOT/'requirements-and-process.md'
doc=Document()
sec=doc.sections[0]
sec.top_margin=Inches(.68);sec.bottom_margin=Inches(.68);sec.left_margin=Inches(.72);sec.right_margin=Inches(.72)
styles=doc.styles
for name in ['Normal','Title','Heading 1','Heading 2','Heading 3']:
    st=styles[name];st.font.name='Aptos';st._element.rPr.rFonts.set(qn('w:eastAsia'),'Aptos')
styles['Normal'].font.size=Pt(9.3);styles['Normal'].font.color.rgb=RGBColor(43,61,53)
styles['Normal'].paragraph_format.space_after=Pt(4);styles['Normal'].paragraph_format.line_spacing=1.08
for nm,size,color in [('Title',23,'183F35'),('Heading 1',16,'205B4E'),('Heading 2',12,'286B59'),('Heading 3',10,'405B50')]:
    st=styles[nm];st.font.size=Pt(size);st.font.bold=True;st.font.color.rgb=RGBColor.from_string(color)
    st.paragraph_format.space_before=Pt(10);st.paragraph_format.space_after=Pt(4);st.paragraph_format.keep_with_next=True
styles['Title'].paragraph_format.space_before=Pt(0);styles['Title'].paragraph_format.space_after=Pt(10)

def shade(cell, fill):
    tcPr=cell._tc.get_or_add_tcPr(); shd=OxmlElement('w:shd');shd.set(qn('w:fill'),fill);tcPr.append(shd)
def set_cell_border(cell):
    tcPr=cell._tc.get_or_add_tcPr(); borders=tcPr.first_child_found_in('w:tcBorders')
    if borders is None:borders=OxmlElement('w:tcBorders');tcPr.append(borders)
    for edge in ('top','left','bottom','right','insideH','insideV'):
        el=OxmlElement('w:'+edge);el.set(qn('w:val'),'single');el.set(qn('w:sz'),'4');el.set(qn('w:color'),'DCE5DE');borders.append(el)
def add_runs(p,text,bold=False):
    import re
    parts=re.split(r'(\*\*.*?\*\*|`[^`]+`)',text)
    for t in parts:
        if not t:continue
        if t.startswith('**') and t.endswith('**'):
            r=p.add_run(t[2:-2]);r.bold=True
        elif t.startswith('`') and t.endswith('`'):
            r=p.add_run(t[1:-1]);r.font.name='Consolas';r.font.size=Pt(8);r.font.color.rgb=RGBColor(47,96,77)
        else:p.add_run(t)

lines=source.read_text(encoding='utf-8').splitlines()
i=0; in_code=False; code=[]
while i<len(lines):
    line=lines[i]
    if line.startswith('!['):
        p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(str(ROOT/'process-diagram.png'),width=Inches(6.6))
        i+=1;continue
    if line.strip().startswith('```'):
        if not in_code:in_code=True;code=[]
        else:
            p=doc.add_paragraph();p.paragraph_format.left_indent=Inches(.18);p.paragraph_format.space_after=Pt(6)
            r=p.add_run('\n'.join(code));r.font.name='Consolas';r.font.size=Pt(7.1);r.font.color.rgb=RGBColor(55,70,63)
            pPr=p._p.get_or_add_pPr();shd=OxmlElement('w:shd');shd.set(qn('w:fill'),'F2F6F2');pPr.append(shd);in_code=False
        i+=1;continue
    if in_code:code.append(line);i+=1;continue
    if line.startswith('|'):
        rows=[]
        while i<len(lines) and lines[i].startswith('|'):
            row=[x.strip() for x in lines[i].strip('|').split('|')]
            if not all(set(x)<=set('-: ') for x in row):rows.append(row)
            i+=1
        if rows:
            n=max(map(len,rows));t=doc.add_table(rows=0,cols=n);t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=True
            for ri,row in enumerate(rows):
                cells=t.add_row().cells
                for j,c in enumerate(cells):
                    c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
                    val=row[j] if j<len(row) else '';p=c.paragraphs[0];p.paragraph_format.space_after=Pt(1);p.paragraph_format.line_spacing=1.0
                    add_runs(p,val)
                    for run in p.runs:run.font.size=Pt(7.4)
                    if ri==0:
                        shade(c,'245D4E')
                        for run in p.runs:run.font.bold=True;run.font.color.rgb=RGBColor(255,255,255)
                    elif ri%2==0:shade(c,'F4F7F4')
                    set_cell_border(c)
            doc.add_paragraph().paragraph_format.space_after=Pt(1)
        continue
    if not line.strip():i+=1;continue
    if line.startswith('# '):
        p=doc.add_paragraph(style='Title');add_runs(p,line[2:].strip())
    elif line.startswith('## '):
        p=doc.add_paragraph(style='Heading 1');add_runs(p,line[3:].strip())
    elif line.startswith('### '):
        p=doc.add_paragraph(style='Heading 2');add_runs(p,line[4:].strip())
    elif line.startswith('- '):
        p=doc.add_paragraph(style='List Bullet');p.paragraph_format.space_after=Pt(2);add_runs(p,line[2:].strip())
    elif len(line)>2 and line[0].isdigit() and line[1:3]=='. ':
        p=doc.add_paragraph(style='List Number');p.paragraph_format.space_after=Pt(2);add_runs(p,line[3:].strip())
    else:
        p=doc.add_paragraph();add_runs(p,line)
    i+=1

footer=sec.footer.paragraphs[0];footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
r=footer.add_run('КОНТУР  ·  ПРОЕКТНЫЙ ПАКЕТ  ·  17.12.2026');r.font.name='Aptos';r.font.size=Pt(7.5);r.font.color.rgb=RGBColor(122,140,129)
out=ROOT/'requirements-and-process.docx';doc.save(out)

# A browser-printable companion is kept alongside the editable Word copy.
import html, re
def inline_html(s):
    s=html.escape(s)
    s=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',r'<a href="\2">\1</a>',s)
    s=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',s)
    s=re.sub(r'`(.+?)`',r'<code>\1</code>',s)
    return s
html_parts=[];i=0;in_code=False;code=[]
while i<len(lines):
    line=lines[i]
    if line.startswith('!['):
        alt=line[2:line.find(']')];html_parts.append('<figure><img src="process-diagram.png" alt="'+html.escape(alt)+'"><figcaption>'+html.escape(alt)+'</figcaption></figure>');i+=1;continue
    if line.strip().startswith('```'):
        if not in_code:in_code=True;code=[]
        else:html_parts.append('<pre>'+html.escape('\n'.join(code))+'</pre>');in_code=False
        i+=1;continue
    if in_code:code.append(line);i+=1;continue
    if line.startswith('|'):
        rows=[]
        while i<len(lines) and lines[i].startswith('|'):
            row=[x.strip() for x in lines[i].strip('|').split('|')]
            if not all(set(x)<=set('-: ') for x in row):rows.append(row)
            i+=1
        html_parts.append('<table>'+''.join('<tr>'+''.join(('<th>' if ri==0 else '<td>')+inline_html(c)+('</th>' if ri==0 else '</td>') for c in row)+'</tr>' for ri,row in enumerate(rows))+'</table>');continue
    if not line.strip():i+=1;continue
    if line.startswith('# '):html_parts.append('<h1>'+inline_html(line[2:])+'</h1>')
    elif line.startswith('## '):html_parts.append('<h2>'+inline_html(line[3:])+'</h2>')
    elif line.startswith('### '):html_parts.append('<h3>'+inline_html(line[4:])+'</h3>')
    elif line.startswith('- '):html_parts.append('<p class="bullet">• '+inline_html(line[2:])+'</p>')
    elif len(line)>2 and line[0].isdigit() and line[1:3]=='. ':html_parts.append('<p class="bullet">'+inline_html(line[3:])+'</p>')
    else:html_parts.append('<p>'+inline_html(line)+'</p>')
    i+=1
page='''<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Уточнение координат — проектный пакет</title><style>
@page{size:A4;margin:15mm 16mm 17mm}*{box-sizing:border-box}body{font-family:Arial,"Segoe UI",sans-serif;color:#293b33;max-width:1000px;margin:32px auto;padding:0 24px;font-size:10pt;line-height:1.4}h1{font-size:24pt;line-height:1.1;color:#183f35;margin:0 0 18px}h2{font-size:16pt;color:#205b4e;margin:22px 0 8px;break-after:avoid}h3{font-size:12pt;color:#286b59;margin:14px 0 6px;break-after:avoid}p{margin:4px 0 8px}table{width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:8.3pt;break-inside:avoid}th{background:#245d4e;color:#fff;text-align:left}td,th{border:1px solid #dce5de;padding:5px 6px;vertical-align:top}tr:nth-child(even) td{background:#f4f7f4}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f6f2;border-left:3px solid #4d9279;padding:10px 12px;font:8pt Consolas,monospace;break-inside:avoid}.bullet{margin-left:13px}a{color:#286b59}figure{margin:12px 0;text-align:center;break-inside:avoid}figure img{width:100%;max-width:900px}figcaption{font-size:8pt;color:#6e8278}code{font:9pt Consolas;color:#2f604d}strong{color:#263f34}@media print{body{margin:0;padding:0;font-size:9.5pt}h2{margin-top:17px}table{font-size:7.6pt}thead{display:table-header-group}tr{break-inside:avoid}p{orphans:2;widows:2}}
</style></head><body>'''+''.join(html_parts)+'''<footer>КОНТУР · ПРОЕКТНЫЙ ПАКЕТ · 21.12.2026</footer></body></html>'''
(ROOT/'requirements-and-process.html').write_text(page,encoding='utf-8')

# process.bpmn и process-diagram.png генерирует draw_process_diagram.py.
