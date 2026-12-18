import {ArrowLeft,BookOpen,ChartNoAxesColumn,Smartphone} from 'lucide-react';
import {Link} from 'react-router-dom';
import type {State} from './storage';
import {widgetData} from './widgetBridge';
export default function WidgetsPage({data}:{data:State}){
 const info=widgetData(data);
 return <><div className="page-heading"><div><h1>Home widgets</h1><p>See your progress or start practice from your Android home screen.</p></div></div><Link className="backlink" to="/profile"><ArrowLeft size={16}/> Back to profile</Link>
 <div className="widget-gallery" role="region" aria-label="Widget previews">
  <section className="widget-demo widget-tip"><div className="eyebrow"><BookOpen size={15}/> Cpp Lab · Daily tip <span>4 × 2</span></div><h2>Daily tip</h2><p>{info.tip}</p><Link className="secondary" to="/practice">Practice now</Link></section>
  <section className="widget-demo widget-progress"><div className="eyebrow"><ChartNoAxesColumn size={15}/> Cpp Lab · Progress <span>4 × 2</span></div><h2>{info.percent}% complete</h2><p>{info.runs} programs run</p><progress max={100} value={info.percent} aria-label="Course progress"/></section>
 </div><section className="panel widget-steps"><h2><Smartphone size={21}/> Add a widget</h2><ol><li>Touch and hold an empty space on your Android home screen.</li><li>Open Widgets and find Cpp Lab.</li><li>Choose a widget, then drag it to your home screen or tap Add.</li></ol><p>The launcher controls sizing and appearance, so the home screen can look a little different from these previews.</p></section></>;
}
