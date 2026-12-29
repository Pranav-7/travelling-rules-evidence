import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CASES, CHECKS } from '@tre/shared/cases';
import { copy } from './firm/copy';
import { SHORT } from './firm/story';
import { dwellMs } from './pacing';
import { StageView } from './StageView';
import type { AuditResult, CaseResult, DemoState, KV, Outcome, TechStep } from './types';
import type { Theme } from './stage/palette';

const api = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(`/api${path}`, init);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body as T;
};

const pad = (n: number) => String(n).padStart(2, '0');
const when = (t: number) =>
  new Date(t * 1000).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;
const MARK: Record<Outcome, string> = { pass: '✓', stopped: '✕', refused: '✕' };

/** The beats that tell one case, for when the presenter picks it from the list. */
const beatsOf = (i: number) => SHORT.flatMap((b, n) => (b.case === i ? [n] : []));
const ALL = SHORT.map((_, n) => n);
/** Where each part of the guided walkthrough begins, for the progress bar. */
const CHAPTERS = ALL.filter((n) => n === 0 || SHORT[n].case !== SHORT[n - 1].case || SHORT[n].panel !== SHORT[n - 1].panel);

type Mode = { kind: 'home' } | { kind: 'play'; guided: boolean; list: number[]; at: number };

// ── Side panel ───────────────────────────────────────────────────────────

/**
 * The technical side of the same moment. Steps already told stay as one line;
 * the current one is open, with its real values and, where it matters, the
 * line of code that decides.
 */
