from pathlib import Path
import re, html
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parent.parent/'docs'
lines=(ROOT/'requirements-and-process.md').read_text(encoding='utf-8').splitlines()
W,H=1240,1754;M=82;BOTTOM=1620
font_dir=Path(r'C:\Windows\Fonts')
fonts={'body':ImageFont.truetype(str(font_dir/'arial.ttf'),18),'small':ImageFont.truetype(str(font_dir/'arial.ttf'),15),'bold':ImageFont.truetype(str(font_dir/'arialbd.ttf'),18),'h1':ImageFont.truetype(str(font_dir/'arialbd.ttf'),39),'h2':ImageFont.truetype(str(font_dir/'arialbd.ttf'),28),'h3':ImageFont.truetype(str(font_dir/'arialbd.ttf'),22),'code':ImageFont.truetype(str(font_dir/'consola.ttf'),14),'table':ImageFont.truetype(str(font_dir/'arial.ttf'),15),'tablebold':ImageFont.truetype(str(font_dir/'arialbd.ttf'),15)}
pages=[];page=None;draw=None;y=0;page_no=0
def new_page():
    global page,draw,y,page_no
    if page is not None:
        draw.line((M,H-68,W-M,H-68),fill='#dce5de',width=1)
        draw.text((M,H-52),'КОНТУР  ·  ПРОЕКТНЫЙ ПАКЕТ  ·  21.12.2026',font=fonts['small'],fill='#809087')
        draw.text((W-M-80,H-52),f'{page_no:02d}',font=fonts['small'],fill='#809087')
        pages.append(page)
    page_no+=1;page=Image.new('RGB',(W,H),'white');draw=ImageDraw.Draw(page);y=75
    draw.rounded_rectangle((M,30,M+28,58),radius=8,fill='#245d4e');draw.text((M+7,31),'К',font=fonts['small'],fill='white')
    draw.text((M+40,35),'КОНТУР  /  КАЧЕСТВО ДАННЫХ',font=fonts['small'],fill='#6e8278')
def w(text,font):return draw.textlength(text,font=font)
def wrap(text,font,maxwidth):
    words=text.split();out=[];line=''
    for word in words:
        trial=word if not line else line+' '+word
        if w(trial,font)<=maxwidth:line=trial
        else:
            if line:out.append(line)
            if w(word,font)>maxwidth:
                part=''
                for ch in word:
                    if w(part+ch,font)>maxwidth and part:out.append(part);part=ch
                    else:part+=ch
                line=part
            else:line=word
    if line:out.append(line)
    return out or ['']
def stripmd(s):return re.sub(r'\[([^\]]+)\]\([^)]+\)',r'\1',re.sub(r'\*\*(.*?)\*\*',r'\1',s)).replace('`','')
def para(text,font=None,color='#293b33',indent=0,bullet=False,gap=8):
    global y
    font=font or fonts['body'];txt=stripmd(text);pref='•  ' if bullet else ''
    arr=wrap(txt,font,W-2*M-indent)
    if y+len(arr)*24+gap>BOTTOM:new_page()
    for i,line in enumerate(arr):
        draw.text((M+indent,y),(pref if i==0 else '   ')+line,font=font,fill=color);y+=24
    y+=gap
