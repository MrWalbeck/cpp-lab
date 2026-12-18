import type {ReferenceEntry} from './referenceBank';
export type ArtworkSpec={kind:'reference';topic:string;entries:readonly ReferenceEntry[]}|{kind:'code';filename:string;source:string};
type Row={text:string;number?:number};
type Artwork={pages:number;render:(page:number)=>Promise<Blob>};
const C={bg:'#1f1d1a',surface:'#292520',rail:'#4b4036',warm:'#fea173',text:'#f6eee4',muted:'#d0c4b6',code:'#f0d4bb',gutter:'#b7a99b'};
const ui='Inter Variable, system-ui, sans-serif',mono='JetBrains Mono Variable, monospace',serif='Newsreader Variable, Georgia, serif';
const W=960, PAD=52, BODY=W-PAD*2, HEADER=183, FOOTER=71;
const font=(size:number,f=ui,weight=400)=>`${weight} ${size}px ${f}`;
function lines(ctx:CanvasRenderingContext2D,text:string,max:number,word=false){
 const rows:string[]=[];
 for(const source of text.split('\n')){let line='';for(const part of word?source.match(/\S+\s*|\s+/gu)??[]:Array.from(source)){if(line&&ctx.measureText(line+part).width>max){rows.push(word?line.trimEnd():line);line='';}
   if(word&&ctx.measureText(part).width>max){for(const piece of Array.from(part)){if(line&&ctx.measureText(line+piece).width>max){rows.push(line);line='';}line+=piece;}}else line+=part;
 }rows.push(word?line.trimEnd():line);}
 return rows;
}
function label(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,style:string,color=C.text){ctx.font=style;ctx.fillStyle=color;ctx.fillText(text,x,y);}
function rule(ctx:CanvasRenderingContext2D,y:number){ctx.fillStyle=C.rail;ctx.fillRect(PAD,y,BODY,2);}
function base(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,height:number,section:string,title:string,page:number,pages:number){
 canvas.width=W;canvas.height=height;ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,height);
 ctx.fillStyle=C.warm;ctx.fillRect(PAD,51,31,3);label(ctx,'CPP LAB  /  '+section,PAD+44,59,font(19,mono,650),C.warm);
 ctx.font=font(51,serif,550);const titleLine=lines(ctx,title,BODY,true)[0];label(ctx,titleLine===title?title:titleLine+'…',PAD,129,font(51,serif,550));rule(ctx,151);
 rule(ctx,height-FOOTER);label(ctx,'Cpp Lab  •  Offline C++',PAD,height-30,font(19,mono),C.muted);ctx.textAlign='right';label(ctx,`${page+1} / ${pages}`,W-PAD,height-30,font(19,mono),C.muted);ctx.textAlign='left';
}
const encoded=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not create a PNG image.')),'image/png'));
export async function prepareArtwork(spec:ArtworkSpec):Promise<Artwork>{
 if(document.fonts)await Promise.allSettled([document.fonts.load('400 28px "Inter Variable"'),document.fonts.load('400 27px "JetBrains Mono Variable"'),document.fonts.load('550 51px "Newsreader Variable"')]);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw new Error('Images are not available in this browser.');
 if(spec.kind==='reference'){
  const perPage=5,pages=Math.max(1,Math.ceil(spec.entries.length/perPage));
  return {pages,async render(page){
   const rows=spec.entries.slice(page*perPage,(page+1)*perPage).map(entry=>{ctx.font=font(23,mono);const signature=lines(ctx,entry.signature,BODY-40);ctx.font=font(27);const description=lines(ctx,entry.description,BODY-40,true);return {entry,signature,description,height:90+signature.length*31+description.length*35};});
   const height=HEADER+rows.reduce((sum,x)=>sum+x.height+14,0)+FOOTER+13;base(canvas,ctx,height,'CHEAT SHEET',spec.topic,page,pages);
   let y=HEADER;for(const {entry,signature,description,height:rowHeight} of rows){ctx.fillStyle=C.surface;ctx.fillRect(PAD,y,BODY,rowHeight);ctx.fillStyle=C.warm;ctx.fillRect(PAD,y,3,rowHeight);label(ctx,entry.category.toUpperCase(),PAD+20,y+30,font(16,mono,600),C.muted);label(ctx,entry.title,PAD+20,y+65,font(31,serif,560));let yy=y+101;for(const s of signature){label(ctx,s,PAD+20,yy,font(23,mono),C.warm);yy+=31;}for(const s of description){label(ctx,s,PAD+20,yy,font(27),C.text);yy+=35;}y+=rowHeight+14;}
   return encoded(canvas);
  }};
 }
 ctx.font=font(25,mono);const rows:Row[]=spec.source.split('\n').flatMap((s,i)=>lines(ctx,s.replace(/\t/g,'    '),BODY-124).map((text,j)=>({text,number:j===0?i+1:undefined})));
 const perPage=28,pages=Math.max(1,Math.ceil(rows.length/perPage));
 return {pages,async render(page){const visible=rows.slice(page*perPage,(page+1)*perPage),body=visible.length*35+37,height=HEADER+body+FOOTER+17;base(canvas,ctx,height,'SOURCE CODE',spec.filename,page,pages);ctx.fillStyle=C.surface;ctx.fillRect(PAD,HEADER,BODY,body);ctx.fillStyle=C.rail;ctx.fillRect(PAD+85,HEADER,1,body);
  visible.forEach((row,i)=>{const y=HEADER+39+i*35;if(row.number!==undefined){ctx.textAlign='right';label(ctx,String(row.number),PAD+69,y,font(20,mono),C.gutter);ctx.textAlign='left';}else label(ctx,'·',PAD+58,y,font(20,mono),C.gutter);label(ctx,row.text,PAD+105,y,font(25,mono),C.code);});return encoded(canvas);
 }};
}
