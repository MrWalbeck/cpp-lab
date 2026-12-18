import {test} from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const js=(await build({entryPoints:['src/whatsNew.ts'],bundle:true,write:false,format:'esm'})).outputFiles[0].text;const {releaseNoteBlocks}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
test('plain release notes become an open list while markup remains literal text',()=>{
 assert.deepEqual(releaseNoteBlocks(undefined),[]);
 assert.deepEqual(releaseNoteBlocks("## What's new\r\n### Editor\r\n- Run with F11\r\n- Format code\n\n<img src=example onerror=alert(1)>\n1. Second group"),[{kind:'heading',text:'Editor'},{kind:'list',items:['Run with F11','Format code']},{kind:'paragraph',text:'<img src=example onerror=alert(1)>'},{kind:'list',items:['Second group']}]);
});
