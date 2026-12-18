export type Access='public'|'protected'|'private';
export type DiagramMember={access:Access;kind:'field'|'method';name:string;type:string;params:{name:string;type:string}[];static?:boolean;constant?:boolean;virtual?:boolean;pure?:boolean;relationshipType?:string};
export type DiagramClass={name:string;kind:'class'|'struct'|'enum';members:DiagramMember[];bases:{name:string;access:Access;virtual?:boolean;relationshipType?:string}[];abstract?:boolean;file?:string;line?:number;aliases?:string[]};
export const visibility:Record<Access,string>={public:'+',private:'−',protected:'#'};
const id=/^[A-Za-z][A-Za-z0-9_]*$/;
const reserved=new Set('alignas alignof and asm auto bool break case catch char class concept const constexpr continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public register requires return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while'.split(' '));
const identifier=(s:string)=>id.test(s)&&!reserved.has(s);
const type=/^[A-Za-z_][\w :,<>&*]*$/;
export function generateDiagramCode(classes:DiagramClass[]):string{
 if(!classes.length)throw new Error('Add a class first.');
 const all=new Map(classes.map(c=>[c.name,c]));if(all.size!==classes.length||classes.some(c=>c.kind==='enum'||!identifier(c.name)))throw new Error('Give each class a different valid C++ name.');
 const visiting=new Set<string>(),finished=new Set<string>(),order:DiagramClass[]=[];
 const visit=(c:DiagramClass)=>{if(finished.has(c.name))return;if(visiting.has(c.name))throw new Error('A class cannot inherit from itself, directly or indirectly.');visiting.add(c.name);if(new Set(c.bases.map(b=>b.name)).size!==c.bases.length)throw new Error(`Choose distinct base classes for ${c.name}.`);for(const base of c.bases){const parent=all.get(base.name);if(!parent)throw new Error(`Add base class ${base.name} to the diagram first.`);visit(parent);}visiting.delete(c.name);finished.add(c.name);order.push(c);};
 classes.forEach(visit);
 const bodies=order.map(c=>{const members=c.members.map(m=>{const ctor=m.name===c.name||m.name==='~'+c.name;if((!identifier(m.name)&&!ctor)||(!ctor&&!type.test(m.type))||m.params.some(p=>!identifier(p.name)||!type.test(p.type)))throw new Error(`Check the member names and types in class ${c.name}.`);if(m.kind==='field'&&(ctor||m.type==='void'))throw new Error(`Field ${m.name} needs a non-void type and its own name.`);return m;});
 const base=c.bases.length?' : '+c.bases.map(b=>`${b.virtual?'virtual ':''}${b.access} ${b.name}`).join(', '):'';
 return `${c.kind} ${c.name}${base} {\n${(['private','protected','public'] as Access[]).map(access=>{const group=members.filter(m=>m.access===access);return group.length?`${access}:\n`+group.map(m=>m.kind==='field'?`    ${m.static?'static ':''}${m.type} ${m.name};`:`    ${m.static?'static ':''}${m.type?m.type+' ':''}${m.name}(${m.params.map(p=>`${p.type} ${p.name}`).join(', ')})${m.constant?' const':''};`).join('\n')+'\n':'';}).join('')}};`;});
 return '#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\n'+bodies.join('\n\n')+'\n\nint main() {\n    return 0;\n}\n';
}
