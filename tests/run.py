"""Jalankan tes utama bersamaan: python tests/run.py"""
import os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(here, 'hasil'), exist_ok=True)
tests = ['main', 'theme', 'split', 'status', 'agent', 'tab', 'palette'] + (['claude'] if os.environ.get('PT_CLAUDE_DIR') else [])
running = []
for t in tests:
    log = os.path.join(here, 'hasil', t + '.log')
    running.append((t, log, subprocess.Popen([sys.executable, os.path.join(here, t + '_test.py')], stdout=open(log, 'wb'), stderr=subprocess.STDOUT)))
failed = [t for t, _, p in running if p.wait()]
for t, log, _ in running:
    print(f'== {t}\n{open(log, encoding="utf8").read()}')
print('GAGAL: ' + ', '.join(failed) if failed else 'SEMUA LULUS')
sys.exit(bool(failed))
