import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {ChevronLeft,ChevronRight,Download,Image as ImageIcon,X} from 'lucide-react';
import {prepareArtwork,type ArtworkSpec} from './shareArtwork';
import {exportImage} from './exportFile';
export default function ImageShare({spec,close}:{spec:ArtworkSpec;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[page,setPage]=useState(0),[art,setArt]=useState<Awaited<ReturnType<typeof prepareArtwork>>>(),[preview,setPreview]=useState<{page:number;blob:Blob;url:string}>(),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close();},[]);
 useEffect(()=>{const stop=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation();close();};window.addEventListener('cpplab:native-back',stop,true);return()=>window.removeEventListener('cpplab:native-back',stop,true);},[close]);
 useEffect(()=>{let active=true;void prepareArtwork(spec).then(x=>{if(active)setArt(x);},()=>{if(active)setStatus('Could not prepare this image.');});return()=>{active=false;};},[spec]);
 useEffect(()=>{if(!art)return;let active=true,url='';void art.render(page).then(blob=>{if(active){url=URL.createObjectURL(blob);setPreview({page,blob,url});}},()=>{if(active)setStatus('Could not create this image.');});return()=>{active=false;if(url)URL.revokeObjectURL(url);};},[art,page]);
 const current=preview?.page===page?preview:undefined,native=Capacitor.isNativePlatform();
 const save=async()=>{if(!current||!art)return;setBusy(true);setStatus('');const stem=spec.kind==='reference'?'cpp-lab-cheat-sheet':spec.filename.replace(/\.cpp$/i,'').replace(/[^a-z0-9_-]+/gi,'-').slice(0,45)||'cpp-lab-code';try{await exportImage(stem+(art.pages>1?`-${page+1}`:'')+'.png',current.blob);if(!native)setStatus('PNG download started.');}catch{setStatus('Could not save this image.');}finally{setBusy(false);}};
 const title=spec.kind==='reference'?'Cheat sheet image':'Code image';
 return <dialog ref={ref} className="image-share" aria-labelledby="artwork-title" onCancel={e=>{e.preventDefault();close();}}>
  <header><div><div className="eyebrow"><ImageIcon size={13}/> Image export</div><h2 id="artwork-title">{title}</h2></div><button className="icon-button" aria-label="Close image preview" onClick={close}><X size={20}/></button></header>
  <div className="image-share-stage">{current?<img alt={`${title} for ${spec.kind==='reference'?spec.topic:spec.filename}, page ${page+1} of ${art?.pages}`} src={current.url}/>:<p>{status||'Preparing preview…'}</p>}</div>
  <footer><div className="image-pagination" hidden={!art||art.pages<2}><button className="icon-button" aria-label="Previous image" disabled={page<1||busy} onClick={()=>{setStatus('');setPage(p=>p-1);}}><ChevronLeft size={17}/></button><span><b>{page+1}</b> / {art?.pages}</span><button className="icon-button" aria-label="Next image" disabled={!art||page+1>=art.pages||busy} onClick={()=>{setStatus('');setPage(p=>p+1);}}><ChevronRight size={17}/></button></div><button className="primary" disabled={!current||busy} onClick={()=>void save()}><Download size={17}/> {native?'Share PNG':'Download PNG'}</button></footer>
  <div role="status" className="image-share-status">{status}</div>
 </dialog>;
}
