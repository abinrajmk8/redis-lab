# Redis Lab

From the redis-lab folder run

```sh
python3 -m http.server 5173 --bind 127.0.0.1
```

Open http://127.0.0.1:5173 and press Ctrl+C in the terminal to stop the server.
You can also open index.html directly. Browser storage on file URLs can vary.
Keep using the same address and browser profile to resume your progress.

Start with PING and press Enter. Complete the tasks in order. The lightbulb shows an example you can click to put in the terminal. Quotes keep spaces together, as in SET city "New York".
Use HELP for the supported syntax, Tab for a unique command prefix, and the arrow keys for history.
CLEAR removes the transcript. Reset also clears keys and progress for the current lesson or playground.

## Scope

All assets are local. The browser simulates the Redis commands in the guide.
Each lesson and the playground have separate data. No Redis instance is contacted.
The simulator supports a subset of syntax, safe JavaScript integers, text values and simplified sorting and replies.
It does not model networking, persistence guarantees, concurrency or performance.
Practice with sample values only. Commands and data are saved in local storage.

Run `node test.cjs` from this directory for engine and curriculum checks.
The icons come from Lucide 0.522.0. See LUCIDE-LICENSE.
