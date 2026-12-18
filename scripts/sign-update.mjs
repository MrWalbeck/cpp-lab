import {createHash,createPrivateKey,createPublicKey,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
const {values:v}=parseArgs({options:{key:{type:'string'},repo:{type:'string'},tag:{type:'string'},version:{type:'string'},'min-app':{type:'string'},apk:{type:'string'},windows:{type:'string'},content:{type:'string'},output:{type:'string',default:'cpp-lab-manifest.json'}}});
const repo=/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/,tag=/^v(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/,version=/^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
if(!v.key||!repo.test(v.repo??'')||!tag.test(v.tag??'')||!version.test(v.version??'')||!version.test(v['min-app']??'')||v.tag!==`v${v.version}`||(!v.apk&&!v.windows&&!v.content))throw Error('Supply key, repo, tag, version and min-app, plus at least one APK, Windows Setup, or content file.');
const key=createPrivateKey(readFileSync(v.key));if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Use an ECDSA P-256 private key.');
const m={schema:1,repo:v.repo,tag:v.tag,appVersion:v.version,minAppVersion:v['min-app']};
function asset(file,max){const data=readFileSync(file);if(data.length<1||data.length>max)throw Error('An asset is out of size bounds.');return {data,meta:{bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}};}
if(v.apk)m.android=asset(v.apk,120_000_000).meta;
if(v.windows)m.windows=asset(v.windows,600_000_000).meta;
if(v.content){const {data,meta}=asset(v.content,700_000);const bundle=JSON.parse(data);if(bundle.schema!==1||!Number.isInteger(bundle.version)||bundle.version<1||bundle.version>1_000_000)throw Error('Invalid content version or schema.');m.content={...meta,version:bundle.version};}
const payload=Buffer.from(JSON.stringify(m));const signature=sign('sha256',payload,{key,dsaEncoding:'ieee-p1363'});writeFileSync(v.output,JSON.stringify({payload:payload.toString('base64url'),signature:signature.toString('base64url')},null,2)+'\n',{flag:'wx'});
console.log('Manifest written. Build public key:',createPublicKey(key).export({type:'spki',format:'der'}).toString('base64'));
