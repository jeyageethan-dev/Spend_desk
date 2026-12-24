// Read-only report. No credentials, financial records, or environment values printed.
import { spawnSync } from 'node:child_process';
const audit=spawnSync('npm',['audit','--json'],{encoding:'utf8',timeout:45000,maxBuffer:4*1024*1024});
try{
  const report=JSON.parse(audit.stdout);
  if(!report.metadata?.vulnerabilities||!report.vulnerabilities)throw Error('Audit unavailable');
  console.log('QA_AUDIT_COUNTS '+JSON.stringify(report.metadata.vulnerabilities));
  for(const [name,v] of Object.entries(report.vulnerabilities) as [string,any][]){
    console.log('QA_AUDIT_PACKAGE '+JSON.stringify({name,severity:v.severity,range:v.range,isDirect:v.isDirect,fixAvailable:v.fixAvailable,via:v.via?.map((x:any)=>typeof x==='string'?x:{title:x.title,url:x.url,range:x.range})}));
  }
}catch{console.log('QA_AUDIT_UNAVAILABLE');}
const types=spawnSync('npm',['run','lint','--','--pretty','false'],{encoding:'utf8',timeout:45000,maxBuffer:8*1024*1024});
const errors=(types.stdout||'').split(/\r?\n/).filter(s=>/error TS\d+:/.test(s));
console.log('QA_TYPECHECK '+JSON.stringify({exit:types.status,errors:errors.length,unavailable:types.error?.code||null}));
for(const line of errors.slice(0,70))console.log('QA_TYPE_ERROR '+line.slice(0,500));


