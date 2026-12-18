import {labTopics,type Lab,type LabTopic} from '../courseTypes';
import {labs} from '../labBank';
const sourceTopics:Record<string,LabTopic>={
 'PF-1':'Basics and arithmetic','PF-2':'Decisions and menus','PF-3':'Decisions and menus',
 'PF-4':'Loops and number patterns','PF-5':'Loops and number patterns','PF-6':'Flowcharts and algorithms',
 'PF-7':'Functions','PF-8':'Arrays and matrices','OOP-1':'Functions','OOP-2':'Arrays and matrices',
 'OOP-3':'Pointers and memory','OOP-4':'Structures and records','OOP-5':'Classes and objects',
 'OOP-6':'Constructors and lifetime','OOP-7':'Static members and design',
};
export function topicOf(lab:Lab):LabTopic{
 if(lab.topic)return lab.topic;
 const source=lab.source.match(/(PF|OOP) Labs? (\d)/);
 return source?sourceTopics[`${source[1]}-${source[2]}`]??'Basics and arithmetic':'Arrays and matrices';
}
const parentTag:Record<LabTopic,string>={
 'Basics and arithmetic':'Math','Decisions and menus':'Conditionals','Loops and number patterns':'Loops','Flowcharts and algorithms':'Algorithms',
 'Functions':'Functions','Arrays and matrices':'Array','Pointers and memory':'Pointers','Structures and records':'Struct',
 'Classes and objects':'Classes','Constructors and lifetime':'Object lifetime','Static members and design':'Static members','Strings and hashing':'String','Search and graph algorithms':'Algorithms',
};
const exactTags:Partial<Record<string,string[]>>={
 'vowel-or-consonant':['String'],'grade-case-menu':['Switch','String'],'switch-calculator':['Switch','Math'],
 'restricted-arithmetic':['Math'],'if-calculator':['Math'],'atm-menu':['Switch'],
 'classroom-currency':['Switch','Math'],'weekday':['Switch'],'season-menu':['Switch'],
 'array-reverse':['Two Pointers'],'array-reverse-function':['Two Pointers'],'pointer-reverse-eight':['Array','Two Pointers'],
 'array-linear-function':['Linear Search','Functions'],'search-array':['Linear Search'],'pointer-search-ten':['Array','Linear Search'],
 'bubble-four':['Sorting'],'array-bubble-function':['Sorting','Functions'],'record-sort-marks':['Array','Sorting'],
 'frequency-map':['Hash Map'],'unique-marks':['Counting'],'pointer-out-extrema':['Array','Functions'],
 'lecture-reverse-columns':['Matrix'],'lecture-scale-cube':['Multidimensional Array'],'matrix-row-sum':['Matrix'],
 'class-dynamic-array':['Array','Pointers'],'record-dynamic-roster':['Array','Pointers'],
 'class-calc-overloads':['Overloading','Math'],'ctor-counter-lifetime':['Destructor'],
 'class-transfer-ledger':['Simulation'],'class-library-catalog':['Simulation','Linear Search'],
 'ctor-library-books':['Array','Destructor'],'ctor-shopping-cart':['Array','Destructor'],
 'record-roll-lookup':['Array','Linear Search'],'record-second-salary':['Array','Math'],
 'locker-two-scans':['Hash Map'],'ledger-exact-stretches':['Hash Map','Prefix Sum'],
 'festival-power-window':['Sliding Window','Two Pointers'],'split-the-supplies':['Prefix Sum','Math'],
 'walkway-closed-stations':['Graph','BFS'],'tide-board-lookup':['Segment Tree','Recursion'],
 'stage-reset-schedule':['Dynamic Programming','Binary Search','Sorting'],'courier-penalized-turns':['Graph','Shortest Path'],
 'storm-network-closures':['Graph','Disjoint Set'],'instrument-window-median':['Sliding Window','Multiset'],
};
export const tagsFor=(lab:Lab)=>[...new Set([parentTag[topicOf(lab)],...(exactTags[lab.id]??[])])];
const ordered=labs.map((lab,index)=>({lab,index})).filter(x=>x.lab.track!=='challenge').sort((a,b)=>labTopics.indexOf(topicOf(a.lab))-labTopics.indexOf(topicOf(b.lab))||a.index-b.index).map(x=>x.lab);
export const courseCatalog=ordered;
export const extraCatalog=labs.filter(lab=>lab.track==='challenge');
const numbers=new Map([...courseCatalog.map((lab,i)=>[lab.id,String(i+1).padStart(3,'0')] as const),...extraCatalog.map((lab,i)=>[lab.id,'E'+String(i+1).padStart(2,'0')] as const)]);
export const labNumber=(id:string)=>numbers.get(id)??'';
export type LabStatus='Solved'|'Attempted'|'Unattempted';
export const labStatus=(id:string,solved:ReadonlySet<string>,attempts:ReadonlySet<string>):LabStatus=>solved.has(id)?'Solved':attempts.has(id)?'Attempted':'Unattempted';
