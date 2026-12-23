"""Layar terbagi: seret, fokus, ubah ukuran, template, dan pemulihan."""
from drive import *

a = App('split', 9342)
time.sleep(2.3)
SX, SY, SW, SH = a.js("(()=>{const r=$('stage').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
at = lambda fx, fy: (SX + SW * fx, SY + SH * fy)  # posisi relatif di area terminal


def drag_to(sel, fx, fy, shot=None):
    x, y = a.js("(()=>{const r=document.querySelector(%s).getBoundingClientRect();return [r.x+Math.min(60,r.width/2),r.y+r.height/2]})()" % J(sel))
    to_x, to_y = at(fx, fy)
    a.mouse('mousePressed', x, y)
    for i in range(1, 9):
        a.mouse('mouseMoved', x + (to_x - x) * i / 8, y + (to_y - y) * i / 8)
    if shot:
        time.sleep(.25)
        a.shot(shot)
    a.mouse('mouseReleased', to_x, to_y)
    time.sleep(.4)


def tree():
    """Bentuk layout, misalnya row(T0,col(T1,_)). T = nomor tab, _ = bagian kosong."""
    return a.js("""(()=>{const no=id=>'T'+allTabs().findIndex(t=>t.id===id);
        const f=n=>n.dir?n.dir+'('+f(n.a)+','+f(n.b)+')':n.tab?no(n.tab):'_';const v=view();return v?f(v.root):no(state.active)})()""")


def shape(name, want):
    got = tree()
    ok(name, got == want, got)


tab = lambda i: f"[data-tab='{ids[i]}']"
for w in a.work:
    a.open(w)
ids = a.js('allTabs().map(t=>t.id)')
shape('awal', 'T3')
drag_to(tab(0), .92, .5, 'seret')
shape('seret ke kanan', 'row(T3,T0)')
ok('ukuran terminal ikut', a.wait(lambda: a.js('shownTabs().every(i=>live.get(i).term.cols<90)'), 4))
drag_to(tab(1), .95, .1)
shape('pojok kanan atas', 'row(T3,col(T1,T0))')
drag_to(tab(2), .05, .95)
shape('pojok kiri bawah', 'row(col(T3,T2),col(T1,T0))')
ok('empat terminal hidup', a.wait(lambda: a.js('shownTabs().length===4&&shownTabs().every(i=>live.get(i).pty&&!live.get(i).pane.hidden)'), 8))
time.sleep(1.5)
a.shot('empat')

x, y = at(.25, .3)
a.mouse('mousePressed', x, y)
a.mouse('mouseReleased', x, y)
time.sleep(.2)
ok('klik memindah fokus', a.js('state.active') == ids[3])
a.run('echo ("sat"+"u")')
ok('ketikan masuk ke bagian aktif', a.wait(lambda: 'satu' in a.screen(), 5) and a.js('state.active') == ids[3])
a.key('ArrowRight', 'ArrowRight', 39, 3)
time.sleep(.2)
ok('Ctrl+Alt+panah', a.js('state.active') == ids[1])

x, y = at(.5, .2)
a.mouse('mousePressed', x, y)
for k in range(1, 6):
    a.mouse('mouseMoved', x + k * 30, y)
a.mouse('mouseReleased', x + 150, y)
ratio = a.js('view().root.ratio')
ok('geser pembatas', ratio > .58, ratio)
drag_to(f".head[data-head='{ids[3]}']", .8, .75)
shape('tukar posisi lewat judul', 'row(col(T0,T2),col(T1,T3))')

before = tree()
time.sleep(.6)
a.kill()
a.launch()
time.sleep(2.2)
shape('layout kembali setelah mati mendadak', before)
a.js('closeTab(allTabs()[2].id)')
time.sleep(.4)
shape('tutup satu bagian', 'row(T0,col(T1,T2))')
ids = a.js('allTabs().map(t=>t.id)')
a.js('undock(allTabs()[1].id)')
shape('keluarkan', 'T1')
a.js('activate(allTabs()[0].id)')
shape('sisa tetap berpasangan', 'row(T0,T2)')

a.js('activate(allTabs()[1].id)')
drag_to(tab(1), .05, .05)
shape('tab sendiri ke pojok + bagian kosong', 'row(col(T1,_),_)')
a.shot('bagian-kosong')
a.js("document.querySelector('.slot .row').click()")
time.sleep(.4)
ok('isi bagian kosong', '_' in tree() and tree().count('T') == 2, tree())
a.js('activate(allTabs()[1].id);applyTemplate(TEMPLATES[0][1])')
shape('template satu layar', 'T1')
a.js('applyTemplate(TEMPLATES[4][1])')
shape('template empat', 'row(col(T1,_),col(_,_))')
a.js("$('layouts').click()")
time.sleep(.2)
a.shot('template')
a.js("$('ctx').hidden=true;activate('history')")
ok('halaman menutupi layout', a.js("$('tiles').childElementCount===0&&[...live.values()].every(l=>l.pane.hidden)"))
end(a)
