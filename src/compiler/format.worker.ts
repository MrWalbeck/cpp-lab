import init,{format} from '@wasm-fmt/clang-format/vite';
let ready:ReturnType<typeof init>|undefined;
self.onmessage=async({data}:{data:string})=>{
  try{await(ready??=init());self.postMessage({code:format(data,'main.cpp','{BasedOnStyle: LLVM, IndentWidth: 4, ColumnLimit: 88, SortIncludes: Never, AllowShortFunctionsOnASingleLine: None}')});}
  catch{self.postMessage({error:'Could not format this draft. The code was not changed.'});}
};
