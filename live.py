"""Optional loopback web server with a disposable, private Redis child."""
import json
import shutil
import socket
import subprocess
import tempfile
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from mimetypes import guess_type

ROOT = Path(__file__).resolve().parent
ASSETS = set("index.html style.css icons.js redis.js lessons.js practice.js projects.js app.js stack.svg".split())
HOST = "127.0.0.1:5174"
ARITY = {name: n for n, names in enumerate([
    'PING DBSIZE RESETLAB',
    'GET DEL TYPE EXISTS INCR DECR TTL PERSIST HGETALL LPOP RPOP SMEMBERS',
    'SET EXPIRE INCRBY HGET RPUSH LPUSH SADD SISMEMBER',
    'LRANGE ZRANGE ZREVRANGE HSET ZADD'
]) for name in names.split()}


def read_reply(stream):
    line = stream.readline()
    if not line.endswith(b'\r\n'):
        raise ValueError('Redis disconnected')
    tag, value = line[:1], line[1:-2]
    if tag == b'-':
        raise ValueError(value.decode())
    if tag == b'+':
        return value.decode()
    if tag == b':':
        return int(value)
    n = int(value)
    if n < 0:
        return None
    if tag == b'$':
        return stream.read(n+2)[:-2].decode()
    if tag == b'*':
        return [read_reply(stream) for _ in range(n)]
    raise ValueError('Unexpected Redis reply')


def validate(args):
    if not isinstance(args, list) or not args or not all(isinstance(x, str) for x in args):
        raise ValueError('Expected command arguments')
    if ARITY.get(args[0]) != len(args)-1:
        raise ValueError('Check the live command cheat sheet for supported syntax.')


def run(path, args):
    validate(args)
    with socket.socket(socket.AF_UNIX) as conn:
        conn.settimeout(3)
        conn.connect(path)
        with conn.makefile('rb') as stream:
            def send(*parts):
                payload = b'*%d\r\n' % len(parts)
                for part in parts:
                    data = part.encode()
                    payload += b'$%d\r\n' % len(data) + data + b'\r\n'
                conn.sendall(payload)
                return read_reply(stream)

            reply = send('FLUSHDB') if args == ['RESETLAB'] else send(*args)
            keys = []
            for key in send('KEYS', '*')[:100]:
                kind = send('TYPE', key)
                if kind == 'none':
                    continue
                command = {'string': ['GET', key], 'hash': ['HGETALL', key],
                           'list': ['LRANGE', key, '0', '99'], 'set': ['SMEMBERS', key],
                           'zset': ['ZRANGE', key, '0', '99', 'WITHSCORES']}[kind]
                data = send(*command)
                ttl = send('PTTL', key)
                if ttl == -2:
                    continue
                if kind in ('hash', 'zset'):
                    data = list(zip(data[::2], data[1::2]))
                keys.append([key, kind, data, ttl])
            return {'reply': reply, 'keys': keys}


class Handler(BaseHTTPRequestHandler):
    def respond(self, data, mime):
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        name = 'index.html' if self.path == '/' else self.path[1:]
        if self.headers.get('Host') != HOST or name not in ASSETS:
            return self.send_error(404)
        self.respond((ROOT/name).read_bytes(), guess_type(name)[0] or 'text/plain')

    def do_POST(self):
        if (self.path != '/command' or self.headers.get('Host') != HOST
                or self.headers.get('Origin') != 'http://' + HOST
                or self.headers.get('X-Redis-Lab') != 'practice'):
            return self.send_error(403)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 4096:
                raise ValueError('Use a command under 4 KB.')
            result = run(self.server.redis_path, json.loads(self.rfile.read(size)))
        except (OSError, ValueError, RecursionError) as error:
            result = {'error': str(error)}
        self.respond(json.dumps(result).encode(), 'application/json')


def main():
    if not shutil.which('redis-server'):
        raise SystemExit('Install redis-server on Linux or macOS first. See Install Redis in the course.')
    with tempfile.TemporaryDirectory(prefix='redis-lab-') as directory:
        path = directory + '/redis.sock'
        with HTTPServer(('127.0.0.1', 5174), Handler) as server:
            server.redis_path = path
            child = subprocess.Popen(['redis-server', '--port', '0', '--unixsocket', path,
                                      '--unixsocketperm', '700', '--save', '', '--appendonly', 'no',
                                      '--maxmemory', '16mb', '--dir', directory], cwd=directory)
            try:
                for _ in range(100):
                    if child.poll() is not None:
                        raise SystemExit('Redis could not start.')
                    if Path(path).exists():
                        print('Open http://' + HOST + ' and choose Playground → Connect to real Redis.')
                        server.serve_forever()
                        return
                    time.sleep(.05)
                raise SystemExit('Redis startup timed out.')
            except KeyboardInterrupt:
                pass
            finally:
                child.terminate()
                child.wait()


if __name__ == '__main__':
    main()
