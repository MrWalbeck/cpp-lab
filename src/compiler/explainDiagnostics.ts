export type CppDiagnostic={line:number;col:number;severity:'error'|'warning';raw:string;message:string};
export function explainDiagnostic(raw:string,line:number){
 const at=` on line ${line}`;
 let m:RegExpExecArray|null;
 if(/^expected ';'/.test(raw))return `A semicolon (;) is missing${at}. Check the end of the statement.`;
 if(/^expected '}'/.test(raw))return `A closing brace (}) is missing near line ${line}. Check the matching opening brace.`;
 if(/^expected '\)'/.test(raw))return `A closing parenthesis, ')', is missing near line ${line}. Check the matching opening parenthesis.`;
 if(/^expected expression/.test(raw))return `C++ expected a value or expression${at}. Check for a missing value or an extra comma or operator.`;
 if((m=/^use of undeclared identifier '([^']+)'(?:; did you mean '([^']+)'\?)?/.exec(raw)))return `C++ doesn't know '${m[1]}'${at}. ${m[2]?`Did you mean '${m[2]}'?`:'Check the spelling or declare it before using it.'}`;
 if((m=/^unknown type name '([^']+)'/.exec(raw)))return `C++ doesn't recognize the type '${m[1]}'${at}. Check its spelling, header, or declaration.`;
 if((m=/^'([^']+)' file not found/.exec(raw)))return `C++ cannot find the header '${m[1]}'${at}. Check the name in #include.`;
 if((m=/^(?:redefinition of|redeclaration of) '([^']+)'/.exec(raw)))return `'${m[1]}' is declared again${at}. Check the earlier declaration.`;
 if(/^no matching function for call/.test(raw))return `The function call${at} doesn't match a declaration. Check the number and types of the arguments.`;
 if(/^invalid operands to binary expression/.test(raw))return `This operator cannot use those two types${at}. Check the values on both sides.`;
 if(/^non-void function does not return a value/.test(raw))return `This function needs to return a value. Check that every path can reach a return statement near line ${line}.`;
 if(/^missing terminating ["'] character/.test(raw))return `A quotation mark is missing${at}. Check both ends of the text or character.`;
 return raw;
}
export function parseCppDiagnostics(raw:string){
 return raw.split('\n').flatMap((value):CppDiagnostic[]=>{
  const m=/(?:^|[\\/])main\.cpp:(\d+):(\d+): (fatal error|error|warning): (.+)$/.exec(value);
  if(!m)return [];
  const line=Number(m[1]);const col=Number(m[2]);if(!Number.isSafeInteger(line)||!Number.isSafeInteger(col)||line<1||col<1)return [];
  return [{line,col,severity:m[3]==='warning'?'warning':'error',raw:m[4],message:explainDiagnostic(m[4],line)}];
 });
}
