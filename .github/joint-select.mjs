import {readFileSync, readdirSync, existsSync, statSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const root=process.cwd(),mergeBase=process.env.BASE
const load=name=>import(pathToFileURL(path.resolve('config/scripts/preflight/changed-checks',name+'.mjs')))
if(process.argv[2]==='locales'){
 const report={}
 const flat=(obj,p=[],result={})=>{
  if(obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).length){
   for(const [k,v] of Object.entries(obj))flat(v,[...p,k],result)
  }else result[JSON.stringify(p)]=JSON.stringify(obj)
  return result
 }
 const keys=['components.native-chat.openInFloatingWorkspace','components.tab.bar.BrowserTab.openInFloatingWorkspace']
 let english
 for(const lang of ['en','zh','zh-Hant']){
  const file='src/renderer/src/i18n/locales/'+lang+'.json'
  const [base,right,chat,head]=[mergeBase,process.env.SPLIT,process.env.CHAT,'HEAD'].map(ref=>flat(JSON.parse(execFileSync('git',['show',ref+':'+file],{encoding:'utf8',maxBuffer:64*1024*1024}))))
  for(const parent of [base,right,chat])for(const [key,val] of Object.entries(parent))if(head[key]!==val)throw Error('Translation changed '+lang+' '+key)
  if(Object.keys(chat).filter(k=>!(k in base)).length!==2||Object.keys(right).filter(k=>!(k in chat)).length!==14)throw Error('Translation ancestry')
  const added=Object.keys(head).filter(k=>!(k in base)).sort()
  if(added.length!==16 || (english && JSON.stringify(english)!==JSON.stringify(added)))throw Error('Locale key drift')
  english??=added
  for(const k of keys)if(JSON.parse(head[JSON.stringify(k.split('.'))])!==({en:'Open in Floating Workspace',zh:'在浮动工作区打开','zh-Hant':'在浮動工作區中開啟'})[lang])throw Error('Menu translation drift')
  report[lang]=Object.fromEntries(added.map(k=>[JSON.parse(k).join('.'),JSON.parse(head[k])]))
 }
 writeFileSync(path.join(process.env.PAIR_DIR,'locales.json'),JSON.stringify(report,null,2))
 process.exit(0)
}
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
const steps=tasks.flatMap(t=>(t.groups??[t.steps]).flat()).filter(s=>s?.args?.[0]?.endsWith('/run-vitest.mjs'))
if(!steps.length||steps.some(s=>s.args[1]!=='run'))throw Error('Unexpected test selection')
const batches=steps.map(s=>s.args.slice(2,s.args.indexOf('--config')))
const selected=batches.flat()
writeFileSync(path.join(process.env.PAIR_DIR,"batches.json"),JSON.stringify(batches.map(files=>({files}))))
if(selected.some(f=>!/^([\w.@/-]+)\.test\.[cm]?[jt]sx?$/.test(f)||!existsSync(f)))throw Error('Invalid selection')
for(const file of ['src/renderer/src/components/right-sidebar/layout/right-sidebar-split-state.test.ts','src/renderer/src/runtime/workspace-layout/intents/layout-owner-pending-tabs.test.ts'])if(!selected.includes(file))throw Error('Missing direct test')
writeFileSync(path.join(process.env.PAIR_DIR,'selected.json'),JSON.stringify(selected,null,2))
console.log('AF buildTasks selected',selected.length,'files in',steps.length,'batches')
