"""Sematkan tab, duplikat tab, dan seret file ke terminal."""
from drive import *

a = App('tab', 9340)
alfa, beta = a.work[:2]
time.sleep(2)
a.open(alfa)
a.run('cd src')
a.wait(lambda: a.js('current().now').endswith('src'))
one = a.js('state.active')
a.open(alfa)
two = a.js('state.active')
a.open(beta)
three = a.js('state.active')
ids = lambda: a.js('allTabs().map(t=>t.id)')
strip = lambda: a.js("[...document.querySelectorAll('#strip .tab')].map(t=>t.dataset.tab)")
center = lambda i: a.js("(()=>{const r=document.querySelector(`#strip [data-tab='%s']`).getBoundingClientRect();return [r.x+r.width/2,r.y+15]})()" % i)


def pick(i, text):
    """Pilih menu klik kanan sebuah tab."""
    a.js("(()=>{const e=document.querySelector(`#strip [data-tab='%s']`),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.x+5,clientY:r.y+5}))})()" % i)
    a.js(f"[...$('ctx').children].find(b=>b.textContent==={J(text)}).click()")
    time.sleep(.3)


pick(three, 'Sematkan tab')
ok('sematan paling kiri', ids()[0] == three and strip()[0] == three, strip())
ok('sematan kecil tanpa tombol tutup', a.js("(()=>{const e=document.querySelector('.tab.pinned');return e.offsetWidth===40&&!e.querySelector('.x')})()"))
ok('grup berisi sematan saja disembunyikan', a.js("document.querySelectorAll('#strip .chip').length") == 1)
pick(two, 'Sematkan tab')
ok('sematan kedua di kanannya', ids() == [three, two, one], ids())
a.shot('sematan')
(x1, y), (x2, _) = center(two), center(three)
a.mouse('mousePressed', x1, y)
for x in range(int(x1), int(x2) - 12, -4):
    a.mouse('mouseMoved', x, y)
a.mouse('mouseReleased', x2 - 10, y)
ok('urutan sematan bisa digeser', ids() == [two, three, one], ids())
a.key('1', 'Digit1', 49, 2)
ok('Ctrl+1 ke sematan', a.js('state.active') == two)
a.key('W', 'KeyW', 87, 10)
time.sleep(.4)
ok('sematan minta kepastian', two in ids() and a.js("!!document.querySelector('dialog[open]')"))
a.key('Escape', 'Escape', 27)
time.sleep(.3)
a.js("document.querySelector(`[data-tab='%s']`).dispatchEvent(new MouseEvent('auxclick',{bubbles:true,button:1}))" % two)
a.js('closeMany(groupOf(%s).tabs)' % J(one))
time.sleep(.5)
ok('klik tengah dan tutup grup melewati sematan', ids() == [two, three], ids())
a.js('reopenClosed()')
time.sleep(.6)
before = ids()
a.kill()
a.launch()
ok('sematan bertahan', ids() == before and a.js('pinned().map(t=>t.id)') == [two, three], ids())
pick(three, 'Lepas sematan')
ok('lepas sematan', a.js('pinned().map(t=>t.id)') == [two] and a.js(f'!findTab({J(three)}).pin'))

pick(one, 'Duplikat tab')
copy = a.js('state.active')
ok('duplikat di sebelahnya', copy not in before and a.js('groupOf(state.active).tabs.map(t=>t.id)').index(copy) == a.js('groupOf(state.active).tabs.map(t=>t.id)').index(one) + 1)
ok('duplikat di folder yang sama', a.wait(lambda: f'PS {alfa}\\src>' in a.screen()), a.screen())
got = a.js("""(()=>{const t=createTab('C:\\\\x','claude'),_=activate;activate=()=>{};duplicate(t.id);activate=_;
    const g=groupOf(t.id),r=[g.tabs.length,g.tabs[1].agent,g.tabs[1].chat!==t.chat&&!!g.tabs[1].chat];state.groups=state.groups.filter(x=>x!==g);render();return r})()""")
ok('duplikat Claude dengan percakapan baru', got == [2, 'claude', True], got)


def drop(kind, i, paths=()):
    """Kirim event yang sama seperti Tauri saat file diseret dari Explorer."""
    x, y = a.js("(()=>{const r=live.get(%s).pane.getBoundingClientRect();return [(r.x+r.width/2)*devicePixelRatio,(r.y+r.height/2)*devicePixelRatio]})()" % J(i))
    a.js(f"window.__TAURI__.event.emit('tauri://drag-{kind}',{J({'paths': list(paths), 'position': {'x': x, 'y': y}})})")
    time.sleep(.4)


plain, odd = os.path.join(alfa, 'a.txt'), os.path.join(alfa, "gambar $x it's ‘baru’.txt")
for p, text in ((plain, 'ISI-SATU'), (odd, 'ISI-DUA')):
    with open(p, 'w') as f:
        f.write(text)
drop('enter', copy, [odd])
ok('sasaran seret ditandai', a.js("!$('dropbox').hidden"))
drop('leave', copy)
ok('tanda hilang saat keluar', a.js("$('dropbox').hidden"))
a.type('Get-Content -LiteralPath ')
drop('drop', copy, [odd])
a.enter()
ok('path dengan karakter khusus', a.wait(lambda: 'ISI-DUA' in a.screen(), 8), a.screen())
a.js(f"window.P=[];live.get({J(copy)}).term.paste=(s)=>P.push(s)")
drop('drop', copy, [plain, odd])
ok('beberapa file sekaligus', a.js('P[0]') == plain + " '" + odd.replace("'", "''").replace('‘', '‘‘').replace('’', '’’') + "' ", a.js('P[0]'))
ok('kutip untuk agent', a.js("quotePath('C:\\\\a b.png','claude')") == '"C:\\a b.png"')
a.js(f"activate({J(one)});dock({J(one)},{{tab:{J(copy)}}},'right');activate({J(one)})")
time.sleep(.6)
if not a.js('!!view()'):
    a.js(f"dock({J(copy)},{{tab:{J(one)}}},'right');activate({J(one)})")
    time.sleep(.6)
a.js('P.length=0')
drop('drop', copy, [plain])
ok('layar terbagi: ke bagian di bawah mouse', a.js('P[0]') == plain + ' ' and a.js('state.active') == copy, a.js('P'))
a.js("activate('new')")
a.js("window.__TAURI__.event.emit('tauri://drag-drop',{paths:['C:\\\\x'],position:{x:300,y:300}})")
time.sleep(.3)
ok('di luar terminal diabaikan', a.js("state.active==='new' && P.length===1"))
end(a)
