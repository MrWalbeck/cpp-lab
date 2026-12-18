import type {Lab,LabTopic} from '../courseTypes';
import {cases} from './buildLab';
type ChallengeRow={id:string;title:string;topic:LabTopic;level:Lab['level'];statement:string;inputFormat:string;outputFormat:string;constraints:string[];hint:[string,string];tests:string[];body:string;headers?:string[];definitions?:string};
const rows:ChallengeRow[]=[
 {
  id:'greenhouse-recovery',title:'Greenhouse recovery',topic:'Loops and number patterns',level:'Easy',
  statement:'A greenhouse logger samples one temperature per minute. A recovery period is a consecutive stretch of samples at or below the target. Find the longest recovery period and when it starts; if two are equally long, use the earlier one.',
  inputFormat:'First line: n and target t. Second line: n integer temperatures in time order.',outputFormat:'Print the length and 1-based starting minute. Print 0 0 if none qualifies.',
  constraints:['1 ≤ n ≤ 10000','All temperatures and t are between −1000 and 1000.'],
  hint:['Only consecutive values belong to the same period. A hot sample ends the current period.','Track its length and start as you scan; replace the best only when length increases.'],
  tests:['7 20\n21 20 19 22 18 17 20|3 5','5 0\n1 2 3 4 5|0 0','6 3\n1 1 4 2 3 4|2 1','1 -3\n-3|1 1','3 -1\n-2 -1 -5|3 1'],
  body:'int n,t;cin>>n>>t;int len=0,start=0,best=0,at=0;for(int i=1;i<=n;i++){int x;cin>>x;if(x>t){len=0;continue;}if(len==0)start=i;++len;if(len>best){best=len;at=start;}}cout<<best<<\' \'<<at;'
 },{
  id:'locker-two-scans',title:'Lockers scanned exactly twice',topic:'Strings and hashing',level:'Easy',
  statement:'At closing time the desk has a log of locker scans. An inspection should be listed only if the same locker code appears exactly twice. Print the codes in the order of their first scan, not sorted by code.',
  inputFormat:'First line: n. Next n whitespace-separated tokens: the locker codes.',outputFormat:'Print qualifying codes separated by spaces. If there are none, print None.',
  constraints:['0 ≤ n ≤ 2000','Each code contains 1–16 uppercase English letters or digits.'],
  hint:['Count all mentions before deciding whether a code qualifies.','Alongside a frequency map, keep a vector of codes in the order they first appeared.'],
  tests:['7\nA5 K1 A5 R7 K1 R7 R7|A5 K1','3\nQ2 A2 K2|None','0|None','4\nT1 B7 B7 T1|T1 B7','5\nA A A A A|None'],
  headers:['unordered_map','vector','string'],body:'int n;cin>>n;unordered_map<string,int> freq;vector<string> order;for(int i=0;i<n;i++){string code;cin>>code;if(freq[code]++==0)order.push_back(code);}bool any=false;for(const auto& code:order)if(freq[code]==2){if(any)cout<<\' \';cout<<code;any=true;}if(!any)cout<<"None";'
 },{
  id:'poster-run-encoder',title:'Encode a roll of poster colors',topic:'Strings and hashing',level:'Easy',
  statement:'A print shop wants a short record of long runs of identical color letters on a poster roll. Encode every maximal run as its color letter followed by its length. Preserve the original run order.',
  inputFormat:'One nonempty string of uppercase English letters.',outputFormat:'Print one token per run, separated by one space. For example, three consecutive B letters form B3.',
  constraints:['1 ≤ string length ≤ 10000','A run may have a multi-digit length.'],
  hint:['Keep a run open while the next letter matches it.','At the end of the string you still have one last run to print.'],
  tests:['RRRRBBR|R4 B2 R1','XYZ|X1 Y1 Z1','A|A1','MMMMMMMMMMMMMZ|M13 Z1','AAAAABAAAAA|A5 B1 A5'],
  headers:['string'],body:'string s;cin>>s;for(size_t i=0;i<s.size();){size_t end=i+1;while(end<s.size()&&s[end]==s[i])end++;if(i)cout<<\' \';cout<<s[i]<<end-i;i=end;}'
 },{
  id:'split-the-supplies',title:'Split the supply crates',topic:'Arrays and matrices',level:'Easy',
  statement:'Crates are lined up in loading order. Choose one cut so that each of two trucks gets a nonempty consecutive block. Minimize the absolute difference between the total weights. If several cuts work equally well, load fewer crates on the first truck.',
  inputFormat:'First line: n. Second line: n positive integer weights.',outputFormat:'Print the smallest difference and the number of crates assigned to the first truck.',
  constraints:['2 ≤ n ≤ 10000','1 ≤ weight ≤ 1000000000; totals may exceed 32-bit integers.'],
  hint:['At each cut, the second truck gets total weight minus the first truck’s load.','Compute the total once. Add one crate to the left load as you sweep candidate cuts.'],
  tests:['5\n3 4 6 2 1|2 2','3\n1 1 1|1 1','2\n1000000000 1|999999999 1','4\n1 2 3 6|0 3','4\n1000000000 1000000000 1000000000 1000000000|0 2'],
  headers:['vector','cstdlib'],body:'int n;cin>>n;vector<long long>a(n);long long total=0;for(auto& x:a){cin>>x;total+=x;}long long left=0,best=total;int at=1;for(int i=0;i+1<n;i++){left+=a[i];long long d=llabs(2*left-total);if(d<best){best=d;at=i+1;}}cout<<best<<\' \'<<at;'
 },{
  id:'festival-power-window',title:'Shortest festival power window',topic:'Arrays and matrices',level:'Medium',
  statement:'An event needs at least a target amount of energy from consecutive minutes of generation. All readings are positive. Find the shortest block that meets the target. If several have the same length, report the earliest start.',
  inputFormat:'First line: n and energy target t. Second line: n positive energy readings.',outputFormat:'Print the length and 1-based start of the best block, or 0 0 if the target is unreachable.',
  constraints:['1 ≤ n ≤ 20000','1 ≤ each reading ≤ 1000000','1 ≤ target ≤ 100000000000'],
  hint:['Expanding a block cannot lower its energy. Removing its leftmost element cannot raise it.','Slide both endpoints forward. After each expansion, shrink from the left while the block still reaches the target.'],
  tests:['6 11\n2 1 7 4 3 6|2 3','3 20\n1 2 3|0 0','4 5\n5 5 5 5|1 1','4 6\n2 2 2 2|3 1','1 100000000000\n1000000|0 0'],
  headers:['vector'],body:'int n;long long t;cin>>n>>t;vector<long long>a(n);for(auto& x:a)cin>>x;int len=n+1,at=0,left=0;long long sum=0;for(int right=0;right<n;right++){sum+=a[right];while(sum>=t){if(right-left+1<len){len=right-left+1;at=left+1;}sum-=a[left++];}}if(at)cout<<len<<\' \'<<at;else cout<<"0 0";'
 },{
  id:'walkway-closed-stations',title:'Walkway with closed stations',topic:'Search and graph algorithms',level:'Medium',
  statement:'An event site has stations linked by two-way walkways. Some stations are closed, so a path cannot visit them. Find the minimum number of walkways required to reach the finish from the start.',
  inputFormat:'Read n m, then m pairs of station IDs. Read c followed by c distinct closed station IDs. Finally read start and finish.',outputFormat:'Print the minimum walkway count, or -1 if there is no usable path. A closed endpoint is unusable, including when both endpoints are the same.',
  constraints:['1 ≤ n ≤ 10000','0 ≤ m ≤ 10000; station IDs are in 1…n','0 ≤ c ≤ n; repeated walkways do not change the answer.'],
  hint:['Every walkway has the same cost. Explore all neighbors at the current distance before going farther.','Use BFS with a queue, an adjacency list, and a distance array. Skip closed and already visited stations.'],
  tests:['5 5\n1 2\n2 5\n1 3\n3 4\n4 5\n1 2\n1 5|3','3 1\n1 2\n0\n1 3|-1','2 1\n1 2\n1 1\n1 1|-1','1 0\n0\n1 1|0','5 4\n1 2\n1 2\n1 3\n3 4\n0\n2 4|3'],
  headers:['vector','queue'],body:'int n,m;cin>>n>>m;vector<vector<int>>adj(n+1);for(int i=0,a,b;i<m;i++){cin>>a>>b;adj[a].push_back(b);adj[b].push_back(a);}int c;cin>>c;vector<bool>closed(n+1);for(int i=0,x;i<c;i++){cin>>x;closed[x]=true;}int s,t;cin>>s>>t;if(closed[s]||closed[t]){cout<<-1;return 0;}vector<int>dist(n+1,-1);queue<int>q;dist[s]=0;q.push(s);while(!q.empty()){int u=q.front();q.pop();if(u==t)break;for(int v:adj[u])if(!closed[v]&&dist[v]<0){dist[v]=dist[u]+1;q.push(v);}}cout<<dist[t];'
 },{
  id:'ledger-exact-stretches',title:'Ledger stretches with an exact total',topic:'Strings and hashing',level:'Medium',
  statement:'A club tracks net changes to its supply balance. Some days add units; others remove them. Count the nonempty consecutive stretches whose net change is exactly the requested amount.',
  inputFormat:'First line: n and requested amount k. Second line: n signed daily changes.',outputFormat:'Print the number of qualifying stretches.',
  constraints:['1 ≤ n ≤ 20000','−1000000 ≤ daily change ≤ 1000000','−30000000000 ≤ k ≤ 30000000000. Use 64-bit arithmetic for totals.'],
  hint:['A stretch is the difference between two accumulated totals. Negative values mean the normal two-pointer window does not apply.','For each current prefix sum s, count prior prefixes equal to s-k. Count the empty prefix once at the beginning.'],
  tests:['5 3\n1 2 1 2 -2|4','4 0\n0 0 0 0|10','3 9\n1 -1 1|0','4 -2\n-1 1 -1 -1|2','1 0\n0|1'],
  headers:['unordered_map'],body:'int n;long long k;cin>>n>>k;long long prefix=0,out=0;unordered_map<long long,long long>seen;seen[0]=1;for(int i=0;i<n;i++){long long x;cin>>x;prefix+=x;auto it=seen.find(prefix-k);if(it!=seen.end())out+=it->second;seen[prefix]++;}cout<<out;'
 },{
  id:'tide-board-lookup',title:'Next safe tide on the noticeboard',topic:'Search and graph algorithms',level:'Medium',
  statement:'A noticeboard lists predicted water heights in time order. For each visitor query, find the first 1-based minute at or after their arrival whose height is at most their limit. The board is long, and scanning from scratch for every query is too slow.',
  inputFormat:'Read n q, then n water heights. Read q queries with arrival minute l and maximum acceptable height x.',outputFormat:'Print one minute per query, or -1 if none meets the limit.',
  constraints:['1 ≤ n ≤ 10000 and 1 ≤ q ≤ 5000','1 ≤ l ≤ n','Heights and limits are integers from 0 to 1000000.'],
  hint:['You only need the smallest height in a block to decide whether it could contain a match.','Use a segment tree of minima. Skip blocks before l or whose minimum exceeds x, and search left before right.'],
  tests:['6 4\n6 3 7 2 5 1\n1 4\n3 3\n5 0\n6 4|2\n4\n-1\n6','1 3\n10\n1 10\n1 9\n1 20|1\n-1\n1','5 2\n9 9 9 9 1\n1 8\n5 1|5\n5','4 2\n2 2 2 2\n3 2\n4 1|3\n-1','4 2\n1 3 6 9\n2 4\n4 9|2\n4'],
  headers:['vector','algorithm'],definitions:'int locate(const vector<int>& tree,int node,int left,int right,int arrive,int maxHeight){if(right<arrive||tree[node]>maxHeight)return -1;if(left==right)return left;int mid=(left+right)/2;int found=locate(tree,node*2,left,mid,arrive,maxHeight);return found<0?locate(tree,node*2+1,mid+1,right,arrive,maxHeight):found;}',
  body:'int n,q;cin>>n>>q;int size=1;while(size<n)size*=2;vector<int>tree(2*size,1000001);for(int i=0;i<n;i++)cin>>tree[size+i];for(int i=size-1;i>0;i--)tree[i]=min(tree[2*i],tree[2*i+1]);for(int i=0,l,x;i<q;i++){cin>>l>>x;if(i)cout<<\'\\n\';cout<<locate(tree,1,1,size,l,x);}'
 },{
  id:'stage-reset-schedule',title:'Stage schedule with reset gaps',topic:'Search and graph algorithms',level:'Hard',
  statement:'An event planner can accept shows with given starts, ends and rewards. A fixed reset gap must fit after each accepted show before the next starts. Maximize total reward. If reward ties, use the fewest shows. You may accept none.',
  inputFormat:'First line: n and reset g. Next n lines: start, end and reward for each show.',outputFormat:'Print maximum total reward followed by the minimum number of shows to get it.',
  constraints:['1 ≤ n ≤ 5000, 0 ≤ g ≤ 1000000000','0 ≤ start < end ≤ 1000000000','0 ≤ reward ≤ 1000000000; reward sum may exceed 32-bit integers.'],
  hint:['For each show, classify solutions into those that skip it and those that take it.','Sort by end. Binary-search for the last prefix that finishes at or before start minus reset gap. Compare the two DP options by reward, then count.'],
  tests:['4 1\n0 2 4\n3 4 3\n5 6 4\n0 6 10|11 3','3 0\n0 2 7\n2 3 3\n0 3 10|10 1','2 0\n0 1 0\n1 2 0|0 0','3 3\n0 1 5\n4 5 7\n1 4 9|12 2','2 0\n0 2 1000000000\n2 3 1000000000|2000000000 2'],
  headers:['vector','algorithm','utility'],definitions:'struct Show{long long start,end,reward;};',body:'int n;long long gap;cin>>n>>gap;vector<Show>a(n);for(auto& s:a)cin>>s.start>>s.end>>s.reward;sort(a.begin(),a.end(),[](auto a,auto b){return a.end<b.end;});vector<long long>ends(n);vector<pair<long long,int>>best(n+1);for(int i=0;i<n;i++){ends[i]=a[i].end;const auto p=upper_bound(ends.begin(),ends.begin()+i,a[i].start-gap)-ends.begin();auto take=best[p];take.first+=a[i].reward;take.second--;best[i+1]=max(best[i],take);}cout<<best[n].first<<\' \'<<-best[n].second;'
 },{
  id:'courier-penalized-turns',title:'Courier route with turn costs',topic:'Search and graph algorithms',level:'Hard',
  statement:'A courier starts at the top-left cell of a grid and must reach the bottom-right. At each step the courier moves one cell up, down, left or right. Pay the destination cell’s toll and a fixed extra fee whenever the direction changes from the previous step. The first move has no turn fee. A toll of -1 marks a blocked cell.',
  inputFormat:'Read rows r, columns c and turn fee f, then the r rows of cell tolls.',outputFormat:'Print the minimum cost or -1 if unreachable. Starting cell costs nothing and both endpoints are open. A 1×1 grid costs zero.',
  constraints:['1 ≤ r,c ≤ 70','0 ≤ f ≤ 1000000000','Open tolls are integers from 0 to 1000000000.'],
  hint:['Reaching the same cell from two directions can change the cost of the next step.','Use Dijkstra on states (row, col, direction). Seed the start with no previous direction, and take the lowest finish cost.'],
  tests:['2 3 5\n0 1 1\n1 -1 1|8','3 2 10\n0 0\n0 9\n1 0|11','2 2 0\n0 -1\n-1 1|-1','1 1 99\n1000|0','2 2 1000000000\n0 1000000000\n1000000000 1000000000|3000000000'],
  headers:['vector','queue','tuple','functional','array'],body:'int r,c;long long fee;cin>>r>>c>>fee;vector<vector<long long>>a(r,vector<long long>(c));for(auto& row:a)for(auto& value:row)cin>>value;constexpr long long inf=4000000000000000000LL;vector<array<long long,5>>dist(r*c);for(auto& row:dist)row.fill(inf);using State=tuple<long long,int,int>;priority_queue<State,vector<State>,greater<State>>q;dist[0][4]=0;q.emplace(0,0,4);int dr[]={-1,1,0,0},dc[]={0,0,-1,1};while(!q.empty()){auto [cost,p,d]=q.top();q.pop();if(cost!=dist[p][d])continue;if(p==r*c-1){cout<<cost;return 0;}for(int k=0;k<4;k++){int x=p/c+dr[k],y=p%c+dc[k];if(x<0||x>=r||y<0||y>=c||a[x][y]<0)continue;int at=x*c+y;long long next=cost+a[x][y]+(d!=4&&d!=k?fee:0);if(next<dist[at][k]){dist[at][k]=next;q.emplace(next,at,k);}}}cout<<-1;'
 },{
  id:'storm-network-closures',title:'Network after corridor closures',topic:'Search and graph algorithms',level:'Hard',
  statement:'Stations have undirected corridors. A storm shuts one distinct corridor per hour. After each closure, count how many independent groups of mutually reachable stations remain, including isolated stations.',
  inputFormat:'Read n m q. Read m station pairs, with corridor IDs 1…m in input order. Read q distinct corridor IDs in closure order.',outputFormat:'Print q connected-component counts separated by spaces, one per closure in original order.',
  constraints:['1 ≤ n ≤ 20000','1 ≤ q ≤ min(m, 5000), with m ≤ 10000','Station IDs are 1…n. Parallel corridors are allowed.'],
  hint:['A data structure for adding an edge is easier than one for deleting it.','Start from the network after every closure, then add closed edges back in reverse order using disjoint sets. Record the component count before re-adding each edge.'],
  tests:['5 5 3\n1 2\n2 3\n3 1\n3 4\n4 5\n1 4 5|1 2 3','3 2 2\n1 2\n1 2\n1 2|2 3','2 1 1\n1 2\n1|2','4 3 1\n1 2\n2 3\n3 1\n3|2','5 4 3\n1 2\n2 3\n3 4\n4 5\n3 2 1|2 3 4'],
  headers:['vector','utility','numeric'],definitions:'class Groups{vector<int>parent,size;public:int count;explicit Groups(int n):parent(n+1),size(n+1,1),count(n){iota(parent.begin(),parent.end(),0);}int root(int v){while(v!=parent[v]){parent[v]=parent[parent[v]];v=parent[v];}return v;}void merge(int a,int b){a=root(a);b=root(b);if(a==b)return;if(size[a]<size[b])swap(a,b);parent[b]=a;size[a]+=size[b];count--;}};',
  body:'int n,m,q;cin>>n>>m>>q;vector<pair<int,int>>edges(m+1);for(int i=1;i<=m;i++)cin>>edges[i].first>>edges[i].second;vector<int>order(q),answer(q);vector<bool>closed(m+1);for(int& i:order){cin>>i;closed[i]=true;}Groups g(n);auto add=[&](int i){g.merge(edges[i].first,edges[i].second);};for(int i=1;i<=m;i++)if(!closed[i])add(i);for(int i=q-1;i>=0;i--){answer[i]=g.count;add(order[i]);}for(int i=0;i<q;i++){if(i)cout<<\' \';cout<<answer[i];}'
 },{
  id:'instrument-window-median',title:'Instrument window medians',topic:'Arrays and matrices',level:'Hard',
  statement:'A machine takes regular vibration readings. For each consecutive window of size k, report the lower median: the middle value for odd sizes, or the smaller of the two middle values for even sizes. Duplicate readings count separately.',
  inputFormat:'First line: n and k. Second line: n signed readings.',outputFormat:'Print one lower median for each window in starting-position order, separated by spaces.',
  constraints:['1 ≤ k ≤ n ≤ 2500','−1000000000 ≤ each reading ≤ 1000000000.'],
  hint:['After shifting a window, only one reading leaves and one enters. Keep a sorted representation that supports duplicates.','Maintain two multisets. Make the lower half contain (k+1)/2 items, with every item no greater than those in the upper half. Its largest item is the answer.'],
  tests:['7 3\n4 1 9 1 8 2 4|4 1 8 2 4','5 2\n3 3 -2 -2 10|3 -2 -2 -2','4 1\n7 0 7 -9|7 0 7 -9','6 6\n6 5 4 3 2 1|3','6 4\n8 8 8 8 8 8|8 8 8'],
  headers:['vector','set','iterator'],body:'int n,k;cin>>n>>k;vector<int>a(n);for(auto& x:a)cin>>x;multiset<int>lo,hi;auto balance=[&]{size_t need=(lo.size()+hi.size()+1)/2;while(lo.size()>need){auto p=prev(lo.end());hi.insert(*p);lo.erase(p);}while(lo.size()<need){auto p=hi.begin();lo.insert(*p);hi.erase(p);}};for(int i=0;i<n;i++){if(i>=k){auto old=lo.find(a[i-k]);if(old!=lo.end())lo.erase(old);else hi.erase(hi.find(a[i-k]));balance();}if(lo.empty()||a[i]<=*lo.rbegin())lo.insert(a[i]);else hi.insert(a[i]);balance();if(i>=k-1){if(i>=k)cout<<\' \';cout<<*lo.rbegin();}}'
 }
];
export const codingChallenges:Lab[]=rows.map(({id,title,topic,level,statement,inputFormat,outputFormat,constraints,hint,tests,body,headers=[],definitions=''})=>{
 const base=['iostream',...headers].map(h=>`#include <${h}>`).join('\n')+'\nusing namespace std;\n\n';
 return {id,title,topic,level,track:'challenge',source:'Original Cpp Lab problems',statement,inputFormat,outputFormat,constraints,hints:hint,sampleCount:2,cases:cases(tests),solution:base+(definitions?definitions+'\n\n':'')+`int main() {\n${body}\nreturn 0;\n}\n`,starter:base+'int main() {\n    return 0;\n}\n'};
});
