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

## Practice paths

- Work through 13 lessons with 47 tasks, including Pub/Sub, transactions, streams and pipelining.
- Open Quiz center for five questions per lesson, output prediction and a randomized final with one question per topic. Each attempt resumes automatically. Revision keeps missed questions until answered correctly.
- Use Challenges and Projects to work independently in separate terminals. Acceptance checks run after each command. Some checks require specific operations in the stated order.
- The cheat sheet loads an example into the terminal. Review it before running it. The explorer shows list positions, hash fields, set members, score order, stream IDs and timeouts.

In the simulator, SUBSCRIBE controls a second client. PIPELINE and SEND are teaching controls. The simulator models ordered batches, a subset of transaction behavior and basic stream operations. It does not emulate every server error, concurrent client or network effect.

## Optional live playground

On Linux or macOS install Python 3 and a native redis-server executable on PATH. See the [official Redis installation guide](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/). Run from this folder:

```sh
python3 live.py
```

Visit http://127.0.0.1:5174 and choose Playground → Connect to real Redis. Try PING, SET and GET. The live cheat sheet shows only the 27 supported basic commands. The explorer previews up to 100 keys and up to 100 items per list or sorted set. Use small sample values. All tabs on this local server share one practice database. Reset clears it.

The Python process starts a disposable Redis child on a private Unix socket with persistence disabled. It never contacts an existing Redis instance. Ctrl+C stops the server and discards live data. Use the same browser origin for saved quiz progress. The two ports have separate storage.

Run `node test.cjs` for simulator and curriculum checks and `python3 -B -m unittest test_live` for the live adapter tests with simulated Redis replies.
