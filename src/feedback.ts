import type {State} from './storage';
let context:AudioContext|undefined;
export function answerFeedback(prefs:Pick<State,'haptics'|'sound'>,correct:boolean){
 if(prefs.haptics&&typeof navigator.vibrate==='function'){try{navigator.vibrate(correct?22:[16,45,22]);}catch{ /* Some devices do not support haptics. */ }}
 if(!prefs.sound)return;
 try{
  if(typeof AudioContext!=='function')return;
  const audio=context??=new AudioContext();
  const play=()=>{const time=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=correct?620:290;osc.frequency.linearRampToValueAtTime(correct?790:240,time+.1);
   gain.gain.setValueAtTime(.001,time);gain.gain.exponentialRampToValueAtTime(.045,time+.028);gain.gain.exponentialRampToValueAtTime(.001,time+.17);osc.connect(gain);gain.connect(audio.destination);osc.start(time);osc.stop(time+.18);osc.onended=()=>{osc.disconnect();gain.disconnect();};};
  if(audio.state==='suspended')void audio.resume().then(play,()=>{});else play();
 }catch{ /* Feedback is optional and never blocks an answer. */ }
}
