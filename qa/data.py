from pathlib import Path
import json,ast
base=Path(__file__).resolve().parents[2]
root=base/'11_網頁版專案'/'dist'
def get(x):return json.loads((base/'09_遊戲資料庫'/f'{x}.json').read_text())
d=get('map_nodes_8theaters_90')
c=sum([get(x)['cards'] for x in ('cards_trilogy_156','ija_deck','warlord_ai_deck_24')],[])
g=get('generals_90_handbook')['generals']
for a,b in zip(g,get('generals_90_doublesided')['generals']):
 assert a['id']==b['id']
 a.update(b)
for a in c:
 assert a['id'] in {x.stem for x in (base/'02_正式卡牌_210張/三部曲全套_300DPI').glob('*/*.png')}
obj={'map':d,'cards':{x['id']:x for x in c},'leaders':{x['id']:x for x in g}}
(root/'data.mjs').write_text('export default '+json.dumps(obj,ensure_ascii=False,separators=(',',':')))
# Compile the authoritative print source to accessible HTML, preserving all tables.
import html
def esc(x):return html.escape(str(x)).replace('\n','<br>')
def add(tag,items):return '<'+tag+'>'+('</'+tag+'><'+tag+'>').join(items)+'</'+tag+'>'
class Book:
 def __init__(self): self.nodes=[]
 def chapter(self,a,*args,**kw):self.nodes.append('<h2>'+esc(a)+'</h2>')
 def subhead(self,a,**kw):self.nodes.append('<h3>'+esc(a)+'</h3>')
 def para(self,a,**kw):self.nodes.append('<p>'+esc(a)+'</p>')
 def bullet(self,a,b,**kw):self.nodes.append('<h4>'+esc(a)+'</h4><p>'+esc(b)+'</p>')
 callout=bullet
 def leader_showcase_strip(self):pass
 def table(self,widths,heads,rows,**kw):
  self.nodes.append('<div class="scroll"><table><tr>'+add('th',map(esc,heads))+'</tr>'+add('tr',[add('td',map(esc,r)) for r in rows])+'</table></div>')
src=(base/'10_製版與生成腳本'/'render_trilogy_rulebook_and_aid.py').read_text()
part=src[src.index('    # ==================== INTRO:'):src.index('def build_rulebook_large_print')]
import textwrap,re
fb=Book()
env={x:None for x in set(re.findall(r'\bC_\w+|f_hei|f_song',part))}
env.update(fb=fb,BASE=base,json=json)
exec(textwrap.dedent(part),env)
(root/'rules.html').write_text('''<!doctype html><html lang="zh-Hant"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>三部曲規則書</title><style>body{background:#f7f3e9;color:#28281f;line-height:1.8;max-width:950px;padding:1em;margin:auto}h2{border-bottom:3px double #a07745;padding-top:20px;font-family:serif}h3{color:#983e2d}h4{color:#285675;margin-bottom:0}p{margin-top:4px}table{border-collapse:collapse;min-width:680px}th{background:#243834;color:white}td,th{padding:8px;border:1px solid #b7b7ab}tr:nth-child(odd){background:#eae4d6}.scroll{overflow:auto}a{color:#16587b;display:block}button{font-size:16px;position:fixed;bottom:14px;right:14px}</style><h1>江山與民心 · 三部曲規則書</h1>1927 – 1949　｜　v5.4　網頁閱讀版<script defer>addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('h2').forEach((h,i)=>{h.id='h'+i;let a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent;toc.append(a)})})</script><nav id=toc></nav><button onclick="scrollTo(0,0)">目錄</button>'''+''.join(fb.nodes)+'</html>')
print(len(c),len(g),len(fb.nodes))
