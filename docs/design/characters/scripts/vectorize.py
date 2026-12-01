"""Convert approved RGB PNG designs to grouped, solid-color SVG paths.

Uses Python standard library and potrace; no embedded raster images.
"""
from pathlib import Path
import struct
import zlib
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from functools import lru_cache

ROOT = Path(__file__).resolve().parent.parent
PALETTE = {'silhouette':'#242125', 'ink':'#171519', 'red':'#D7282F',
           'skin':'#F2BA9E', 'skin-shadow':'#E99576', 'lip':'#C82329', 'white':'#FFF9EF'}

def read_png(path):
    data = path.read_bytes()
    offset, packed = 8, bytearray()
    while offset < len(data):
        n = struct.unpack('>I', data[offset:offset+4])[0]
        kind = data[offset+4:offset+8]
        chunk = data[offset+8:offset+8+n]
        if kind == b'IHDR':
            w,h,depth,color,_,_,interlace = struct.unpack('>IIBBBBB', chunk)
            assert (depth,color,interlace) == (8,2,0)
        if kind == b'IDAT': packed.extend(chunk)
        offset += 12+n
    raw = zlib.decompress(packed)
    stride = w*3
    pixels = bytearray()
    previous = bytearray(stride)
    for y in range(h):
        start = y*(stride+1)
        mode = raw[start]
        row = bytearray(raw[start+1:start+1+stride])
        for x in range(stride):
            a = row[x-3] if x>=3 else 0
            b = previous[x]
            c = previous[x-3] if x>=3 else 0
            if mode == 1: predictor = a
            elif mode == 2: predictor = b
            elif mode == 3: predictor = (a+b)//2
            elif mode == 4:
                p = a+b-c
                distances = (abs(p-a),abs(p-b),abs(p-c))
                predictor = (a,b,c)[distances.index(min(distances))]
            else: predictor = 0
            row[x] = (row[x]+predictor)&255
        pixels.extend(row)
        previous = row
    return w,h,pixels

@lru_cache(None)
def classify(r,g,b):
    if min(r,g,b)>200: return 'background'
    if r>130 and g>75 and r>g*1.12 and g>b*1.06:
        return 'skin-shadow' if g<151 else 'skin'
    if r>115 and r>g*1.6 and r>b*1.5:
        return 'red' if r>180 else 'lip'
    if min(r,g,b)>155: return 'background'
    return 'ink' if max(r,g,b)<33 else 'silhouette'

def paths_for(mask,w,h,tmp):
    pbm = tmp/'mask.pbm'
    svg = tmp/'mask.svg'
    rowbytes = (w+7)//8
    bits = bytearray(rowbytes*h)
    for i,active in enumerate(mask):
        if active:
            y,x = divmod(i,w)
            bits[y*rowbytes+x//8] |= 128>>(x%8)
    pbm.write_bytes(f'P4\n{w} {h}\n'.encode()+bits)
    subprocess.run(['potrace',str(pbm),'-s','-o',str(svg),'-t','12','-O','0.4'],check=True)
    tree = ET.parse(svg)
    ns = {'s':'http://www.w3.org/2000/svg'}
    return [p.attrib['d'] for p in tree.findall('.//s:path',ns)]

def view_boundaries(labels,w,h):
    """Split only in empty vertical gutters, never through a silhouette."""
    occupied = [False]*w
    for i,label in enumerate(labels):
        if label!='background': occupied[i%w] = True
    cuts = [0]
    for lo,hi in ((int(w*.28),int(w*.46)),(int(w*.54),int(w*.72))):
        gaps = []
        start = None
        for x in range(lo,hi+1):
            empty = x<hi and not occupied[x]
            if empty and start is None: start=x
            if not empty and start is not None:
                gaps.append((start,x))
                start=None
        if not gaps: raise ValueError('No empty gutter between character views')
        a,b = max(gaps,key=lambda gap:gap[1]-gap[0])
        cut = (a+b)//2
        assert not occupied[cut], 'View boundary intersects character'
        cuts.append(cut)
    return cuts+[w]

def convert(gender):
    w,h,pixels = read_png(ROOT/f'coach-{gender}-flat-v3.png')
    labels = [classify(*pixels[i:i+3]) for i in range(0,len(pixels),3)]
    boundaries = view_boundaries(labels,w,h)
    groups = []
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        for view in range(3):
            left,right = boundaries[view:view+2]
            localw = right-left
            local = [labels[y*w+x] for y in range(h) for x in range(left,right)]
            colors = []
            for key,color in PALETTE.items():
                mask = [v!='background' if key=='silhouette' else v==key for v in local]
                paths = paths_for(mask,localw,h,tmp)
                if paths:
                    paths_xml = ''.join(f'<path d="{p}"/>' for p in paths)
                    colors.append(f'<g id="{gender}-{view}-{key}" fill="{color}">{paths_xml}</g>')
            name = ('front','side','back')[view]
            groups.append(f'<g id="{name}" transform="translate({left} {h}) scale(0.1 -0.1)">'+''.join(colors)+'</g>')
    header = '<svg xmlns="http://www.w3.org/2000/svg"'
    title = f'<title>Frankie Goal — {gender} coach, flat vector turnaround</title>'
    desc = '<desc>Solid color vector paths traced from the approved v3 illustration. Front, side and back views. No embedded images.</desc>'
    body = f'{title}{desc}<g id="characters" stroke="none">'+''.join(groups)+'</g></svg>'
    (ROOT/f'coach-{gender}-flat-v3.svg').write_text(f'{header} width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}')
    frontbody = f'{title}<g stroke="none">{groups[0]}</g></svg>'
    front_width = boundaries[1]
    (ROOT/f'coach-{gender}-front-v3.svg').write_text(f'{header} width="{front_width}" height="{h}" viewBox="0 0 {front_width} {h}">{frontbody}')

if __name__ == '__main__':
    for gender in ('female','male'):
        convert(gender)
