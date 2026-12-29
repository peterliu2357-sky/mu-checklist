import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {materialize,hash} from '../pipeline/model.mjs';
import {validateLedger} from '../pipeline/validate.mjs';
import {readUpdateStatus} from './update-status.mjs';
import {validateOutlook} from '../pipeline/outlook.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));
const ledger=read('data/ledger.json'),d=materialize(ledger),issues=validateLedger(ledger,read('pipeline/catalog.json'),read('data/evidence.json'),read('pipeline/legacy-baseline.json'));
if(issues.length)throw new Error(JSON.stringify(issues));
if(hash(read('data/monitor.json'))!==hash(d))throw new Error('Generated monitor.json is out of sync');
const updateStatus=readUpdateStatus(d);
const outlook=read('data/outlook.json'),outlookIssues=validateOutlook(outlook,d);
if(outlookIssues.length)throw new Error(JSON.stringify(outlookIssues));
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/data',{recursive:true});
for(const dir of ['assets','lib'])fs.cpSync(dir,path.join('dist',dir),{recursive:true});
const inline=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const slot=(html,id,value)=>{
  const pattern=new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`);
  if(!pattern.test(html))throw new Error(`index.html has no ${id} slot`);
  return html.replace(pattern,(_,open,close)=>open+inline(value)+close);
};
// The page draws these embedded records at once and compares embedded-release with release.json to learn whether a newer release exists.
const release={data_sha256:hash(d),outlook_sha256:hash(outlook),update_status_sha256:hash(updateStatus)};
let html=fs.readFileSync('index.html','utf8');
html=slot(html,'fallback-data',d);html=slot(html,'fallback-outlook',outlook);html=slot(html,'fallback-update-status',updateStatus);html=slot(html,'embedded-release',release);
// Inline local CSS and JS so the page needs a single request; extra requests to github.io often stall from mainland China.
const local=file=>fs.readFileSync(file,'utf8').replace(/<\/(script|style)/gi,'<\\/$1');
html=html.replace(/<link rel="stylesheet" href="([^"?]+)\?v=[^"]*">/g,(_,file)=>`<style>${local(file)}</style>`);
const scripts=[];
html=html.replace(/<script src="([^"?]+)\?v=[^"]*" defer><\/script>/g,(_,file)=>{scripts.push(`<script>${local(file)}</script>`);return '';});
if(html.includes(' src="')||html.includes('rel="stylesheet"'))throw new Error('index.html still references an external script or stylesheet');
html=html.replace('</body>',()=>scripts.join('')+'</body>');
// preview.html is the same page under its older address.
for(const name of ['index.html','preview.html'])fs.writeFileSync(path.join('dist',name),html);
fs.copyFileSync('data/monitor.json','dist/data/monitor.json');
fs.copyFileSync('data/outlook.json','dist/data/outlook.json');
fs.writeFileSync('dist/data/update-status.json',JSON.stringify(updateStatus,null,2)+'\n');
fs.writeFileSync('dist/.nojekyll','');
let commit=process.env.GITHUB_SHA;try{commit||=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{commit='local';}
fs.writeFileSync('dist/release.json',JSON.stringify({schema_version:2,data_revision:d.revision,...release,ui_commit:commit},null,2)+'\n');
console.log(`Built site with ${d.revision}; private research captures are excluded.`);
