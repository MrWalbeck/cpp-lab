import type {Tree} from '@yowasp/clang';

export type DiagramFile={path:string;source:string};
export const SOURCE_TYPES=/\.(?:cc|cpp|cxx|c\+\+|c)$/i;
export const PROJECT_TYPES=/\.(?:cc|cpp|cxx|c\+\+|c|h|hh|hpp|hxx|h\+\+|ipp|tpp|inl|inc|ixx|cppm)$/i;
export const MAX_PROJECT_BYTES=8*1024*1024;
const disallowed=new Set(['.','..','__proto__','constructor','prototype']);
export const projectPath=(p:string)=>p.replaceAll('\\','/');
export function usableProjectPath(base:string){
 return base.length<=500&&base.split('/').every(p=>p.length>0&&!disallowed.has(p)&&!/[\u0000-\u001f\u007f]/.test(p)&&!p.includes(':'))&&PROJECT_TYPES.test(base);
}
export async function importDiagramFiles(items:FileList|File[]){
 const candidates=Array.from(items).filter(f=>PROJECT_TYPES.test(f.name));
 if(!candidates.length)throw Error('Choose a folder or C++ source and header files.');
 if(candidates.reduce((sum,f)=>sum+f.size,0)>MAX_PROJECT_BYTES)throw Error('The selected C++ files exceed the 8 MB workspace size. Choose a smaller source folder.');
 const paths=candidates.map(f=>projectPath(f.webkitRelativePath||f.name));
 const root=paths[0].split('/')[0];const dropRoot=paths.every(p=>p.startsWith(root+'/'));
 const names=new Set<string>();const valid=paths.map(p=>dropRoot?p.slice(root.length+1):p).map(p=>{
  if(!usableProjectPath(p))throw Error('A selected C++ file has an unsupported path.');
  if(names.has(p))throw Error(`More than one file is named ${p}. Use Add folder to preserve subfolders.`);
  names.add(p);return p;
 });
 return Promise.all(candidates.map(async(f,i)=>({path:valid[i],source:await f.text()})));
}
export function virtualFiles(files:DiagramFile[]):Tree{
 const root:Tree=Object.create(null);const project:Tree=Object.create(null);root.project=project;
 for(const {path,source} of files){
  if(!usableProjectPath(path))throw Error('The C++ project contains an invalid file path.');
  const parts=path.split('/'),name=parts.pop()!;let dir=project;
  for(const key of parts){const prev=dir[key];if(prev&&typeof prev==='string')throw Error('A selection uses the same name for a file and a folder.');dir=(dir[key]??=Object.create(null)) as Tree;}
  if(Object.hasOwn(dir,name))throw Error(`Duplicate project path: ${path}.`);
  dir[name]=source;
 }
 return root;
}
const directory=(file:string)=>file.slice(0,Math.max(0,file.lastIndexOf('/')));
const join=(folder:string,file:string)=>{
 const parts=(folder+'/'+file).split('/');const path:string[]=[];
 for(const token of parts){if(token==='..'){if(!path.length)return '';path.pop();}else if(token&&token!=='.')path.push(token);}
 return path.join('/');
};
export function projectUnits(files:DiagramFile[]){
 const includeDirs=new Set(['','include','src','headers']);const byPath=new Map(files.map(f=>[f.path,f]));
 for(const file of files){const dirs=file.path.split('/').slice(0,-1);dirs.forEach((name,i)=>{if(name==='include'||name==='headers')includeDirs.add(dirs.slice(0,i+1).join('/'));});}
 const deps=new Map<string,Set<string>>();
 for(const file of files){const includes=new Set<string>();
  for(const m of file.source.matchAll(/^\s*#\s*include\s*(["<])([^"<>\r\n]+)[">]/gm)){
   const opts=m[1]==='"'?[directory(file.path),...includeDirs]:[...includeDirs];
   const match=opts.map(dir=>join(dir,m[2])).find(path=>byPath.has(path));if(match)includes.add(match);
  }
  deps.set(file.path,includes);
 }
 const used=new Set<string>();const units:{path:string;files:Set<string>}[]=[];
 const add=(path:string)=>{
  const found=new Set<string>(),todo=[path];while(todo.length){const next=todo.pop()!;if(found.has(next))continue;found.add(next);used.add(next);for(const child of deps.get(next)??[])todo.push(child);}
  units.push({path,files:found});
 };
 const sourceFiles=files.filter(f=>SOURCE_TYPES.test(f.path)||/\.(?:ixx|cppm)$/i.test(f.path));sourceFiles.forEach(f=>add(f.path));
 // Validate standalone headers after real translation units; those already included need not compile alone.
 const remaining=files.filter(f=>!used.has(f.path));const referenced=new Set(remaining.flatMap(f=>[...deps.get(f.path)??[]]));
 for(const f of [...remaining.filter(f=>!referenced.has(f.path)),...remaining])if(!used.has(f.path))add(f.path);
 return {units,includeDirs:[...includeDirs]};
}