def table(rows):
    global y
    n=max(len(r) for r in rows);usable=W-2*M
    if n==2:weights=[.30,.70]
    elif n==3:weights=[.17,.27,.56]
    elif n==4:weights=[.12,.20,.18,.50]
    else:weights=[1/n]*n
    widths=[int(usable*x) for x in weights];widths[-1]=usable-sum(widths[:-1]);pad=8
    for ri,row in enumerate(rows):
        font=fonts['tablebold'] if ri==0 else fonts['table'];wrapped=[]
        for j in range(n):wrapped.append(wrap(stripmd(row[j] if j<len(row) else ''),font,widths[j]-pad*2))
        rh=max(1,max(map(len,wrapped)))*20+pad*2
        if y+rh>BOTTOM:
            new_page()
            if ri>0:
                hdr=rows[0];oldy=y
                hwrap=[wrap(stripmd(hdr[j] if j<len(hdr) else ''),fonts['tablebold'],widths[j]-pad*2) for j in range(n)]
                hh=max(map(len,hwrap))*20+pad*2
                draw.rectangle((M,y,W-M,y+hh),fill='#245d4e')
                xx=M
                for j in range(n):
                    for k,line in enumerate(hwrap[j]):draw.text((xx+pad,y+pad+k*20),line,font=fonts['tablebold'],fill='white')
                    xx+=widths[j]
                y=oldy+hh
        fill='#245d4e' if ri==0 else ('#f4f7f4' if ri%2==0 else 'white')
        fg='white' if ri==0 else '#293b33'
        draw.rectangle((M,y,W-M,y+rh),fill=fill,outline='#dce5de',width=1)
        xx=M
        for j in range(n):
            if j:draw.line((xx,y,xx,y+rh),fill='#dce5de',width=1)
            for k,line in enumerate(wrapped[j]):draw.text((xx+pad,y+pad+k*20),line,font=font,fill=fg)
            xx+=widths[j]
        y+=rh
    y+=12

new_page();in_code=False;code=[];i=0
while i<len(lines):
    line=lines[i]
    if line.startswith('!['):
        im=Image.open(ROOT/'process-diagram.png').convert('RGB')
        nw=W-2*M;nh=int(im.height*nw/im.width);im=im.resize((nw,nh),Image.Resampling.LANCZOS)
        if y+nh>BOTTOM:new_page()
        page.paste(im,(M,y));y+=nh+12;i+=1;continue
    if line.strip().startswith('```'):
        if not in_code:in_code=True;code=[]
        else:
            maxw=W-2*M-28;cw=fonts['code'];clines=[]
            for raw in code:clines.extend(wrap(raw,cw,maxw))
            rh=len(clines)*18+22
            if y+rh>BOTTOM:new_page()
            draw.rounded_rectangle((M,y,W-M,y+rh),radius=6,fill='#f2f6f2')
            draw.rectangle((M,y,M+4,y+rh),fill='#4d9279')
            yy=y+11
            for cl in clines:draw.text((M+15,yy),cl,font=cw,fill='#37463f');yy+=18
            y+=rh+12;in_code=False
        i+=1;continue
    if in_code:code.append(line);i+=1;continue
    if line.startswith('|'):
        rows=[]
        while i<len(lines) and lines[i].startswith('|'):
            row=[x.strip() for x in lines[i].strip('|').split('|')]
            if not all(set(x)<=set('-: ') for x in row):rows.append(row)
            i+=1
        if rows:table(rows)
        continue
    if not line.strip():i+=1;continue
    if line.startswith('# '):
        if y>130:new_page()
        para(line[2:],fonts['h1'],'#183f35',gap=14)
    elif line.startswith('## '):para(line[3:],fonts['h2'],'#205b4e',gap=5)
    elif line.startswith('### '):para(line[4:],fonts['h3'],'#286b59',gap=3)
    elif line.startswith('- '):para(line[2:],indent=18,bullet=True,gap=3)
    elif len(line)>2 and line[0].isdigit() and line[1:3]=='. ':para(line[3:],indent=18,bullet=True,gap=3)
    else:para(line)
    i+=1
if page is not None:
    draw.line((M,H-68,W-M,H-68),fill='#dce5de',width=1);draw.text((M,H-52),'КОНТУР  ·  ПРОЕКТНЫЙ ПАКЕТ  ·  21.12.2026',font=fonts['small'],fill='#809087');draw.text((W-M-80,H-52),f'{page_no:02d}',font=fonts['small'],fill='#809087');pages.append(page)
out=ROOT/'requirements-and-process.pdf';pages[0].save(out,save_all=True,append_images=pages[1:],resolution=150.0)
reader=PdfReader(str(out));print(f'PDF pages={len(reader.pages)} bytes={out.stat().st_size}')
