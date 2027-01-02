# Redis Lab

Learn Redis with guided lessons, a command playground, quizzes, and practice projects.

## Run the app locally

Use a modern browser and Python 3. The simulator runs entirely in the browser. There are no pip packages, npm packages, build steps, or Redis installation requirements for this mode.

From the repository folder, run:

```sh
python3 -m http.server 5173 --bind 127.0.0.1
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Stop the server with Ctrl+C. You can also open `index.html` directly, though browsers may handle saved progress differently on file URLs.

## Use the app

- **Learn** opens the lesson list. Start with `PING`, press Enter, and follow the tasks. The lightbulb loads a hint, and **Learn more** contains optional examples.
- **Playground** gives you a separate workspace for experimenting with commands.
- **Quizzes** includes lesson quizzes, output predictions, a final assessment, and Revision for missed questions.
- **Challenges** provides independent exercises with expected results and acceptance checks that update as you run commands.
- **Projects** opens Redis Box Office, a 22-hour guided build using Node.js, Express, and Docker. Run the examples on your computer and check each result in the guide to save progress in your browser.
- **Command cheat sheet** lists supported syntax and loads example commands. Use Up and Down for history and Tab for completion. `CLEAR` clears the transcript, while **Reset** clears the current workspace.

Progress and practice data live in browser storage. Use the same browser profile and URL to resume. In simulator mode, `SUBSCRIBE` controls a simulated second client, and `PIPELINE` and `SEND` are lab controls.

## Optional live Redis playground

Live mode requires Python 3 and the native `redis-server` executable on your PATH on Linux or macOS. No Python or JavaScript libraries are required. Follow the [official Redis installation guide](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/) for your platform, then verify the executable and start the app from the repository folder:

```sh
redis-server --version
python3 live.py
```

Open [http://127.0.0.1:5174](http://127.0.0.1:5174), select **Playground**, then **Connect to real Redis**. Try `PING` and look for `PONG`. The cheat sheet lists the 27 supported live commands.

The app starts a temporary Redis process on a private Unix socket. It uses a separate database from any Redis service you already run. All tabs on port 5174 share this practice database. Ctrl+C stops the server and discards the live data. Browser progress is separate for each port.

## Run the tests

Use Node.js 18+ for the simulator tests and Python 3 for the live adapter tests. Both suites run without third-party packages or a running Redis server.

```sh
node test.cjs
python3 -B -m unittest test_live
```

The app ships with Lucide icons. See [LUCIDE-LICENSE](LUCIDE-LICENSE).
