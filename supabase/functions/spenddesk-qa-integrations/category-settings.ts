// QA category mutation: preserve historical ledger labels and unrelated fields.
type Category={id:string;name:string;type?:string;iconName?:string;[key:string]:unknown};
type Workspace={categories:Category[];transactions:{category:string}[]};
const normalized=(v:string)=>v.trim().toLowerCase();
export function applyCategoryChange(workspace:Workspace,raw:unknown):Category[]{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid_category');
  const p=raw as Record<string,unknown>;
  if(!['add','rename','remove'].includes(String(p.op))||typeof p.id!=='string'||!p.id.match(/^[a-zA-Z0-9_.:-]{1,128}$/))throw Error('invalid_category');
  const allowed=p.op==='add'?['op','id','name','type']:p.op==='rename'?['op','id','name']:['op','id'];
  if(Object.keys(p).some(k=>!allowed.includes(k)))throw Error('invalid_category');
  const rows=workspace.categories;
  if(!Array.isArray(rows)||!Array.isArray(workspace.transactions)||new Set(rows.map(c=>c.id)).size!==rows.length)throw Error('invalid_categories');
  const old=rows.find(c=>c.id===p.id);
  if(p.op==='add'?Boolean(old):!old)throw Error('category_id_conflict');
  if(old&&(p.op==='rename'||p.op==='remove')){
    if(old.id==='cat-salary'||workspace.transactions.some(t=>normalized(t.category)===normalized(old.name)))throw Error('category_in_use');
  }
  if(p.op==='remove')return rows.filter(c=>c.id!==p.id);
  if(typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>60||/[<>\x00-\x1f]/.test(p.name))throw Error('invalid_category_name');
  const name=p.name.trim();
  if(rows.some(c=>c.id!==p.id&&normalized(c.name)===normalized(name)))throw Error('duplicate_category');
  if(p.op==='rename')return rows.map(c=>c.id===p.id?{...c,name}:c);
  if(p.type!=='Income'&&p.type!=='Expense')throw Error('invalid_category_type');
  if(rows.length>=250)throw Error('category_limit');
  return [...rows,{id:p.id,name,type:p.type,iconName:'Folder'}];
}
