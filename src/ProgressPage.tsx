import {chapterProgress} from './progressModel';
import {lessons} from './content';
import type {State} from './storage';
export default function ProgressPage({data}:{data:State}){
 const done=lessons.filter(l=>data.done.includes(l.id)).length;
 const accuracy=data.stats.answers?Math.round(data.stats.correct/data.stats.answers*100)+'%':'No attempts';
 return <><div className="page-heading"><div><h1>Your progress</h1><p>See how you're doing across the course.</p></div></div><div className="progress-page"><div><div className="stat-grid progress-stats" aria-label="Progress statistics">{[[done,'Lessons done'],[data.stats.programRuns,'Programs run'],[accuracy,'Quiz accuracy'],[data.stats.solved.length,'Labs passed']].map(([n,tag])=><div className="stat" key={tag}><span><b>{n}</b><small>{tag}</small></span></div>)}</div></div>
 <section className="panel"><h2>Chapters</h2><div className="chapter-list">{chapterProgress(data).map(c=><div key={c.name}><span>{c.name}<small>{c.done} / {c.total}</small></span><progress max={c.total} value={c.done}/></div>)}</div></section></div></>;
}
