import {program} from './content';
export const MAX_PROGRAMS=100;
export const MAX_CODE=200000;
export const fileSuffix=/\.(cpp|cc|cxx|c|h|hh|hpp|hxx|txt)$/i;
export type Program={id:string;name:string;code:string;input:string;folder:string;favorite:boolean;updated:number};
export const templates={
  Blank:program(''),
  'Hello world':program('    cout << "Hello, C++!" << endl;'),
  'Input and output':program('    int number = 0;\n    cin >> number;\n    cout << number << endl;'),
  'For loop':program('    for (int i = 1; i <= 5; i++) {\n        cout << i << endl;\n    }'),
  Function:program('    cout << square(4) << endl;').replace('int main()', 'int square(int n) {\n    return n * n;\n}\n\nint main()'),
  Class:program('    Student student(80);\n    cout << student.getMark() << endl;').replace('int main()', 'class Student {\nprivate:\n    int mark;\npublic:\n    Student(int value) : mark(value) {}\n    int getMark() const { return mark; }\n};\n\nint main()'),
  Vector:program('    vector<int> values = {2, 4, 6};\n    for (int n : values) cout << n << endl;').replace('using namespace std;', '#include <vector>\nusing namespace std;'),
};
export function normalizeFilename(value:string){const input=value.trim().normalize('NFC');const name=fileSuffix.test(input)?input:input+'.cpp';return !input||name.length>80||/[/\\<>:"|?*\u0000-\u001f]/.test(name)||/^\.+/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)?null:name;}
export function createProgram(name:string,code:string,folder='',input=''):Program{
  return {id:crypto.randomUUID(),name,code,input,folder:folder.trim().slice(0,40),favorite:false,updated:Date.now()};
}
export function uniqueFilename(programs:Program[],name:string){let made=name, index=2;const suffix=fileSuffix.exec(name)?.[0]??'.cpp',stem=name.slice(0,-suffix.length);while(programs.some(p=>p.name.toLowerCase()===made.toLowerCase()))made=`${stem.slice(0,65)} ${index++}${suffix}`;return made;}
