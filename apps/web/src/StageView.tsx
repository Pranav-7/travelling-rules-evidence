import { useEffect, useRef, useState } from 'react';
import { Stage } from './stage/engine';
import type { Theme } from './stage/palette';
import { buildScene, views } from './firm/scene';

/** Hosts the 3D stage and tells it which picture to show. */
export function StageView({ view, theme }: { view: string; theme: Theme }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [problem, setProblem] = useState(false);
  const wanted = useRef(view);
  wanted.current = view;

  useEffect(() => {
    let gone = false;
    void (async () => {
      // Some models have words painted on them, so the fonts must be ready first.
      await Promise.all([document.fonts.load('600 40px "IBM Plex Mono"'), document.fonts.load('700 40px "Source Serif 4 Variable"')]);
      if (gone || !host.current) return;
      try {
        stage.current = new Stage(host.current, theme);
      } catch {
        setProblem(true);
        return;
      }
      buildScene(stage.current);
      stage.current.show(views[wanted.current], { jump: true });
    })();
    return () => {
      gone = true;
      stage.current?.dispose();
      stage.current = null;
    };
    // The stage is built once; theme changes repaint it in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => stage.current?.show(views[view]), [view]);
  useEffect(() => stage.current?.setTheme(theme), [theme]);

  return (
    <div className="stage-host" ref={host} aria-hidden>
      {problem && <p className="stage-problem">This browser could not start its 3D view (WebGL). The cases, the checks and the replay still work.</p>}
    </div>
  );
}
