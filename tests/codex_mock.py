"""Server tiruan untuk Codex asli: tanpa akun, tanpa kuota, tanpa jaringan luar."""
import http.server, json, threading, time

seen = []  # isi permintaan dari Codex


def start(port, delay=3):
    """Prompt berisi 'perintah' dijawab dengan permintaan menjalankan perintah, selain itu dengan teks."""
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(404)
            self.send_header('Content-Length', '0')
            self.end_headers()

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
            seen.append(body)
            items = body.get('input', [])
            last = json.dumps(items[-1]) if items else ''
            tools = [t.get('name') for t in body.get('tools', [])]
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.end_headers()

            def ev(kind, **data):
                self.wfile.write(f'event: {kind}\ndata: {json.dumps(dict(type=kind, **data))}\n\n'.encode())
                self.wfile.flush()
            ev('response.created', response={'id': 'r1'})
            time.sleep(delay)
            if 'perintah' in last and 'function_call_output' not in last:
                name = next((n for n in ('shell_command', 'exec_command', 'shell') if n in tools), 'shell_command')
                cmd = 'New-Item dari-codex.txt'
                args = {'cmd': cmd} if name == 'exec_command' else {'command': cmd if name == 'shell_command' else ['powershell', '-c', cmd]}
                args.update(sandbox_permissions="require_escalated", justification="uji izin")
                item = {'type': 'function_call', 'id': 'f1', 'call_id': 'c1', 'name': name, 'arguments': json.dumps(args)}
            else:
                item = {'type': 'message', 'id': 'm1', 'role': 'assistant', 'content': [{'type': 'output_text', 'text': 'JAWABAN TIRUAN'}]}
            ev('response.output_item.added', output_index=0, item=item)
            ev('response.output_item.done', output_index=0, item=item)
            ev('response.completed', response={'id': 'r1', 'usage': {'input_tokens': 1, 'output_tokens': 1, 'total_tokens': 2}})

        def log_message(self, *_):
            pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), H)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def config(home, port, folders):
    trust = ''.join(f"\n[projects.'{f}']\ntrust_level = \"trusted\"\n" for f in folders)
    with open(home + '/config.toml', 'w', encoding='utf8') as f:
        f.write(f'''model = "tiruan"
model_provider = "tiruan"
approval_policy = "on-request"
sandbox_mode = "read-only"
check_for_update_on_startup = false
[model_providers.tiruan]
name = "tiruan"
base_url = "http://127.0.0.1:{port}/v1"
wire_api = "responses"
{trust}''')
