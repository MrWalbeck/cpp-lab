export type ReleaseNoteBlock={kind:'heading'|'paragraph';text:string}|{kind:'list';items:string[]};
export function releaseNoteBlocks(notes:string|undefined):ReleaseNoteBlock[]{
 const blocks:ReleaseNoteBlock[]=[];
 for(const line of (notes??'').slice(0,6000).split(/\r?\n/)){
  const text=line.trim();if(!text)continue;
  const bullet=/^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(text);
  const heading=/^#{1,6}\s+(.+)$/.exec(text);
  if(bullet){const last=blocks.at(-1);if(last?.kind==='list')last.items.push(bullet[1]);else blocks.push({kind:'list',items:[bullet[1]]});}
  else if(heading){if(!/^what.s new\b/i.test(heading[1]))blocks.push({kind:'heading',text:heading[1]});}
  else blocks.push({kind:'paragraph',text});
 }
 return blocks;
}
