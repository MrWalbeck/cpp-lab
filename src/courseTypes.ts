export type Lesson = {chapter:number; source?:string; id:string; title:string; summary:string; concept:string; example:string; output:string; goal:string; points:string[]};
export type LabCase={input:string;output:string};
export const labTopics = ['Basics and arithmetic','Decisions and menus','Loops and number patterns','Flowcharts and algorithms','Functions','Arrays and matrices','Pointers and memory','Structures and records','Classes and objects','Constructors and lifetime','Static members and design','Strings and hashing','Search and graph algorithms'] as const;
export type LabTopic=(typeof labTopics)[number];
export type Lab={id:string;title:string;source:string;level:'Easy'|'Medium'|'Hard';statement:string;hints:[string,string];cases:LabCase[];solution:string;starter:string;topic?:LabTopic;track?:'challenge';inputFormat?:string;outputFormat?:string;constraints?:string[];sampleCount?:number};
