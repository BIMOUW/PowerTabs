'use strict';
/* Seret file dari Explorer: path-nya ditempel ke terminal di bawah mouse. */
// PowerShell menganggap kutip tunggal melengkung sama dengan yang lurus, jadi semuanya digandakan.
const quotePath = (p, agent) => (/^[\w:\\./-]+$/.test(p) ? p : agent ? `"${p}"` : `'${p.replace(/['\u2018-\u201b]/g, '$&$&')}'`);

function tabAt({ x, y }) { // posisi dalam piksel layar
  const e = document.elementFromPoint(x / devicePixelRatio, y / devicePixelRatio), head = e?.closest('.head');
  if (head) return head.dataset.head;
  const pane = e?.closest('.pane');
  return pane && [...live].find(([, l]) => l.pane === pane)?.[0];
}
function showFileDrop(id) {
  const box = $('dropbox');
  box.hidden = !id;
  if (!id) return;
  const s = $('stage').getBoundingClientRect(), r = live.get(id).pane.getBoundingClientRect();
  box.style.inset = `${r.top - s.top}px ${s.right - r.right}px ${s.bottom - r.bottom}px ${r.left - s.left}px`;
}
function dropFiles(id, paths) {
  const t = findTab(id), l = live.get(id);
  if (!t || !l || !paths.length) return;
  if (state.active !== id) activate(id);
  win.setFocus();
  l.term.focus();
  l.term.paste(paths.map((p) => quotePath(p, t.agent)).join(' ') + ' ');
}
win.onDragDropEvent(({ payload: p }) => {
  if (drag) return;
  if (p.type === 'leave') return showFileDrop(null);
  const id = tabAt(p.position);
  showFileDrop(p.type === 'drop' ? null : id);
  if (p.type === 'drop' && id) dropFiles(id, p.paths);
});
