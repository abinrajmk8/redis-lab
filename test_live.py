"""Run with python3 -B -m unittest test_live."""
import io
import unittest
from unittest.mock import patch

from live import read_reply, run, validate


class LiveTests(unittest.TestCase):
    def test_protocol(self):
        reply = b'*4\r\n+OK\r\n:9\r\n$-1\r\n$3\r\nhey\r\n'
        self.assertEqual(read_reply(io.BytesIO(reply)), ['OK', 9, None, 'hey'])
        with self.assertRaisesRegex(ValueError, 'WRONGTYPE'):
            read_reply(io.BytesIO(b'-WRONGTYPE\r\n'))

    def test_allowlist(self):
        validate(['SET', 'key', 'hello world'])
        for args in (['FLUSHALL'], ['GET'], ['CONFIG', 'GET', '*'], [], ['SET', 'x', 3]):
            with self.assertRaises(ValueError):
                validate(args)

    @patch('live.socket.socket')
    def test_snapshot(self, socket):
        connection = socket.return_value.__enter__.return_value
        connection.makefile.return_value = io.BytesIO(
            b'+OK\r\n*1\r\n$1\r\na\r\n+string\r\n$2\r\nhi\r\n:-1\r\n')
        self.assertEqual(run('test.sock', ['SET', 'a', 'hi']),
                         {'reply': 'OK', 'keys': [['a', 'string', 'hi', -1]]})
        connection.connect.assert_called_once_with('test.sock')
        self.assertEqual(connection.sendall.call_args_list[0].args[0],
                         b'*3\r\n$3\r\nSET\r\n$1\r\na\r\n$2\r\nhi\r\n')


if __name__ == '__main__':
    unittest.main()
