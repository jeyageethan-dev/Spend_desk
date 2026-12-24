// Release selection is fail-closed. QA integrations never follow ordinary users.
export type WorkspaceAccess='local'|'qa'|'candidate';
export type VerifiedIdentity={id:string;email?:string};
export const isQAIdentity=(user:VerifiedIdentity)=>user.id==='936f0933-b7af-4824-a12e-c2f8bfac7d79'&&user.email?.trim().toLowerCase()==='spenddesk.qa@example.com';
export function candidateCapabilitiesMatch(ownerId:string,value:unknown):boolean {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  return v.protocol==='workspace-v1'&&v.ownerId===ownerId&&v.workspaceSave===true&&v.settings===true&&v.integrations===false;
}
export async function resolveWorkspaceAccess(user:VerifiedIdentity,enabled:boolean,probe:()=>Promise<unknown>,currentOwner:()=>Promise<string|null>,preferQACandidate=false):Promise<WorkspaceAccess>{
  if(isQAIdentity(user)&&!preferQACandidate)return 'qa';
  if(!enabled||!user.email?.trim())return 'local';
  try{
    if(await currentOwner()!==user.id)return 'local';
    const result=await probe();
    if(await currentOwner()!==user.id)return 'local';
    return candidateCapabilitiesMatch(user.id,result)?'candidate':'local';
  }catch{return 'local';}
}
export function canUseQAIntegrations(access:WorkspaceAccess){return access==='qa';}
