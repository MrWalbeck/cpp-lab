/** Preserve significant spacing, such as a diamond's indentation. */
export const normalizeLabOutput=(value:string)=>value.replace(/\r\n/g,'\n').replace(/\n+$/,'');
