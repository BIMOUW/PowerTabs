"""Tema bawaan, editor warna, font, dan keterbacaan."""
from drive import *

a = App('theme', 9339)
time.sleep(2.5)
a.open(a.work[0])
term = '[...live.values()][0].term.options'


def center(sel):
    return a.js("(()=>{const r=document.querySelector(%s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()" % J(sel))


def hover(x, y):
    a.mouse('mouseMoved', x, y, held=False)
    time.sleep(.2)


def click(x, y):
    a.mouse('mousePressed', x, y)
    a.mouse('mouseReleased', x, y)
    time.sleep(.5)


a.js("activate('theme')")
time.sleep(.3)
a.shot('tema')
ok('kartu tema', a.js("document.querySelectorAll('.card').length===PRESETS.length"))
light = a.js("PRESETS.findIndex(t=>t.id==='terang')")
x, y = center(f'.card:nth-child({light + 1})')
hover(x, y)
ok('hover mengintip', a.js(f"{term}.theme.background===PRESETS[{light}].colors.background && state.themeId==='navy'"))
hover(5, 400)
ok('hover lepas kembali', a.js(f'{term}.theme.background===PRESETS[0].colors.background'))
hover(x, y)
click(x, y)
ok('klik memakai', a.js('state.themeId') == 'terang')
hover(5, 400)
a.shot('tema-terang')

a.js("(()=>{const i=document.querySelector('#swatches [data-k=green]');i.value='#123456';i.dispatchEvent(new Event('input'))})()")
ok('ubah warna = salinan', a.js(f"state.themes.length===1 && theme().colors.green==='#123456' && PRESETS[{light}].colors.green!=='#123456' && {term}.theme.green==='#123456'"))
a.js("useTheme('klasik')")
click(*center('#sample [data-k=green]'))
ok('klik contoh memilih warna', a.js('picking') == 'green')
a.key('Escape', 'Escape', 27)

bad = a.js("""(()=>{let b=[];for(let i=0;i<400;i++){const c=randomColors();
    for(const k of ['foreground','red','green','yellow','blue','magenta','cyan','brightBlack'])
        if(!/^#[0-9a-f]{6}$/.test(c[k])||contrast(c.background,c[k])<(k==='foreground'?7:3))b.push([k,c.background,c[k]])}
    return JSON.stringify(b.slice(0,3))})()""")
ok('acak selalu terbaca', bad == '[]', bad)
low = a.js("JSON.stringify(PRESETS.flatMap(t=>ANSI.filter((k,i)=>i!==0&&contrast(t.colors.background,t.colors[k])<3).map(k=>t.id+':'+k)))")
ok('preset terbaca', low == '[]', low)

a.js("addTheme('Acak',randomColors());state.font='Consolas';state.cursorStyle='bar';applyFont()")
ok('font & kursor', a.js(f"{term}.fontFamily.startsWith('\"Consolas\"') && {term}.cursorStyle==='bar'"))
theme_id = a.js('state.themeId')
time.sleep(.6)
a.kill()
a.launch()
ok('tema bertahan setelah mati mendadak', a.js('state.themeId') == theme_id and a.js('state.font') == 'Consolas')
end(a)
