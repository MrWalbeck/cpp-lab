export const EDITOR_BASE_SIZE=13;
export const EDITOR_SIZES=[11,12,13,14,16,18,20,22,24,26,28] as const;
export const editorZoomLabel=(size:number)=>`${Math.round(100*size/EDITOR_BASE_SIZE)}%`;
export function stepEditorZoom(size:number,direction:number){
 const index=EDITOR_SIZES.indexOf(size as (typeof EDITOR_SIZES)[number]);
 return EDITOR_SIZES[Math.min(EDITOR_SIZES.length-1,Math.max(0,(index<0?EDITOR_SIZES.indexOf(EDITOR_BASE_SIZE):index)+Math.sign(direction)))];
}
export function scaledEditorZoom(size:number,ratio:number){
 const wanted=size*ratio;
 return EDITOR_SIZES.reduce((best,current)=>Math.abs(current-wanted)<Math.abs(best-wanted)?current:best,EDITOR_SIZES[0]);
}
