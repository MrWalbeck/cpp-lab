import {answerFeedback} from './feedback';
import {useMemo,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Check,RotateCcw} from 'lucide-react';
import {chapters} from './content';
import {questionBank,stableShuffle,type Question,type QuestionMode} from './questionBank';
import type {State} from './storage';
const labels={quick:'Quick quiz',topic:'Topic quiz',trace:'What prints?',bug:'Find the bug',blank:'Fill in the blank',order:'Order the lines',exam:'Exam mode',review:'Mistakes review',synced:'Updated questions'} as const;
type Mode=keyof typeof labels;
const baseKinds=new Set(['trace','bug','blank','order']);
const displayChoice=(q:Question,x:string)=>q.lineChoices?`Line ${x}`:x;
function choose(mode:Mode,chapter:number,round:number,review:string[],synced:Question[]){
 const seed=`${mode}-${chapter}-${round}`;const shuffled=(values:Question[])=>stableShuffle(values,seed);
 if(mode==='synced')return shuffled(synced).slice(0,10);
 if(mode==='review')return review.flatMap(id=>[...questionBank,...synced].find(q=>q.id===id)??[]).slice(0,12);
 if(mode==='topic')return shuffled(questionBank.filter(q=>q.chapter===chapter)).slice(0,10);
 if(baseKinds.has(mode))return shuffled(questionBank.filter(q=>q.mode===mode as QuestionMode)).slice(0,10);
 if(mode==='exam')return shuffled(questionBank).slice(0,20);
 const first=questionBank.filter(q=>['concept-for','concept-do-while','concept-break'].includes(q.id));
 return [...first,...shuffled(questionBank.filter(q=>!first.includes(q))).slice(0,7)];
}
export default function QuizPage({data,update,synced}:{data:State;update:(p:Partial<State>)=>void;synced?:Question[]}){
 const [params]=useSearchParams();const m=params.get('mode') as Mode|null;const mode=m&&Object.hasOwn(labels,m)?m:'quick';
 return <QuizSession key={mode} data={data} update={update} mode={mode} synced={synced??[]}/>;
}
function QuizSession({data,update,mode,synced}:{data:State;update:(p:Partial<State>)=>void;mode:Mode;synced:Question[]}){
 const [chapter,setChapter]=useState(1),[round,setRound]=useState(0),[step,setStep]=useState(0),[replies,setReplies]=useState<string[]>([]),[hint,setHint]=useState(0),[reveal,setReveal]=useState(false),[review,setReview]=useState(false),[began,setBegan]=useState(()=>performance.now()),[elapsed,setElapsed]=useState(0);
 const [reviewQueue,setReviewQueue]=useState(data.stats.review);
 const set=useMemo(()=>choose(mode,chapter,round,reviewQueue,synced.map(q=>({...q,id:'sync-'+q.id}))),[mode,chapter,round,reviewQueue,synced]);const q=set[step];const exam=mode==='exam',selected=replies[step];
 const missed=set.filter((x,i)=>replies[i]!==undefined&&replies[i]!==x.answer),score=set.filter((x,i)=>replies[i]===x.answer).length;
 const restart=(c=chapter)=>{setChapter(c);setRound(r=>r+1);setStep(0);setReplies([]);setHint(0);setReveal(false);setReview(false);setBegan(performance.now());setElapsed(0);if(mode==='review')setReviewQueue(data.stats.review);};
 const finish=()=>{const time=Math.max(0,Math.round((performance.now()-began)/1000));setElapsed(time);const wrong=new Set(data.stats.review);set.forEach((q,i)=>replies[i]===q.answer?wrong.delete(q.id):wrong.add(q.id));
  const stats={...data.stats,answers:data.stats.answers+set.length,correct:data.stats.correct+score,quizRuns:data.stats.quizRuns+1,review:[...wrong].slice(-2000)};update({stats});};
 const advance=()=>{if(selected===undefined)return;if(step===set.length-1)finish();setStep(step+1);setHint(0);setReveal(false);};
 const topics=[...new Set(missed.map(q=>q.chapter))];
 return <><div className="page-heading"><div><h1>{labels[mode]}</h1><p>{exam?'Mixed topics · No hints until after the exam':'Practice at your own pace.'}</p></div></div><Link to="/practice" className="backlink"><ArrowLeft size={17}/> Back to practice</Link>
 {mode==='topic'&&<label className="topic-picker">Choose a chapter<select disabled={replies.length>0&&!!q} value={chapter} onChange={e=>restart(Number(e.target.value))}>{chapters.map((name,i)=><option key={name} value={i+1}>{i+1}. {name}</option>)}</select></label>}
 {!set.length?<section className="panel"><h2>{mode==='review'?'No mistakes to review':'No questions found'}</h2><p>{mode==='review'?'After a quiz, missed questions appear here.':'Choose another practice mode.'}</p><Link className="primary" to="/quiz">Start quick quiz <ArrowRight size={17}/></Link></section>:q?<section className="panel quiz-card"><div className="question-meta"><div className="eyebrow">Question {step+1} of {set.length}</div><small>{chapters[q.chapter-1]} · {q.difficulty}</small></div><progress value={step} max={set.length}/><h2>{q.prompt}</h2>{q.code&&<pre className="question-code">{q.code}</pre>}
 {q.choices.map(choice=><button key={choice} className={'option '+(selected===choice?'selected':'')} disabled={selected!==undefined} onClick={()=>{if(selected===undefined){setReplies(r=>r.length>step?r:[...r,choice]);if(!exam)answerFeedback(data,choice===q.answer);}}}>{displayChoice(q,choice)}</button>)}{selected!==undefined&&<p role="status">Answer recorded.</p>}
 {!exam&&<div className="help-steps"><div>{hint<2&&<button className="secondary" onClick={()=>setHint(hint+1)}>{hint?'Get an approach':'I need a hint'}</button>}{selected!==undefined&&<button className="secondary" aria-expanded={reveal} onClick={()=>setReveal(!reveal)}>{reveal?'Hide solution':'Reveal solution'}</button>}</div>{q.hints.slice(0,hint).map((h,i)=><p key={h}><strong>{i?'Approach: ':'In simple words: '}</strong>{h}</p>)}{reveal&&<div className="revealed"><strong>Solution</strong><p>{displayChoice(q,q.answer)}. {q.why}</p></div>}</div>}
 {selected!==undefined&&<button className="primary" onClick={advance}>{step===set.length-1?'Show results':'Continue'}<ArrowRight size={17}/></button>}</section>:
 <section className="panel quiz-results"><div className="eyebrow">Practice complete</div><h2>{score} of {set.length} correct</h2><div className="stat-grid"><div className="stat"><span><b>{Math.round(score/set.length*100)}%</b><small>Accuracy</small></span></div><div className="stat"><span><b>{Math.floor(elapsed/60)}m {elapsed%60}s</b><small>Time</small></span></div></div><p>{topics.length?'Review: '+topics.map(t=>chapters[t-1]).join(', '):'Every answer matched.'}</p><div className="diagram-buttons"><button className="secondary" onClick={()=>restart()}><RotateCcw size={16}/> Try again</button>{missed.length>0&&<button className="secondary" aria-expanded={review} onClick={()=>setReview(!review)}>{review?'Hide review':'Review missed answers'}</button>}<Link to="/practice" className="primary"><Check size={16}/> Finish</Link></div>{review&&missed.map(x=><div className="review-question" key={x.id}><strong>{x.prompt}</strong>{x.code&&<pre>{x.code}</pre>}<p>{displayChoice(x,x.answer)}. {x.why}</p></div>)}</section>}</>;
}