function Tech({ steps, at }: { steps: TechStep[]; at: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [at, steps]);
  const open = Math.min(picked ?? at, steps.length - 1);
  const s = steps[open];
  const body = useRef<HTMLDivElement>(null);
  // In a short window the panel scrolls by itself, so the step being told is in view.
  useEffect(() => {
    // Newer browsers return a promise here, so nothing may be returned from the effect.
    void body.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open, steps]);
  return (
    <section className="tech" aria-label="Behind the scenes">
      <header>
        <h3>Behind the scenes</h3>
        <div className="tech-dots">
          {steps.slice(0, at + 1).map((x, i) => (
            <button
              key={x.title}
              className={i === open ? 'on' : ''}
              title={x.title}
              aria-label={`Step ${i + 1}: ${x.title}`}
              aria-current={i === open}
              onClick={() => setPicked(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </header>
      <motion.div key={s.title} ref={body} className="tech-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h4>{s.title}</h4>
        <p>{s.say}</p>
        <dl>
          {s.rows.map((r, j) => (
            <motion.div
              key={`${r.label}${j}`}
              className={`${r.side ?? ''} ${r.tone ?? ''}`}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + j * 0.06 }}
            >
              <dt>
                {r.side && <i title={r.side === 'private' ? 'Stays on the private side' : 'On the ledger, or sent to it'}>{r.side}</i>}
                {r.label}
              </dt>
              <dd>{r.value}</dd>
            </motion.div>
          ))}
        </dl>
        {s.code && (
          <figure className={`code ${s.code.tone ?? ''}`}>
            <figcaption>{s.code.at}</figcaption>
            <pre>{s.code.text}</pre>
          </figure>
        )}
      </motion.div>
    </section>
  );
}

function Parts({ active, tech }: { active?: number; tech?: ReactNode }) {
  return (
    <div className="panel-body">
      <h2>Who is on the table</h2>
      <ul className="parts">
        {copy.parts.map((p, i) => (
          <li key={p.name} className={`${p.tone}${active === undefined ? '' : active === i ? ' on' : ' off'}`}>
            <span className="part-dot" />
            <div>
              <strong>{p.name}</strong>
              {(!tech || active === i) && <p>{p.text}</p>}
            </div>
          </li>
        ))}
      </ul>
      {tech}
    </div>
  );
}

function CheckList({ result, revealed, brief }: { result?: CaseResult; revealed: number; brief: boolean }) {
  return (
    <ol className="checks">
      {CHECKS.map((c, i) => {
        const r = i < revealed ? result?.checks[i] : undefined;
        const state = r?.status ?? 'wait';
        return (
          <li key={c.label} className={state}>
            <span className="check-mark">
              <AnimatePresence>
                {r && r.status !== 'skip' && (
                  <motion.span
                    key={r.status}
                    initial={{ scale: 0, rotate: -40 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 18, delay: i * 0.12 }}
                  >
                    {r.status === 'pass' ? '✓' : '✕'}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className="check-text">
              {c.label}
              {r && (!brief || r.status === 'fail') && <small>{r.detail}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Rows({ rows, hidden }: { rows: KV[]; hidden?: boolean }) {
  return (
    <dl className="rows">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{hidden ? <span className="bar" style={{ width: `${Math.min(11, Math.max(4, r.value.length * 0.52))}em` }} aria-label="hidden" /> : r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The same case from both sides of the glass. Hidden values are bars, because that side never receives them. */
function Sees({ result, side, setSide }: { result: CaseResult; side: 'shared' | 'private'; setSide: (s: 'shared' | 'private') => void }) {
  return (
    <motion.div className="sees" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <div className="seg wide" role="tablist" aria-label="Look as">
        {(['shared', 'private'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={side === k} className={side === k ? 'on' : ''} onClick={() => setSide(k)}>
            {copy[k].name}
          </button>
        ))}
      </div>
      <h3>{copy.shared.heading}</h3>
      {result.seen.length ? <Rows rows={result.seen} /> : <p className="nothing">Nothing. It never left the private side.</p>}
      <h3 className={side === 'shared' ? 'locked' : ''}>{copy.private.heading}</h3>
      <Rows rows={result.kept} hidden={side === 'shared'} />
    </motion.div>
  );
}

function CasePanel({
  i,
  result,
  revealed,
  stamp,
  sees,
  side,
  setSide,
  tech,
}: {
  i: number;
  result?: CaseResult;
  revealed: number;
  stamp: boolean;
  sees: boolean;
  side: 'shared' | 'private';
  setSide: (s: 'shared' | 'private') => void;
  tech?: ReactNode;
}) {
  const c = CASES[i];
  return (
    <div className={`panel-body${tech ? ' with-tech' : ''}`}>
      <p className="over">
        {copy.caseWord} {pad(i + 1)}
      </p>
      <h2>{c.title}</h2>
      <p className="case-line">{c.line}</p>
      {sees && result?.outcome === 'pass' ? (
        <p className="checks-short">
          {CHECKS.map((x) => (
            <i key={x.label}>✓</i>
          ))}
          <span>all {CHECKS.length} hold</span>
        </p>
      ) : (
        <CheckList result={result} revealed={revealed} brief={!!tech} />
      )}
      <div className="stamp-slot">
        <AnimatePresence>
          {stamp && result && (
            <motion.div
              key={c.id}
              className={`stamp ${result.outcome}`}
              initial={{ opacity: 0, scale: 1.5, rotate: -7 }}
              animate={{ opacity: 1, scale: 1, rotate: -1.5 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 330, damping: 21, delay: 0.35 }}
            >
              {result.outcomeLabel}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {sees && result ? <Sees result={result} side={side} setSide={setSide} /> : tech}
    </div>
  );
}

function AuditPanel({ audit }: { audit: AuditResult[] | null }) {
  return (
    <div className="panel-body">
      <h2>Replayed from the ledger</h2>
      <p className="case-line">Each proof is taken back out of its transaction and run through the on-chain verifier again.</p>
      {audit?.map((a, i) => (
        <motion.div key={a.title} className="audit" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.25 }}>
          <strong>{a.title}</strong>
          {a.checks.map((c) => (
            <p key={c.label} className={c.ok ? 'ok' : 'bad'}>
              <span>{c.ok ? '✓' : '✕'}</span>
              <span>
                {c.label}
                <small>{c.detail}</small>
              </span>
            </p>
          ))}
        </motion.div>
      ))}
    </div>
  );
}

function Recap() {
  return (
    <div className="panel-body recap">
      <h2>What it would change</h2>
      <h3>New</h3>
      <ul>
        {copy.recap.changes.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <h3>Same as today</h3>
      <ul>
        {copy.recap.same.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <h3>What this demo doesn’t show</h3>
      <ul>
        {copy.recap.limits.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/** What happened on the ledger, for the technical questions. */
function Details({ s, result, close }: { s: DemoState; result: CaseResult; close: () => void }) {
  return (
    <motion.aside
      className="details"
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 40, opacity: 0 }}
      transition={{ duration: 0.22 }}
    >
      <header>
        <h2>Step by step</h2>
        <button className="btn quiet" onClick={close}>
          Close
        </button>
      </header>
      <ol className="steps">
        {result.events.map((e) => (
          <li key={e.title} className={e.status}>
            <p className="over">
              {e.actor} · {when(e.at)}
            </p>
            <strong>{e.title}</strong>
            <p>{e.detail}</p>
            {e.tx && <code>tx {short(e.tx)}</code>}
          </li>
        ))}
      </ol>
      <div className="under-hood">
        {result.proof && (
          <p>
            Proof {short(result.proof.hash)}, {result.proof.bytes.toLocaleString('en-GB')} bytes, made in {(result.proof.provingMs / 1000).toFixed(1)}s
          </p>
        )}
        {s.chains.map((c) => (
          <p key={c.id}>
            Chain {c.id}: contract {short(c.contract)}, verifier {short(c.verifier)}
          </p>
        ))}
      </div>
    </motion.aside>
  );
}

// ── Shell ────────────────────────────────────────────────────────────────

const Key = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>;

export function App() {
  const [s, setS] = useState<DemoState | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'home' });
  const [theme, setTheme] = useState<Theme>('paper');
  const [manual, setManual] = useState(true);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditResult[] | null>(null);
  const [side, setSide] = useState<'shared' | 'private'>('shared');
  const [details, setDetails] = useState(false);
  /** Goes up whenever the presenter leaves or restarts, so a slow step cannot land on the wrong screen. */
  const token = useRef(0);
  const working = useRef(false);
  /** When the last line appeared. Two presses closer together than this are one press. */
  const lastMove = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const next = await api<DemoState>('/state');
      setS(next);
      setError(null);
      return next;
    } catch (e) {
      setError(`Waiting for the demo service. ${(e as Error).message}`);
      setTimeout(() => void refresh(), 1500);
      return null;
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  /** Shows one beat. If its case has not run yet, runs it on the chain first (and any before it, since they share a clock). */
  const go = useCallback(async (guided: boolean, list: number[], at: number) => {
    const b = SHORT[list[at]];
    const mine = token.current;
    working.current = true;
    setBusy(true);
    try {
      if (b.case !== undefined) {
        let st = await api<DemoState>('/state');
        while (st.cases.length <= b.case) {
          await api('/next', { method: 'POST' });
          st = await api<DemoState>('/state');
        }
        if (mine !== token.current) return;
        setS(st);
      }
      if (b.panel === 'audit') {
        const a = await api<AuditResult[]>('/audit');
        if (mine !== token.current) return;
        setAudit(a);
      }
      if (mine !== token.current) return;
      if (b.sees) setSide(b.sees);
      setMode({ kind: 'play', guided, list, at });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (mine === token.current) {
        working.current = false;
        setBusy(false);
      }
    }
  }, []);

  const home = useCallback(() => {
    token.current += 1;
    working.current = false;
    setBusy(false);
    setPaused(false);
    setDetails(false);
    setMode({ kind: 'home' });
  }, []);

  const reset = useCallback(async () => {
    home();
    setBusy(true);
    try {
      await api('/reset', { method: 'POST' });
      setAudit(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [home, refresh]);

  const startGuided = async () => {
    await reset();
    await go(true, ALL, 0);
  };
  const startCase = (i: number) => {
    token.current += 1;
    setPaused(false);
    void go(false, beatsOf(i), 0);
  };

  const move = useCallback(
    (d: 1 | -1) => {
      if (mode.kind !== 'play' || working.current || Date.now() - lastMove.current < 450) return;
      lastMove.current = Date.now();
      const at = mode.at + d;
      if (at < 0) return;
      if (at < mode.list.length) return void go(mode.guided, mode.list, at);
      if (mode.guided) home();
    },
    [mode, go, home],
  );

  const n = mode.kind === 'play' ? mode.list[mode.at] : -1;
  const beat = n >= 0 ? SHORT[n] : null;
  const atEnd = mode.kind === 'play' && mode.at === mode.list.length - 1;

  // Automatic pacing: move on after the line has had time to be read.
  useEffect(() => {
    if (!beat || manual || paused || busy || atEnd) return;
    const t = setTimeout(() => move(1), dwellMs(beat));
    return () => clearTimeout(t);
  }, [beat, manual, paused, busy, atEnd, move]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A key held down a little too long must not run through several lines.
      if (e.repeat) return e.preventDefault();
      const k = e.key;
      if (k === 'Escape') return details ? setDetails(false) : home();
      if (mode.kind !== 'play') return;
      if (k === 'd' || k === 'D') return setDetails((v) => !v);
      if (k === ' ' && !manual) {
        e.preventDefault();
        return setPaused((p) => !p);
      }
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k)) {
        e.preventDefault();
        move(1);
      } else if (['ArrowLeft', 'PageUp'].includes(k)) {
        e.preventDefault();
        move(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, manual, details, move, home]);

  const result = beat?.case !== undefined ? s?.cases[beat.case] : undefined;
  const chapter = useMemo(() => CHAPTERS.filter((c) => c <= n).length - 1, [n]);
  const shownDone = (i: number) => s?.cases[i] !== undefined;

  return (
    <div className={`shell ${mode.kind}${mode.kind === 'play' && mode.guided ? ' guided' : ''}`}>
      <header className="top">
        <button className="brand" onClick={home}>
          <span className="brand-mark">✓</span>
          <span>
            {copy.title}
            <small>{copy.tagline}</small>
          </span>
        </button>
        {mode.kind === 'play' && mode.guided && (
          <div className="progress" aria-hidden>
            {CHAPTERS.map((from, i) => {
              const to = CHAPTERS[i + 1] ?? SHORT.length;
              const fill = i < chapter ? 1 : i > chapter ? 0 : (n - from + 1) / (to - from);
              return (
                <span key={from} style={{ flexGrow: to - from }}>
                  <i style={{ transform: `scaleX(${fill})` }} />
                </span>
              );
            })}
          </div>
        )}
        <div className="tools">
          {beat?.case !== undefined && result && (
            <button className="btn quiet" onClick={() => setDetails((v) => !v)}>
              Step by step <Key>D</Key>
            </button>
          )}
          {mode.kind === 'play' && (
            <button className="btn quiet" onClick={home}>
              Leave <Key>Esc</Key>
            </button>
          )}
          {mode.kind === 'home' && (
            <>
              <label className="switch">
                <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
                <i /> I press → myself
              </label>
              <div className="seg" role="radiogroup" aria-label="Theme">
                {(['paper', 'slate'] as const).map((t) => (
                  <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>
                    {t === 'paper' ? 'Paper' : 'Slate'}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      <main>
        <StageView view={beat?.view ?? 'home'} theme={theme} />

        <AnimatePresence>
          {mode.kind === 'home' && (
            <motion.section
              className="home"
              initial={{ opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h1>{copy.title}</h1>
              <p className="lede">{copy.lede}</p>
              <button className="btn main" onClick={() => void startGuided()} disabled={!s || busy}>
                {busy ? 'Getting ready…' : 'Start the 3 minute walkthrough'}
              </button>
              {(['pass', 'stop'] as const).map((g) => (
                <div key={g} className={`case-group ${g}`}>
                  <h2>{copy.groups[g]}</h2>
                  {CASES.map((c, i) =>
                    (c.expected === 'pass') === (g === 'pass') ? (
                      <button key={c.id} onClick={() => startCase(i)} disabled={!s || busy}>
                        <span className="case-no">{pad(i + 1)}</span>
                        <span>
                          {c.title}
                          <small>{c.line}</small>
                        </span>
                        <span className={`case-mark ${shownDone(i) ? s!.cases[i].outcome : ''}`}>{shownDone(i) ? MARK[s!.cases[i].outcome] : ''}</span>
                      </button>
                    ) : null,
                  )}
                </div>
              ))}
              <p className="note">{copy.note}</p>
              <p className="note">
                {s
                  ? s.proofSystem === 'ultrahonk'
                    ? 'Real zero-knowledge proofs, checked on a local chain.'
                    : 'Development proofs: the rules run, the proofs are stand-ins.'
                  : 'Connecting…'}{' '}
                {!!s?.cases.length && (
                  <button className="link" onClick={() => void reset()} disabled={busy}>
                    Start fresh
                  </button>
                )}
              </p>
            </motion.section>
          )}
        </AnimatePresence>

        {beat && (
          <motion.aside className="panel" initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.35 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={`${beat.panel}-${beat.case ?? ''}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                {beat.panel === 'parts' && (
                  <Parts active={beat.part} tech={beat.tech !== undefined && s ? <Tech steps={s.setup} at={beat.tech} /> : undefined} />
                )}
                {beat.panel === 'case' && (
                  <CasePanel
                    i={beat.case!}
                    result={result}
                    revealed={beat.checks ?? 0}
                    stamp={!!beat.stamp}
                    sees={!!beat.sees}
                    side={side}
                    setSide={setSide}
                    tech={result && beat.tech !== undefined ? <Tech steps={result.tech} at={beat.tech} /> : undefined}
                  />
                )}
                {beat.panel === 'audit' && <AuditPanel audit={audit} />}
                {beat.panel === 'recap' && <Recap />}
              </motion.div>
            </AnimatePresence>
          </motion.aside>
        )}

        {beat && (
          <div className="caption-row">
            <div className="caption-box" aria-live="polite">
              <AnimatePresence mode="wait">
                <motion.p
                  key={beat.text}
                  className={`caption ${beat.tone ?? ''}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24 }}
                >
                  {beat.text}
                </motion.p>
              </AnimatePresence>
            </div>
            <span className="count" aria-hidden>
              {mode.kind === 'play' ? `${mode.at + 1} / ${mode.list.length}` : ''}
            </span>
            <div className="nav">
              <button className="btn quiet" onClick={() => move(-1)} disabled={busy || mode.kind !== 'play' || mode.at === 0} aria-label="Back">
                ←
              </button>
              {manual || atEnd ? (
                <button className="btn next" onClick={() => (!atEnd ? move(1) : Date.now() - lastMove.current > 450 && home())} disabled={busy}>
                  {busy ? 'Proving…' : atEnd ? 'Done' : 'Next →'}
                </button>
              ) : (
                <button className="btn next" onClick={() => setPaused((p) => !p)}>
                  {paused ? 'Resume' : 'Pause'}
                </button>
              )}
            </div>
          </div>
        )}

        <AnimatePresence>{details && result && s && <Details s={s} result={result} close={() => setDetails(false)} />}</AnimatePresence>
        {error && <div className="toast">{error}</div>}
      </main>
    </div>
  );
}
