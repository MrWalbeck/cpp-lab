import {analyzeDiagram,type DiagramStandard} from './diagramParser';
self.onmessage=async({data}:MessageEvent<{source:string;toolchain:string;standard:DiagramStandard}>)=>{
 const {source,toolchain,standard}=data;
 try{const result=await analyzeDiagram(source,standard,()=>import(/* @vite-ignore */ toolchain),progress=>self.postMessage({progress}));self.postMessage(result);}
 catch(error){self.postMessage({error:error instanceof Error?error.message:'Could not read types with the local Clang tool.'});}
};
