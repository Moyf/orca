import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
const output = path.join(process.env.RUNNER_TEMP, 'af150')
mkdirSync(path.join(output,'profile'), {recursive:true})
const electron = createRequire(import.meta.url)('electron')
const substitutes = {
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
for (const phase of ['create','restart']) {
  const result=spawnSync(electron,[path.join(output,'main.cjs'),phase],{stdio:'inherit',timeout:60000,windowsHide:true})
  if(result.error) throw result.error
  if(result.status!==0)throw Error('Electron phase failed: '+phase)
}
