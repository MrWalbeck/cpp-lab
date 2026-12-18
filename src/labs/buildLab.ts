import type {Lab,LabTopic} from '../courseTypes';
export type CourseRow=[id:string,title:string,statement:string,hint:string,cases:string[],body:string,definitions?:string,headers?:string[]];
export const cases=(rows:string[])=>rows.map(text=>{const i=text.indexOf('|');if(i<0)throw Error('Missing test separator');return {input:text.slice(0,i),output:text.slice(i+1)};});
export function makeCourse(topic:LabTopic,source:string,rows:CourseRow[],level:Lab['level']='Easy'):Lab[]{
 return rows.map(([id,title,statement,hint,checks,body,definitions='',headers=[]])=>{
  const base=['iostream',...headers].map(h=>`#include <${h}>`).join('\n')+'\nusing namespace std;\n\n';
  return {id,title,topic,source,level,statement,hints:['Trace a small sample by hand and decide what value changes at each step.',hint],cases:cases(checks),solution:base+(definitions?definitions+'\n\n':'')+`int main() {\n${body}\nreturn 0;\n}\n`,starter:base+'int main() {\n    return 0;\n}\n'};
 });
}
