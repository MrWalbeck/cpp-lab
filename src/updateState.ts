import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {configured,installedVersion,isNewer,localContent,checkForUpdate,applyContent,installAndroid,isWindowsUpdater,downloadWindows,openWindows,type UpdateCandidate} from './updates';
const AUTO_MS=12*60*60*1000,checkKey='cpp-lab:update-last-check',autoKey='cpp-lab:update-automatic';
const getAuto=()=>{try{return localStorage.getItem(autoKey)!=='off';}catch{return true;}};
export function useUpdates(active:boolean){
 const windows=isWindowsUpdater(),android=Capacitor.getPlatform()==='android';
 const [automatic,setAuto]=useState(getAuto),[pack,setPack]=useState(localContent),[candidate,setCandidate]=useState<UpdateCandidate>(),[status,setStatus]=useState(''),[working,setWorking]=useState(false),[ready,setReady]=useState(false);
 const inFlight=useRef(false);
 const setAutomatic=(value:boolean)=>{setAuto(value);try{localStorage.setItem(autoKey,value?'on':'off');}catch{ /* current session still applies */ }};
 const hasApp=(c?:UpdateCandidate)=>!!c&&(windows?!!c.windowsUrl:android&&!!c.androidUrl)&&isNewer(c.manifest.appVersion,installedVersion);
 const hasContent=(c?:UpdateCandidate)=>!!c?.contentUrl&&!!c.manifest.content&&(localContent()?.version??0)<c.manifest.content.version;
 const check=async(auto=false)=>{if(!configured||inFlight.current)return;inFlight.current=true;setWorking(true);setReady(false);if(!auto)setStatus('Checking GitHub…');try{
   const previous=await checkForUpdate();setCandidate(previous??undefined);
   setStatus(hasApp(previous??undefined)?'A new version is available.':hasContent(previous??undefined)?'A course update is available.':'Cpp Lab is up to date.');
  }catch{setCandidate(undefined);setStatus(auto?'':'Could not check for updates. Check your connection or try again later. Your lab still works offline.');}finally{try{localStorage.setItem(checkKey,String(Date.now()));}catch{/* current session still works */}inFlight.current=false;setWorking(false);}};
 const downloadCourse=async()=>{if(!candidate||inFlight.current)return;inFlight.current=true;setWorking(true);setStatus('Checking and downloading course content…');try{const done=await applyContent(candidate);setPack(done);setStatus(`Course content v${done.version} is ready offline.`);}catch{setStatus('Could not verify or save the course update. Your existing content is unchanged.');}finally{inFlight.current=false;setWorking(false);}};
 const downloadApp=async()=>{if(!candidate||!hasApp(candidate)||inFlight.current)return;inFlight.current=true;setWorking(true);setReady(false);setStatus('Downloading and verifying the app update…');try{
  if(windows){await downloadWindows();setReady(true);setStatus('Setup downloaded and verified. Open it when you are ready.');}
  else {const result=await installAndroid(candidate);setStatus(result.permission?'Review the update in Android’s installer.':'If you allowed installs from Cpp Lab, return here and tap Download app update again.');}
 }catch{setStatus('The update could not be verified or opened. Nothing was installed.');}finally{inFlight.current=false;setWorking(false);}};
 const openSetup=async()=>{if(!ready||!windows||inFlight.current)return;inFlight.current=true;setWorking(true);try{
  const result=await openWindows();if(result==='opened'){setReady(false);setStatus('Windows Setup opened.');}else if(result==='missing'){setReady(false);setStatus('Download the verified Setup again.');}else setStatus('Setup is still ready if you want to open it later.');
 }catch{setReady(false);setStatus('Could not open the verified Setup. Download it again and retry.');}finally{inFlight.current=false;setWorking(false);}};
 useEffect(()=>{if(!active||!configured||!automatic)return;let last=0;try{last=Number(localStorage.getItem(checkKey)||0);}catch{}const elapsed=Date.now()-last;if(elapsed>=0&&elapsed<AUTO_MS)return;const timer=window.setTimeout(()=>void check(true),3500);return()=>window.clearTimeout(timer);},[active,automatic]);
 return {automatic,setAutomatic,pack,candidate,status,working,check,downloadCourse,downloadApp,appAvailable:hasApp(candidate),courseAvailable:hasContent(candidate),windows,ready,openSetup};
}
