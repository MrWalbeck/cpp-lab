import {cppLanguage} from '@codemirror/lang-cpp';
import type {DiagramClass,DiagramMember,Access} from '../diagramModel';
interface Node {name?:string;kind:string;loc?:{file?:string;offset?:number};tagUsed?:string;completeDefinition?:boolean;isImplicit?:boolean;access?:Access;storageClass?:string;type?:{qualType:string};bases?:{type:{qualType:string};access:Access}[];inner?:Node[]}
self.onmessage=async(e:MessageEvent<{source:string;toolchain:string}>)=>{
  const {source,toolchain}=e.data;const names=new Set<string>();
  cppLanguage.parser.parse(source).iterate({enter(node){if(node.name==='ClassSpecifier'||node.name==='StructSpecifier'){const name=node.node.getChild('TypeIdentifier');if(name)names.add(source.slice(name.from,name.to));}}});
  if(!names.size){self.postMessage({error:'No named class or struct was found in this draft.'});return;}
  if(names.size>8){self.postMessage({error:'Select up to eight named classes in a smaller draft and try again.'});return;}
  try{
    const clang:typeof import('@yowasp/clang')=await import(/* @vite-ignore */ toolchain);const classes:DiagramClass[]=[];
    for(const name of names){
      let raw='',errors='';const dec=new TextDecoder();const decode=(data:Uint8Array|null)=>data?dec.decode(data,{stream:true}):'';
      try{await clang.commands['clang++'](['-std=c++17','-fsyntax-only','-fno-color-diagnostics','-ferror-limit=2','-Xclang','-ast-dump=json','-Xclang',`-ast-dump-filter=${name}`,'main.cpp'],{'main.cpp':source},{stdout:b=>{if(raw.length<1_000_000)raw+=decode(b);},stderr:b=>{if(errors.length<6000&&b)errors+=new TextDecoder().decode(b);}});}
      catch{if(errors.trim()){self.postMessage({error:errors.split('\n').find(l=>l.startsWith('main.cpp:')&&l.includes('error:'))??'Clang could not parse this draft. Fix the errors in the editor first.'});return;}}
      let parsed:Node[]=[];try{parsed=raw.trim().split(/(?<=\n\})\s*\n(?=\{)/).map(x=>JSON.parse(x) as Node);}catch{ /* incomplete or large dump */ }
      const declarations=parsed.filter(n=>n.kind==='CXXRecordDecl'&&n.loc?.file==='main.cpp'&&n.name===name&&n.completeDefinition);
      if(declarations.length>1){self.postMessage({error:`More than one local class is named ${name}. Use unique class names for this diagram.`});return;}
      for(const n of declarations){
        let access:Access=n.tagUsed==='struct'?'public':'private';const members:DiagramMember[]=[];
        for(const m of n.inner??[]){if(m.isImplicit)continue;if(m.kind==='AccessSpecDecl'){access=m.access??access;continue;}
          const type=m.type?.qualType??'';if(!m.name)continue;
          if(m.kind==='FieldDecl'||(m.kind==='VarDecl'&&m.storageClass==='static'))members.push({access,kind:'field',name:m.name,type,static:m.storageClass==='static',params:[]});
          else if(['CXXMethodDecl','CXXConstructorDecl','CXXDestructorDecl'].includes(m.kind)){members.push({access,kind:'method',name:m.name,type:m.kind==='CXXMethodDecl'?type.split(' (')[0]:'',static:m.storageClass==='static',constant:/\) const\b/.test(type),params:(m.inner??[]).filter(x=>x.kind==='ParmVarDecl').map((x,i)=>({name:x.name??`arg${i+1}`,type:x.type?.qualType??''}))});}
        }
        classes.push({name,kind:n.tagUsed==='struct'?'struct':'class',bases:(n.bases??[]).map(b=>({name:b.type.qualType,access:b.access})),members});
      }
    }
    self.postMessage(classes.length?{classes}:{error:'Clang did not find a supported class definition in this draft.'});
  }catch{self.postMessage({error:'Could not read classes with the local Clang tool.'});}
};
