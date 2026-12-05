import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
def text_path(fontfile, text, size, x0, y0, spacing=0):
    f = TTFont(fontfile); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    s = size/upm; x = x0; d = []
    for ch in text:
        g = cmap.get(ord(ch)); 
        if g is None: continue
        pen = SVGPathPen(gs); tp = TransformPen(pen, (s,0,0,-s,x,y0)); gs[g].draw(tp)
        d.append(pen.getCommands()); x += gs[g].width*s + spacing
    return " ".join(d), x - x0 - spacing
aw = sys.argv[1]
W = 640
_, tw0 = text_path(aw, "never have i ever", 100, 0, 0, 0)
_, bw0 = text_path(aw, "SINNED", 100, 0, 0, 0)
ts = min(34, 100*400/tw0); bs = min(150, 100*590/bw0)
top, tw = text_path(aw, "never have i ever", ts, 0, 0, 2)
big, bw = text_path(aw, "SINNED", bs, 0, 0, 3)
tx = (W - tw)/2; bx = (W - bw)/2
top, _ = text_path(aw, "never have i ever", ts, tx, 62, 2)
big, _ = text_path(aw, "SINNED", bs, bx, 196, 3)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 230" width="640" height="230" role="img" aria-label="Never Have I Ever Sinned">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5fb8"/><stop offset=".55" stop-color="#fc048c"/><stop offset="1" stop-color="#b8006a"/></linearGradient>
    <path id="big" d="{big}"/>
    <linearGradient id="lip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6fc0"/><stop offset=".5" stop-color="#fc048c"/><stop offset="1" stop-color="#a8005f"/></linearGradient>
  </defs>
  <g transform="translate(588 46) rotate(16) scale(0.82 0.9)">
    <path d="M-58 4 C-44 -20 -26 -30 -10 -22 C-4 -19 0 -16 0 -16 C0 -16 4 -19 10 -22 C26 -30 44 -20 58 4 C40 34 18 44 0 44 C-18 44 -40 34 -58 4Z" fill="#121212" transform="translate(4 5)"/>
    <path d="M-58 4 C-44 -20 -26 -30 -10 -22 C-4 -19 0 -16 0 -16 C0 -16 4 -19 10 -22 C26 -30 44 -20 58 4 C40 34 18 44 0 44 C-18 44 -40 34 -58 4Z" fill="url(#lip)" stroke="#121212" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M-56 4 C-34 12 -14 8 0 4 C14 8 34 12 56 4 C34 18 14 18 0 14 C-14 18 -34 18 -56 4Z" fill="#121212"/>
    <path d="M-34 -14 C-26 -18 -18 -18 -12 -14" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"/>
    <path d="M-20 28 C-10 32 6 32 16 28" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
    <circle cx="26" cy="-12" r="3" fill="#fff" opacity=".9"/>
  </g>
  <path d="{top}" fill="#f4f4f4"/>
  <use href="#big" transform="translate(5 6)" fill="#121212"/>
  <use href="#big" fill="url(#g)" stroke="#121212" stroke-width="3" paint-order="stroke"/>
  <path d="M612 132 l4 -11 l4 11 l11 4 l-11 4 l-4 11 l-4 -11 l-11 -4z" fill="#fff"/>
  <path d="M34 196 l3 -8 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3z" fill="#00e0ff"/>
</svg>'''
open(sys.argv[2],"w").write(svg)
print(tw, bw)
