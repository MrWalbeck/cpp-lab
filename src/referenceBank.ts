import {chapters,lessons} from './content';
export type ReferenceEntry={id:string;category:string;title:string;signature:string;description:string;source:string;body?:string;headers?:string[];lesson?:string};
type Row=[string,string,string,string];
const rows=(category:string,headers:string[],prefix:string,items:Row[]):ReferenceEntry[]=>items.map(([name,signature,description,example],i)=>{const body=prefix+(prefix?'\n':'')+example;return {id:category.toLowerCase().replace(/[^a-z]/g,'')+'-'+i,category,title:name,signature,description,body,headers,source:['#include <iostream>',...headers.map(x=>`#include <${x}>`),'using namespace std;','','int main() {',...body.split('\n').map(l=>'    '+l),'    return 0;','}'].join('\n')};});
const courseFunctions=rows('Math',['cmath'],'',[
 ['sqrt()','double sqrt(double x)','Calculate a nonnegative square root.','cout << sqrt(25);'],
]);
export const referenceBank:ReferenceEntry[]=[...lessons.map(l=>({id:'lesson-'+l.id,category:'Course syntax',title:l.title,signature:`Chapter ${l.chapter} · ${chapters[l.chapter-1]}`,description:l.summary,source:l.example,lesson:l.id})),...courseFunctions];
