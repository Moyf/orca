import { build } from 'esbuild'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
const output = path.join(process.env.RUNNER_TEMP, 'af150')
mkdirSync(path.join(output,'profile'), {recursive:true})
const electron = createRequire(import.meta.url)('electron')
const substitutes = {
  'app-window-registry': 'import { BrowserWindow } from "electron"; export const windowOfSender = s => BrowserWindow.fromWebContents(s)',
  'server-host-health':'export const serverHostDesktopReach=()=>{},serverHostHealth=()=>{},serverHostHealthLabel=()=>{}',
  'worktree-host-health':'export const getHostHealthBadgeLabel=()=>{}',
  'shared-client-events': 'export const subscribeSharedClientEvents=()=>{throw Error("unexpected network")}',
  'bot-group-runtime-registry': 'export async function discoverStoredBotGroups(){return {store:{listing:()=>[{id:"a"},{id:"b"}]}}}',
  'orchestration-method-access': 'export function runsOrchestrationAccessCheck(){throw Error("unexpected orchestration")}',
  'bot-group-catalog-snapshot': 'export const readBotGroups=()=>[]',
  'bot-group-members-dialog-roster': 'export const sidebarMemberships=()=>new Map()',
  'i18n': 'export const translate=(_,fallback)=>fallback',
  'sonner': 'export const toast={error:console.error}'
}
for (const file of ['main','preload']) {
  await build({
    entryPoints:['.github/af150/'+file+'.cjs'], outfile:path.join(output,file+'.cjs'),
    bundle:true,platform:file==='main'?'node':'browser',format:'cjs',external:['electron'],
    alias:{'@':path.resolve('src/renderer/src')},define:{'process.env.NODE_ENV':'"production"'},
    plugins:[{name:'synthetic-roster',setup(ctx){
      ctx.onResolve({filter:/.*/},args=>{
        const key=args.path.split('/').at(-1)
        if(Object.hasOwn(substitutes,key)) return {path:key,namespace:'synthetic'}
      })
      ctx.onLoad({filter:/.*/,namespace:'synthetic'},args=>({contents:substitutes[args.path]}))
    }}]
  })
}
writeFileSync(path.join(output,'index.html'),'<!doctype html><title>AF150</title>')
writeFileSync(path.join(output,'package.json'),JSON.stringify({name:'af150-smoke',version:'1.0.0',main:'boot.js'}))
writeFileSync(path.join(output,'boot.js'),`
const fs=require('node:fs')
const {app,dialog}=require('electron')
const mark=globalThis.stage=label=>fs.appendFileSync(process.env.AF_LOG,label+'\\n')
mark('bootstrap')
function fail(label,e){
  const type=String(e?.name??'unknown').replace(/[^a-zA-Z]/g,'').slice(0,40)
  const lines=String(e?.stack??'').match(/(?:main.cjs|boot.js):[0-9]+:[0-9]+/g)??[]
  mark(label+' '+type+' '+lines.slice(0,3).join(' '))
  app.exit(1)
}
dialog.showErrorBox=()=>fail('native-error-box')
process.on('uncaughtException',e=>fail('uncaught',e))
process.on('unhandledRejection',e=>fail('rejection',e))
process.on('exit',()=>mark('process-exit'))
app.on('will-quit',()=>mark('will-quit'))
app.on('render-process-gone',(_,wc,details)=>mark('renderer-'+details.reason))
app.disableHardwareAcceleration()
setTimeout(()=>fail('app-deadline'),50000).unref()
require('./main.cjs')
`)
for (const phase of ['create','restart']) {
  const log=path.join(output,phase+'.log')
  const env={...process.env,AF_LOG:log,AF_PHASE:phase,ELECTRON_DISABLE_SECURITY_WARNINGS:'true'}
  delete env.ELECTRON_RUN_AS_NODE
  console.log('Launching packaged entry',phase)
  const result=spawnSync(electron,['--noerrdialogs',output],{env,stdio:'ignore',timeout:60000,windowsHide:true,cwd:output})
  const trace=existsSync(log)?readFileSync(log,'utf8'):'no bootstrap marker'
  console.log(phase,trace)
  if(result.error || result.status!==0 || !trace.includes('verified-'+phase))
    throw Error('Electron '+phase+' failed: '+(result.error?.code??result.status))
}
