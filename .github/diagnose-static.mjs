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
import {createRequire} from 'node:module'
const version=createRequire(path.join(root,'package.json'))('oxfmt/package.json').version
if(version!=='0.82.0')throw Error('Formatter version drift')
const names=['format','oxlint','changed-code quality']
const env={...process.env,ORCA_BACKGROUND_LAUNCH:'1',ORCA_CODE_QUALITY_BASE:mergeBase}
const save=(name,data)=>writeFileSync(path.join(process.env.PAIR_DIR,name+'.json'),JSON.stringify(data,null,2))
for(const name of names){
 const task=tasks.find(t=>t.name===name)
 if(!task||task.steps.length!==1)throw Error('Static plan drift')
 const [{program,args}]=task.steps
 if(name==='format'){
   if(args[1]!=='--check'||args[2]!=='--no-error-on-unmatched-pattern'||files.length!==Number(env.FILE_COUNT)||JSON.stringify(args.slice(3).filter(a=>!a.startsWith('--threads=')))!==JSON.stringify(files))throw Error('Format scope drift')
   save('format-scope',{version,inputs:files,flags:args.slice(1,3)})
 }
 const start=Date.now()
 const result=spawnSync(program,args,{cwd:root,env,windowsHide:true,timeout:30*60000,maxBuffer:64*1024*1024,encoding:'utf8'})

 const clean=value=>stripVTControlCharacters(String(value??'')).replaceAll('\\','/')
 const scrub=value=>clean(value)
   .replace(/(?:[A-Za-z]:\/|https?:\/\/|\/\/)[^\s"']+/gi,'<external>')
   .replace(/\b(?:token|secret|password|authorization|cookie|api[_-]?key)\b\s*[:=].*/ig,'<redacted>')
   .replace(/[\w.+-]+@[\w.-]+|[A-Za-z0-9_=-]{32,}/g,'<redacted>')
   .replace(/[\u0000-\u0008\u000b-\u001f]/g,'')
 const safeLines=value=>clean(value).split(/\r?\n/).filter(l=>l.trim()).map(l=>{
   if(/^\s*(?:\d+\s*)?[│|]/.test(l))return '<source>'
   const known=files.find(f=>l.includes(f))
   if(known) l=l.replace(/(?:[A-Za-z]:\/)[^"'\n]*?(?=src\/)/g,'')
   return scrub(l).slice(0,1600)
 })
 const processError=result.error?{code:result.error.code,errno:result.error.errno,syscall:scrub(result.error.syscall),message:scrub(result.error.message).slice(0,800)}:null
 const stdout=safeLines(result.stdout),stderr=safeLines(result.stderr)
 const filename=name.replaceAll(' ','-')
 const stream=a=>({count:a.length,first:a[0]??null,lines:a.slice(0,100)})
 const raw={exit:result.status,signal:result.signal,processError,stdout:stream(stdout),stderr:stream(stderr),argumentChars:args.reduce((n,a)=>n+a.length+1,0),argumentCount:args.length,flags:args.filter(a=>a.startsWith('--')),inputs:args.filter(a=>files.includes(a))}
 save(filename+'-streams',raw)
 const details=[],counts=[]
 let pending
 for(const line of [...stderr,...stdout]){
   const file=files.find(f=>line.includes(f))
   const ann=line.match(/^::(error|warning) (.*?)::(.*)$/)
   if(ann){
     const props=Object.fromEntries(ann[2].split(',').map(x=>x.split('=')))
     const rule=(props.title||ann[3].match(/[\w@/-]+\([\w@/-]+\)/)?.[0]||'unknown').replaceAll('%3A',':')
     details.push({level:ann[1],file,line:Number(props.line),column:Number(props.col),rule,message:ann[3]})
     continue
   }
   if(/: \d+ new finding\(s\) across \d+ changed file\(s\)\.$/.test(line)){
     counts.push(line)
     continue
   }
   const rule=line.match(/(?:^|\s)([\w.@/-]+\([\w.@/-]+\))|^\s*(?:×|x|⚠|error\[)\s*([\w.@/-]+)[:\]]/)
   if(rule){pending={level:'error',rule:rule[1]||rule[2],message:line};details.push(pending)}
   const loc=file&&line.slice(line.indexOf(file)+file.length).match(/^:(\d+):(\d+)/)
   if(loc) {
     const row=pending??{level:'error',rule:'unknown',message:line}
     if(!pending)details.push(row)
     Object.assign(row,{file,line:+loc[1],column:+loc[2]});pending=null
   }
 }
 const exit=result.status
 const first=processError??details.find(d=>d.level==='error')??(exit!==0?(stderr[0]??stdout[0]??'no output'):null)
 save(filename,{name,base:mergeBase,head:process.env.CANDIDATE,exit,duration:Date.now()-start,signal:result.signal,first,details,counts,scope:files,flags:raw.flags})
 console.log(JSON.stringify({name,exit,diagnostics:details.length,stdout:stdout.length,stderr:stderr.length}))
 if(exit!==0||result.error)process.exitCode=1
}
