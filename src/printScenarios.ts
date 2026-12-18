export type Puzzle={id:string;chapter:number;body:string;extra?:string;why:string;help:string};
export const puzzles:Puzzle[]=[];
for(let n=0;n<16;n++){
 const a=14+n*3,b=3+n%5,limit=2+n%5,delta=n%4+1,index=n%4;
 puzzles.push({id:`division-${n}`,chapter:1,body:`int a = ${a}, b = ${b};\ncout << a / b << " " << a % b;`,why:'Integer division gives the whole-number quotient; % gives the remainder.',help:`Find the largest multiple of ${b} no greater than ${a} and note what is left.`});
 const first=2+n,second=2+(n*7)%17;
 puzzles.push({id:`decision-${n}`,chapter:2,body:`int n = ${first}, limit = ${second};\nif (n % 2 == 0 && n > limit) {\n    cout << n - limit;\n} else {\n    cout << n + limit;\n}`,why:'The if branch is used only if both conditions hold; otherwise the else branch is used.',help:'Check the parity and the comparison separately. Then trace only the matching branch.'});
 puzzles.push({id:`triangles-${n}`,chapter:3,body:`int total = ${n};\nfor (int row = 1; row <= ${limit}; row++) {\n    for (int col = 1; col <= row; col++) total += ${delta};\n}\ncout << total;`,why:'The inner loop runs row times. Each pass adds the same amount.',help:'Make a row for each outer iteration. Count inner passes, then apply the starting total.'});
 puzzles.push({id:`reference-${n}`,chapter:4,extra:'void update(int &value, int change) {\n    value += change;\n}',body:`int first = ${n+3};\nint second = ${1+n%5};\nupdate(first, second);\ncout << first << " " << second;`,why:'The first argument is passed by reference. The second is copied and stays unchanged in main.',help:'Mark the parameter with &. That parameter refers to a variable in main.'});
 const r=[n,2+n%6,7+n,1+n%7];
 puzzles.push({id:`index-step-${n}`,chapter:5,body:`int values[] = {${r.join(', ')}};\nint i = ${index};\nvalues[i] += ${delta};\ncout << values[${index}] << " " << values[(i + 1) % 4];`,why:'Only the selected array element changes. The second index wraps to 0 if i + 1 is 4.',help:'Label positions 0 to 3, update only slot i, and compute the second index before reading it.'});
 puzzles.push({id:`records-${n}`,chapter:7,extra:'struct Result {\n    int earned;\n    int possible;\n};',body:`Result first{${n+2}, ${n+8}};\nResult second = first;\nsecond.earned += ${delta};\ncout << first.earned << " " << second.earned;`,why:'Assigning first to second creates a separate struct value, so only the copy changes.',help:'Draw two separate records. Follow the field name on the left of the assignment.'});
}
