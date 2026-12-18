import {analyzeDiagram,type DiagramStandard} from './diagramParser';
import type {DiagramFile} from './diagramProject';
self.onmessage=async({data}:MessageEvent<{files:DiagramFile[];toolchain:string;standard:DiagramStandard}>)=>{
 try{const result=await analyzeDiagram(data.files,data.standard,()=>import(/* @vite-ignore */ data.toolchain),progress=>self.postMessage({progress}));self.postMessage(result);}
 catch(error){self.postMessage({error:error instanceof Error?error.message:'Could not read types with the local Clang tool.'});}
};
