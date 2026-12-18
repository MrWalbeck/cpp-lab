import {chapters,lessons} from './content';
import type {State} from './storage';
export const chapterProgress=(s:State)=>chapters.map((name,i)=>{const all=lessons.filter(l=>l.chapter===i+1);return {name,total:all.length,done:all.filter(l=>s.done.includes(l.id)).length};});
export type Achievement={id:string;name:string;description:string;got:boolean};
export function achievements(s:State):Achievement[]{
 const count=s.done.length, completed=chapterProgress(s).filter(x=>x.done===x.total).length, c=s.stats, cards=Object.values(s.cardReviews).filter(x=>x.reps>0).length;
 const rows:[string,string,string,boolean][]=[
 ['first-lesson','First step','Finish one lesson.',count>=1],['lessons-5','Getting started','Finish five lessons.',count>=5],['lessons-15','Steady learner','Finish 15 lessons.',count>=15],['lessons-30','Deep practice','Finish 30 lessons.',count>=30],['lessons-all','Across the course','Finish all included lessons.',count>=lessons.length],
 ['chapter-first','Chapter closed','Complete a chapter.',completed>=1],['chapters-3','Good foundations','Complete three chapters.',completed>=3],['chapters-6','Six chapters down','Complete six chapters.',completed>=6],
 ['first-run','Hello, compiler','Run a program successfully.',c.programRuns>=1],['runs-10','At the keyboard','Run 10 programs successfully.',c.programRuns>=10],['runs-25','Lab regular','Run 25 programs successfully.',c.programRuns>=25],
 ['first-lab','Sample passed','Pass all checks in a lab.',c.solved.length>=1],['labs-5','Test runner','Solve five different labs.',c.solved.length>=5],['labs-12','Lab bench','Solve 12 different labs.',c.solved.length>=12],['labs-25','Problem solver','Solve 25 different labs.',c.solved.length>=25],
 ['first-quiz','Quick check','Complete a quiz.',c.quizRuns>=1],['quizzes-5','Recall practice','Complete five quizzes.',c.quizRuns>=5],['answers-30','Thirty correct','Get 30 questions correct.',c.correct>=30],['accuracy','Strong recall','Get at least 80% correct across 30 or more answers.',c.answers>=30&&c.correct/c.answers>=.8],
 ['first-card','First flip','Successfully review a flashcard.',cards>=1],['cards-20','Spaced practice','Successfully review 20 distinct cards.',cards>=20],
 ['saved-5','Personal library','Bookmark five lessons.',s.bookmarks.length>=5]];
 return rows.map(([id,name,description,got])=>({id,name,description,got}));
}
