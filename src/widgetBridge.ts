import {Capacitor,registerPlugin} from '@capacitor/core';
import {lessons} from './content';
import {localDay,type State} from './storage';
const plugin=registerPlugin<{updateWidgets(data:Record<string,number|string>):Promise<void>}>('WidgetBridge');
let cached='';
export function widgetData(d:State,now=new Date()){
 const today=localDay(now),date=Number(today.replaceAll('-',''));
 return {tip:lessons[date%lessons.length].points[0],percent:Math.round(100*lessons.filter(l=>d.done.includes(l.id)).length/lessons.length),runs:d.stats.programRuns};
}
export async function updateWidgets(d:State){
 if(Capacitor.getPlatform()!=='android'||!d.setup)return;
 const info=widgetData(d);
 const key=JSON.stringify(info);if(key===cached)return;await plugin.updateWidgets(info);cached=key;
}
