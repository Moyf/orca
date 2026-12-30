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
const env={...process.env,ORCA_BACKGROUND_LAUNCH:'1',ORCA_CODE_QUALITY_BASE:mergeBase}
const save=(name,data)=>writeFileSync(path.join(process.env.PAIR_DIR,name+'.json'),JSON.stringify(data,null,2))

import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
const dir=env.PAIR_DIR
const git=(args,opts={})=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024,...opts})
const rev=ref=>git(['rev-parse',ref]).trim()
const require=createRequire(path.join(root,'package.json'))
const version=require('oxfmt/package.json').version
const task=tasks.find(t=>t.name==='format')
if(version!=='0.82.0'||task?.steps?.length!==1)throw Error('Formatter version or selection drift')
const [{program,args}]=task.steps
const [bin,check,unmatched,...paths]=args
const original=rev('HEAD^{tree}')
if(rev('HEAD')!==env.CANDIDATE||original!==env.EXPECTED_TREE||git(['status','--porcelain']))throw Error('Dirty input')
if(check!=='--check'||unmatched!=='--no-error-on-unmatched-pattern'||program!==process.execPath||
   files.length!==68||JSON.stringify(paths)!==JSON.stringify(files))throw Error('Unexpected format scope')
save('scope',{version,base:mergeBase,candidate:rev('HEAD'),original,node:process.version,config:rev('HEAD:.oxfmtrc.json'),lock:rev('HEAD:pnpm-lock.yaml'),args:args.slice(1)})
const scrub=input=>stripVTControlCharacters(String(input??'')).replaceAll('\\','/').replaceAll(root.replaceAll('\\','/'),'<workspace>')
 .replace(/(?:[A-Za-z]:\/|https?:\/\/)[^\s"']+/gi,'<external>').replace(/\b(?:token|secret|password|authorization|cookie|api[_-]?key)\b\s*[:=].*/ig,'<redacted>')
const run=(name,argv)=>{
 const start=Date.now()
 const r=spawnSync(program,argv,{cwd:root,env,windowsHide:true,timeout:30*60000,maxBuffer:64*1024*1024,encoding:'utf8'})
 save(name,{exit:r.status,durationMs:Date.now()-start,signal:r.signal,error:r.error?{code:r.error.code,message:scrub(r.error.message)}:null,stdout:scrub(r.stdout),stderr:scrub(r.stderr)})
 console.log(name,r.status)
 if(r.error||r.signal||r.status===null)throw Error('Formatter process failed')
 return r.status
}
const status=run('format-check',args)
process.exitCode=status
if(git(['status','--porcelain']))throw Error('Check modified inputs')
if(status===1){
 const write=run('format-write',[bin,'--write',unmatched,...paths])
 if(write!==0)throw Error('Isolated format failed')
 const names=git(['diff','--name-only','-z','HEAD','--']).split('\0').filter(Boolean)
 if(!names.length||names.some(f=>!paths.includes(f))||git(['ls-files','--others','--exclude-standard']))throw Error('No reproducible in-scope delta')
 const patch=git(['diff','--binary','--full-index','--no-ext-diff','--no-textconv','HEAD','--'],{encoding:null})
 const file=path.join(dir,'oxfmt.patch')
 writeFileSync(file,patch)
 const alternate={env:{...env,GIT_INDEX_FILE:path.join(dir,'format.index')}}
 git(['read-tree','HEAD'],alternate)
 git(['apply','--cached','--whitespace=nowarn',file],alternate)
 const formatted=git(['write-tree'],alternate).trim()
 git(['diff','--quiet',formatted,'--'])
 const rows=names.map(f=>({file:f,before:rev('HEAD:'+f),after:rev(formatted+':'+f)}))
 const sha256=createHash('sha256').update(patch).digest('hex')
 save('delta',{original,formatted,sha256,rows,stat:git(['diff','--numstat','HEAD',formatted,'--'])})
 console.log(JSON.stringify({original,formatted,sha256,files:names}))
 if(git(['write-tree']).trim()!==original||rev('HEAD')!==env.CANDIDATE)throw Error('Original index drift')
}
