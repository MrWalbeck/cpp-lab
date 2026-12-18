import {insertCompletionText,snippet,type Completion,type CompletionContext,type CompletionResult} from '@codemirror/autocomplete';
import {syntaxTree} from '@codemirror/language';
import type {Standard} from './protocol';

const headers17='algorithm any array atomic bitset cassert cctype cerrno cfloat charconv chrono cinttypes climits clocale cmath codecvt complex condition_variable csetjmp csignal cstdarg cstddef cstdint cstdio cstdlib cstring ctime cwchar cwctype deque exception filesystem forward_list fstream functional future initializer_list iomanip ios iosfwd iostream istream iterator limits list locale map memory mutex new numeric optional ostream queue random ratio regex scoped_allocator set shared_mutex sstream stack stdexcept streambuf string string_view system_error thread tuple type_traits typeindex typeinfo unordered_map unordered_set utility valarray variant vector'.split(' ');
const headers20='barrier bit compare concepts coroutine latch numbers ranges semaphore source_location span stop_token syncstream version'.split(' ');
const headers23='expected flat_map flat_set mdspan print'.split(' ');
const headerRank=new Map(['iostream','string','sstream','string_view','vector','array','algorithm','iomanip','map','set','stack','queue','cmath','fstream','limits'].map((name,i)=>[name,40-i]));
const reserved='alignas alignof asm auto bool break case catch char class const constexpr const_cast continue decltype default delete do double dynamic_cast else enum explicit extern false float friend goto inline int long mutable namespace new noexcept nullptr operator override private protected public register reinterpret_cast return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typename union unsigned using virtual void volatile wchar_t'.split(' ');
const recent20='char8_t concept consteval constinit co_await co_return co_yield requires'.split(' ');
const library17='accumulate array begin cerr cin clog cout deque endl end exception fill find fixed getline greater hash iota istringstream less list lower_bound make_pair make_shared make_tuple make_unique map max min move nullopt nth_element numeric_limits optional ostream ostringstream pair priority_queue queue reverse set setprecision setfill setw shared_ptr sort stable_sort stack string string_view swap tie to_string tuple unique unique_ptr unordered_map unordered_set upper_bound variant vector'.split(' ');
const library20='bit_cast erase erase_if jthread numbers ranges source_location span ssize'.split(' ');
const library23='expected flat_map flat_set mdspan print println unexpected'.split(' ');
const bySince=(standard:Standard,first:string[],next:string[],last:string[]=[])=>standard==='c++17'?first:standard==='c++20'?[...first,...next]:[...first,...next,...last];
const commonMembers:Record<string,string[]>={
 vector:'assign at back begin capacity cbegin cend clear data emplace emplace_back empty end erase front insert max_size pop_back push_back rbegin rend reserve resize shrink_to_fit size swap'.split(' '),
 string:'append assign at back begin c_str capacity clear compare data empty end erase find find_first_not_of find_first_of find_last_not_of find_last_of front insert length pop_back push_back replace reserve resize rfind size substr swap'.split(' '),
 string_view:'at back begin compare data empty end find front length remove_prefix remove_suffix rfind size substr swap'.split(' '),
 array:'at back begin data empty end fill front size swap'.split(' '),
 map:'at begin clear contains count emplace empty end erase find insert lower_bound merge size swap try_emplace upper_bound'.split(' '),
 unordered_map:'at begin clear contains count emplace empty end erase find insert reserve size swap try_emplace'.split(' '),
 set:'begin clear contains count emplace empty end erase find insert lower_bound merge size swap upper_bound'.split(' '),
 deque:'at back begin clear emplace_back emplace_front empty end erase front insert pop_back pop_front push_back push_front resize size swap'.split(' '),
 list:'back begin clear emplace_back empty end erase front insert merge pop_back pop_front push_back push_front remove reverse size sort splice swap unique'.split(' '),
 queue:'back emplace empty front pop push size swap'.split(' '),stack:'emplace empty pop push size swap top'.split(' '),priority_queue:'emplace empty pop push size swap top'.split(' '),
 optional:'emplace has_value reset swap value value_or'.split(' '),
};
export const snippets={
 for:'for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}',
 while:'while (${condition}) {\n\t${}\n}',
 if:'if (${condition}) {\n\t${}\n}',
 class:'class ${ClassName} {\npublic:\n\t${}\n};',
 main:'int main() {\n\t${}\n\treturn 0;\n}',
};
function inlineHeader(ctx:CompletionContext,standard:Standard,line:string):CompletionResult|null{
 const include=/^\s*#\s*include\s*<([A-Za-z0-9_./-]*)$/.exec(line);
 if(!include)return null;
 const from=ctx.pos-include[1].length;
 return {from,options:bySince(standard,headers17,headers20,headers23).map(label=>({label,detail:'header',type:'namespace',boost:headerRank.get(label)??0,apply(view,completion,from,to){
  const existing=view.state.sliceDoc(to,to+1)==='>';
  const change=insertCompletionText(view.state,label+(existing?'':'>'),from,to);
  view.dispatch({...change,selection:{anchor:from+label.length+1}});
 }})),validFor:/^[A-Za-z0-9_./-]*$/};
}
function prohibited(ctx:CompletionContext,strings:boolean){
 for(let node=syntaxTree(ctx.state).resolveInner(ctx.pos,-1);node;){
  if(/Comment/i.test(node.name)||(strings&&/(String|CharLiteral)/i.test(node.name)))return true;
  if(!node.parent)break;node=node.parent;
 }
 return false;
}
const types=Object.keys(commonMembers).join('|');
function receiverType(doc:string,receiver:string){
 const escaped=receiver.replace(/[^\w]/g,'');
 if(escaped!==receiver)return;
 const declared=new RegExp('(?:^|[^\\w:])(?:std::)?('+types+')\\b(?:\\s*<[^;{}]*(?:>)\\s*)?\\s+[*&\\s]*'+escaped+'\\b','g');
 let match:RegExpExecArray|null,last:string|undefined;
 while((match=declared.exec(doc)))last=match[1];return last;
}
export function quickCompletion(ctx:CompletionContext,standard:Standard):CompletionResult|null{
 const row=ctx.state.doc.lineAt(ctx.pos),typed=ctx.state.sliceDoc(row.from,ctx.pos);
 if(!prohibited(ctx,false)){
  const header=inlineHeader(ctx,standard,typed);
  if(header)return header;
 }
 if(prohibited(ctx,true))return null;
 const token=ctx.matchBefore(/[a-zA-Z_][\w]*$/),from=token?.from??ctx.pos,prefix=token?.text??'';
 const before=ctx.state.sliceDoc(row.from,from),std=/\bstd\s*::\s*$/.test(before);
 if(std)return {from,options:bySince(standard,library17,library20,library23).map(label=>({label,detail:'std',type:'variable'})),validFor:/^\w*$/};
 const member=/\b([a-zA-Z_]\w*)\s*(?:\.|->)\s*$/.exec(before);
 if(member){const type=receiverType(ctx.state.sliceDoc(Math.max(0,row.from-32_000),from),member[1]);if(!type)return null;
  return {from,options:commonMembers[type].filter(label=>standard!=='c++17'||label!=='contains').map(label=>({label,detail:type+' member',type:'method'})),validFor:/^\w*$/};
 }
 if(!ctx.explicit&&prefix.length<2)return null;
 const options:Completion[]=[];
 const used=new Set<string>();
 const add=(item:Completion)=>{if(used.has(item.label))return;used.add(item.label);options.push(item);};
 for(const [label,body] of Object.entries(snippets)){
  if(label==='main'&&!/^\s*(?:int\s+)?$/.test(before))continue;
  add({label,detail:'snippet',type:'keyword',boost:30,apply:snippet(label==='main'&&/\bint\s+$/.test(before)?body.slice(4):body)});
 }
 for(const label of [...reserved,...(standard==='c++17'?[]:recent20)])add({label,detail:'C++',type:'keyword'});
 const context=ctx.state.sliceDoc(Math.max(0,ctx.pos-30_000),Math.min(ctx.state.doc.length,ctx.pos+16_000));
 if(/\busing\s+namespace\s+std\s*;/.test(ctx.state.sliceDoc(0,Math.min(ctx.state.doc.length,24_000))))for(const label of bySince(standard,library17,library20,library23))add({label,detail:'std',type:'variable'});
 if(prefix){let extra=0;for(const match of context.matchAll(/[a-zA-Z_]\w*/g)){const word=match[0];if(!word.startsWith(prefix)||word===prefix||word.length>80||used.has(word))continue;add({label:word,detail:'in this file',type:'variable'});if(++extra>=24)break;}}
 return {from,options,validFor:/^\w*$/};
}
