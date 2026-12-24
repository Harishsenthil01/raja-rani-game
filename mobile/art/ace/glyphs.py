import sys, json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
def outlines(path, text):
    f=TTFont(path); gs=f.getGlyphSet(); cmap=f.getBestCmap(); k=1000/f['head'].unitsPerEm; out={}
    for ch in sorted(set(text)):
        g=gs[cmap[ord(ch)]]; p=SVGPathPen(gs, lambda v: ('%.1f'%v).rstrip('0').rstrip('.')); g.draw(TransformPen(p,(k,0,0,-k,0,0))); out[ch]={'d':p.getCommands(),'w':round(g.width*k,1)}
    return out
base=sys.argv[1]
json.dump({'abril':outlines(base+'/abril-fatface/400Regular/AbrilFatface_400Regular.ttf','AKQJ0123456789cein♠'.replace('♠','')),'jost':outlines(base+'/jost/600SemiBold/Jost_600SemiBold.ttf','ACE INRDS')},open(sys.argv[2],'w'))
