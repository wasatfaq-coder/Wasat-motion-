import type {ReactNode} from 'react';
import {ANATOMY_CSS} from '../theme/anatomy';
import {COLORS as C} from '../theme/tokens';

export type ExplorerStop = {preview: ReactNode; caption: string; label?: string};
export type ExplorerPart = {
  id: string;
  title: string;
  question: string;
  prompt: string;
  limit?: string;
} & (
  | {kind: 'choices'; stops: readonly ExplorerStop[]}
  | {kind: 'demonstration'; action: string; stops: readonly ExplorerStop[]}
  | {kind: 'range'; action: string; stops: readonly ExplorerStop[]}
);
export type ExplorerModel = {
  title: string;
  introduction: string;
  parts: readonly ExplorerPart[];
  modelCss?: string;
};

export function validateExplorer(model: ExplorerModel) {
  if (!model.title.trim() || !model.introduction.trim() || model.parts.length < 2) {
    throw new Error('Provide a topic and at least two independently explorable parts.');
  }
  const ids = new Set<string>();
  for (const part of model.parts) {
    if (!/^[a-z][a-z0-9-]*$/.test(part.id) || ids.has(part.id)) throw new Error('Invalid or duplicate part: '+part.id);
    ids.add(part.id);
    if (!part.title.trim() || !part.question.trim() || !part.prompt.trim() || part.stops.length < 2 ||
      part.stops.some(s => s.preview == null || !s.caption.trim()) ||
      (part.kind === 'choices' && part.stops.some(s => !s.label?.trim())) ||
      (part.kind !== 'choices' && !part.action.trim())) {
      throw new Error('Provide controls and a visible before and after for '+part.id);
    }
  }
}

export const explorerCss = `
:root{color-scheme:light;--ink:${C.ink};--muted:${C.inkSoft};--paper:${C.bg};--white:${C.fillLight};--edge:${C.inkSoft};--accent:${C.accent};--soft-edge:${C.fillDark}}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.5 system-ui,sans-serif}
main{width:min(54rem,100%);margin:auto;padding:clamp(.8rem,3vw,2.4rem)}
header{border-bottom:1px solid var(--edge);margin:0 0 1.2rem;padding:0 0 1rem}
header p,h1,h2,.prompt{margin:0}
.kicker{color:var(--ink);font-size:.77rem;letter-spacing:.1em;font-weight:750;text-transform:uppercase}
h1{font-size:clamp(1.7rem,6vw,3rem);line-height:1.04;letter-spacing:-.04em;margin:.4rem 0 .65rem}
header p:last-child{max-width:45ch}
nav,.controls{display:flex;flex-wrap:wrap;gap:.45rem}
nav{margin-bottom:1rem}
nav button,.controls button{font:inherit;font-weight:650;min-height:44px;padding:.35rem .8rem;border:1px solid var(--edge);background:var(--white);border-radius:.5rem;color:var(--ink);cursor:pointer}
nav button[aria-selected="true"],button[aria-pressed="true"],button.primary{background:var(--ink);border-color:var(--ink);color:var(--white)}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
section{padding:clamp(.75rem,2.7vw,1.55rem);background:var(--white);border-radius:.9rem;border:1px solid var(--edge)}
h2{font-size:clamp(1.22rem,4.7vw,1.75rem);letter-spacing:-.02em;line-height:1.15}
.prompt{margin:.4rem 0 .8rem;color:var(--muted)}
.frames{overflow:hidden;border:1px solid var(--soft-edge);border-radius:.75rem;background:var(--paper);margin-bottom:.8rem}
.frame svg{display:block;width:100%;height:auto;max-height:58vh}
.result{font-weight:600;min-height:3em;margin:.7rem 0 0}
.note{font-size:.875rem;border-top:1px solid var(--soft-edge);color:var(--muted);padding-top:.6rem;margin:.5rem 0 0}
.range{flex:1;min-width:min(100%,13rem);display:grid;grid-template-columns:1fr auto;align-items:center}
.range output{font-variant-numeric:tabular-nums}
input[type="range"]{width:100%;min-height:44px;grid-column:span 2;accent-color:var(--accent);margin:0}
${ANATOMY_CSS}
`;

export function ExplorerPage({model, script}: {model: ExplorerModel; script: string}) {
  validateExplorer(model);
  return <html lang="ru"><head>
    <meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>{model.title + " · Wasat Motion"}</title>
    <style>{explorerCss + (model.modelCss ?? '')}</style>
  </head><body>
    <main>
      <header><p className="kicker">Wasat Motion · интерактив Anatomy</p>
        <h1>{model.title}</h1><p>{model.introduction}</p></header>
      <noscript><p>Чтобы управлять моделью, включи JavaScript в браузере.</p></noscript>
      <nav aria-label="Что исследовать" role="tablist">
        {model.parts.map((part, i) => <button key={part.id} type="button" role="tab" id={'tab-'+part.id}
          aria-controls={'part-'+part.id} aria-selected={i === 0} tabIndex={i === 0 ? 0 : -1} data-part={part.id}>{part.title}</button>)}
      </nav>
      {model.parts.map((part, i) => <section key={part.id} id={'part-'+part.id} role="tabpanel"
        aria-labelledby={'tab-'+part.id} data-panel={part.id} hidden={i !== 0}>
        <h2>{part.question}</h2><p className="prompt">{part.prompt}</p>
        <div className="frames iso" data-theme="light">
          {part.stops.map((stop, j) => <div data-frame={j} className="frame" hidden={j !== 0} key={j}>{stop.preview}</div>)}
        </div>
        <div className="controls">
          {part.kind === 'choices' && part.stops.map((stop, j) => <button key={j} type="button" data-choice={j}
            aria-pressed={j === 0}>{stop.label}</button>)}
          {part.kind === 'demonstration' && <button className="primary" type="button" data-play="">{part.action}</button>}
          {part.kind === 'range' && <label className="range"><span id={'label-'+part.id}>{part.action}</span>
            <output htmlFor={'range-'+part.id} data-value="">0%</output>
            <input id={'range-'+part.id} data-range="" aria-labelledby={'label-'+part.id} type="range" min="0" max={part.stops.length-1} defaultValue="0"/>
          </label>}
          {part.kind !== 'choices' && <button type="button" data-reset="">Сбросить</button>}
        </div>
        <p className="result" data-result="" role="status">{part.stops[0].caption}</p>
        <div hidden>{part.stops.map((stop,j) => <span key={j} data-caption={j}>{stop.caption}</span>)}</div>
        {part.limit && <p className="note">{part.limit}</p>}
      </section>)}
    </main>
    <script dangerouslySetInnerHTML={{__html: script}}/>
  </body></html>;
}
