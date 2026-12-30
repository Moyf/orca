import {readFileSync, readdirSync, existsSync, statSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const root=process.cwd(),mergeBase=process.env.BASE
const load=name=>import(pathToFileURL(path.resolve('config/scripts/preflight/changed-checks',name+'.mjs')))
const {buildTasks}=await load('check-changed')
const {collectChangedFiles}=await load('check-changed-pass-cache')
const {planChangedChecks}=await load('check-changed-selection')
const files=collectChangedFiles(root,mergeBase)
function gitShow(root,spec){
 try{return execFileSync('git',['show',spec],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:64*1024*1024})}catch{return null}
}
const plan=planChangedChecks(files,{
 scriptsDir:path.join(root,'config','scripts'),
 listDirectory:dir=>{try{return readdirSync(path.join(root,dir))}catch{return []}},
 readVersions:file=>[existsSync(file)&&statSync(file).isFile()?readFileSync(file,'utf8'):null,gitShow(root,mergeBase+':'+file)]
})
const tasks=buildTasks(root,plan,{files,mergeBase,maxWorkers:2,bun:()=>'bun',transitive:false})

import {spawnSync} from 'node:child_process'
import {stripVTControlCharacters} from 'node:util'
const names=['oxlint','changed-code quality']
const env={...process.env,ORCA_BACKGROUND_LAUNCH:'1',ORCA_CODE_QUALITY_BASE:mergeBase}
const save=(name,data)=>writeFileSync(path.join(process.env.PAIR_DIR,name+'.json'),JSON.stringify(data,null,2))
for(const name of names){
 const task=tasks.find(t=>t.name===name)
 if(!task||task.steps.length!==1)throw Error('Static plan drift')
 const [{program,args}]=task.steps
 const start=Date.now()
 const result=spawnSync(program,args,{cwd:root,env,windowsHide:true,timeout:30*60000,maxBuffer:64*1024*1024,encoding:'utf8'})
 const details=[],counts=[]
 const lines=stripVTControlCharacters([result.stdout,result.stderr].join('\n')).replaceAll('\\','/').split(/\r?\n/)
 const identifier=/^[\w.@()/: -]{1,120}$/
 let pending
 for(const line of lines){
   const ann=line.match(/^::(error|warning) file=(.*?),line=(\d+),title=(.*?)::(.*)$/)
   const file=files.find(f=>line.includes(f))
   if(ann) {
     const rule=ann[4].replaceAll('%3A',':')
     details.push({level:ann[1],file,line:+ann[3],rule:identifier.test(rule)?rule:'other',limits:ann[5].match(/\b\d{1,6}\b/g)?.slice(0,8)})
     continue
   }
   const rule=line.match(/^\s*(?:×|x|⚠|error\[)\s*([\w.@/-]+(?:\([\w.@/-]+\))?)[:\]]/)
   if(rule) {pending={level:'error',rule:rule[1],limits:line.match(/\b\d{1,6}\b/g)?.slice(0,8)};details.push(pending)}
   const loc=file&&line.slice(line.indexOf(file)+file.length).match(/^:(\d+):(\d+)/)
   if(loc) {
     const row=pending??{level:'error',rule:'unknown'}
     if(!pending)details.push(row)
     Object.assign(row,{file,line:+loc[1],column:+loc[2]});pending=null
   }
   if(/^[\w /.-]+: \d+ new finding\(s\) across \d+ changed file\(s\)\.$/.test(line))counts.push(line)
 }
 const exit=result.status
 const first=details.find(d=>d.level==='error')??lines.join('\n').match(/ERR_[A-Z_]+|MODULE_NOT_FOUND|ENOENT|EACCES|EPERM|TypeError|SyntaxError|RangeError|[Tt]imed out|[Oo]ut of memory/)?.[0]??result.error?.code??null
 const data={name,base:mergeBase,head:process.env.CANDIDATE,exit,duration:Date.now()-start,signal:result.signal,first,details,counts,scope:files,flags:args.filter(a=>a.startsWith('--'))}
 save(name.replaceAll(' ','-'),data)
 console.log(JSON.stringify({name,exit,first,diagnostics:details.length}))
 if(exit!==0||result.error)process.exitCode=1
}
