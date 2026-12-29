# How to run it

## The short version

In Terminal, from this folder:

```
npm start
```

Leave that window open while you use the demo. Press Ctrl+C in it to stop.

## The first time

- It needs Node.js 20.10 or newer.
- It needs the internet once, to install packages and to download the public setup file for the proofs (a few MB, kept in `~/.bb-crs`). If you have run one of my other demos on this machine, that file is already there.

## Showing it

- **Start the 3 minute walkthrough** resets everything and tells the whole story. 21 lines.
- `→`, `Enter`, `space` or a clicker moves on. `←` goes back. `Esc` leaves.
- Turn off **I press → myself** on the opening screen if you want it to run on its own. Then `space` pauses.
- To show only one of the cases, click it in the list. Any it depends on run first, quietly.
- **Behind the scenes**, in the right panel, follows your lines: versions, policies, what goes into the proof, gas, and the exact line of code that decides. Click an earlier step to open it again. Every value is from the run you're showing.
- Tags say which values are private and which are public. The panel shows both because you're the presenter. The private ones never go on the ledger.
- Press `D` for **Step by step**, the plain list of who did what and when.
- A double-click or a key held down counts as one press, so you won't skip a line.
- When the two-sided panel is up, click the second tab to see the private values the other side never gets.
- **Paper** and **Slate** change the colours.

## Recording it

- Make the browser window at least 1440 × 860 and use full screen (Ctrl+Cmd+F).
- Do one full run first, so everything is warm.
- The lines at the bottom are word for word the ones in [NARRATION_SHORT.md](NARRATION_SHORT.md).

## If something goes wrong

- **A port is busy.** It picks the next free one and prints the address. The usual ones are 3000 for the page, 4100 for the demo and 8545 and 8546 for the chains.
- **The setup file can't be downloaded.** Run `npm run start:dev-proofs`. The rules still run, but the proofs are stand-ins, and the opening screen says so. Don't record in this mode.
- **Something looks stuck.** Press Ctrl+C and start again. Logs are in `.runtime/logs/`.
