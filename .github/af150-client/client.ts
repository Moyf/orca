import { _electron as electron, expect } from '@stablyai/playwright-test'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createElectronHomeIsolation, assertElectronResolvedIsolatedHome } from '../../tests/e2e/desktop/electron-fixtures/electron-home-isolation'
import { getOrcaElectronLaunchArgs } from '../../tests/e2e/desktop/electron-fixtures/electron-launch-args'
import { getE2ECompletedOnboardingProfile } from '../../tests/e2e/desktop/electron-fixtures/e2e-completed-onboarding-profile'
import { closeElectronAppForE2E } from '../../tests/e2e/desktop/electron-fixtures/electron-process-shutdown'
import { chatPaneKey } from '../../src/shared/agent-session/view/chat-pane-address'
import { interactions } from './interactions'

const phase=process.argv[2]
const root=path.join(process.env.RUNNER_TEMP,'af150-client')
const profile=path.join(root,phase==='interactions'?'ui-profile':'migration-profile')
const key='orca.botSidebarFolders.v1'
const source={
  folders:[{id:'work',name:'AF Work',parentId:null},{id:'child',name:'AF Child',parentId:'work'},{id:'leaf',name:'AF Leaf',parentId:'child'}],
  placements:{'local/same':'leaf','peer/same':'work','peer/offline':'child','local/parent':'child','local/free':null},
  groupParents:{'local/room':'local/parent','local/thread':'local/room','peer/room':'peer/parent'}
}
const folds=['bot-folder:work','bot-folder:child','bot-group:local/parent','bot-group:peer/parent']
const official={folders:[{id:'work',name:'Official',icon:'Box',keys:['peer/preserved'],folded:false}],loose:[]}
const checkpoint=path.join(root,'layout-checkpoint.json')
const stage=label=>console.log('AF150',phase,label)
const failures=[]
async function check(label,fn){
  stage('start '+label)
  try{await fn();stage('PASS '+label)}
  catch(error){
    failures.push(label)
    console.error('FAIL',label,String(error?.message).slice(0,550))
  }
}
async function rpc(page,method,params={}){
  const reply=await page.evaluate(({method,params})=>window.api.runtime.call({method,params}),{method,params})
  assert.equal(reply?.ok,true,method+' '+(reply?.error?.code??'no result')+' '+(reply?.error?.message??''))
  return reply.result
}
async function visible(page,selector){
  const item=page.locator(selector).first()
  await item.waitFor({state:'visible',timeout:20000})
  return item
}
async function ready(page){
  await page.waitForLoadState('domcontentloaded')
  await page.waitForFunction(()=>window.__store?.getState().workspaceSessionReady===true,null,{timeout:75000,polling:100})
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false})
  page.setDefaultTimeout(12000)
  await page.evaluate(()=>{
    const state=window.__store.getState()
    if(!state.sidebarOpen)state.setSidebarOpen(true)
  })
}
async function verifyLegacy(page,old){
  const ui=await page.evaluate(()=>window.api.ui.get())
  assert.deepEqual(ui.botSidebarFolders,source)
  const state=await page.evaluate(()=>{
    const s=window.__store.getState()
    return {folders:s.botSidebarFolders,view:s.botSidebarView,folds:[...s.collapsedGroups]}
  })
  if(old)assert.deepEqual(state.folders,source)
  assert.equal(state.view.compactRows,true)
  assert.equal(state.view.hideBotChats,true)
  assert.equal(state.view.sortBy,'manual')
  for(const fold of folds)assert.ok(state.folds.includes(fold),'missing fold '+fold)
  stage('PASS legacy source and compact preferences')
}
async function migration(page){
  const legacy=phase==='legacy'||phase==='rollback'
  await verifyLegacy(page,legacy)
  if(legacy){
    if(phase==='legacy'){
      await page.evaluate(({key,official})=>{
        if(localStorage.getItem(key)!==null)throw Error('unexpected prior layout')
        localStorage.setItem(key,JSON.stringify(official))
      },{key,official})
    }else{
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),fs.readFileSync(checkpoint,'utf8'))
      stage('PASS older client retains new layout without importing its edits')
    }
    await check('legacy folded root in DOM',async()=>{
      const row=await visible(page,'[data-bot-folder-row="work"]')
      await expect(row).toHaveAttribute('aria-expanded','false')
      await expect(row).toContainText('AF Work')
      await expect(page.locator('[data-bot-folder-row="child"]')).toHaveCount(0)
    })
    return
  }
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)??'null')?.migratedAF===true,key,{timeout:20000,polling:100})
  const raw=await page.evaluate(k=>localStorage.getItem(k),key)
  const layout=JSON.parse(raw)
  const snapshot=(await rpc(page,'bots.folders.list')).botSidebarFolders
  assert.deepEqual(snapshot.groupParents,source.groupParents)
  assert.deepEqual(snapshot.placements,{...source.placements,'peer/same':'af-work','peer/preserved':'work'})
  assert.deepEqual(snapshot.folders.slice(0,4).map(f=>[f.id,f.parentId,f.name]),[
    ['work',null,'Official'],['af-work',null,'AF Work'],['child','af-work','AF Child'],['leaf','child','AF Leaf']
  ])
  assert.deepEqual(layout.folders.filter(f=>f.folded).map(f=>f.id),['af-work','child'])
  assert.deepEqual([...layout.foldedGroups].sort(),['local/parent','peer/parent'])
  assert.equal(layout.migratedGroups,true)
  assert.equal(layout.migratedRoots,true)
  assert.equal(layout.migratedAF,true)
  stage('PASS official collision, nested order, host isolation, offline placement and group folds')
  if(phase==='upgrade'){
    assert.equal(snapshot.folders.length,4)
    const added=(await rpc(page,'bots.folders.create',{name:'Candidate Only',parentId:'child'})).folder
    assert.ok(added.id)
    const changed=(await rpc(page,'bots.folders.list')).botSidebarFolders
    assert.equal(changed.folders.length,5)
    assert.equal(changed.folders.at(-1).id,added.id)
    await verifyLegacy(page,false)
    fs.writeFileSync(checkpoint,await page.evaluate(k=>localStorage.getItem(k),key),{flag:'wx'})
  }else{
    assert.equal(snapshot.folders.length,5)
    assert.equal(snapshot.folders.at(-1).name,'Candidate Only')
    assert.equal(snapshot.folders.at(-1).parentId,'child')
    assert.equal(raw,fs.readFileSync(checkpoint,'utf8'))
    stage('PASS exact saved layout after restart')
  }
  await check('migrated root in DOM',async()=>{
    const row=await visible(page,'[data-bot-folder="af-work"] button[aria-expanded]')
    await expect(row).toHaveAttribute('aria-expanded','false')
    await expect(row).toContainText('AF Work')
    await expect(page.locator('[data-bot-folder="child"]')).toHaveCount(0)
  })
}
async function run(){
  assert.equal(process.env.AF_RUNNER,'github-hosted')
  assert.equal(process.env.ORCA_BACKGROUND_LAUNCH,'1')
  assert.equal(process.platform,'win32')
  fs.mkdirSync(root,{recursive:true})
  if(phase==='legacy'||phase==='interactions'){
    fs.mkdirSync(profile)
    const seed=getE2ECompletedOnboardingProfile()
    seed.settings.telemetry.optedIn=false
    Object.assign(seed.ui,{sidebarOpen:true,sidebarBotsHeight:580,botSidebarView:{compactRows:true,hideBotChats:true,sortBy:'manual'}})
    if(phase==='legacy')Object.assign(seed.ui,{botSidebarFolders:source,collapsedGroups:folds})
    fs.writeFileSync(path.join(profile,'orca-data.json'),JSON.stringify(seed),{flag:'wx'})
  }else assert.ok(fs.existsSync(path.join(profile,'home')))
  const {ELECTRON_RUN_AS_NODE,...base}=process.env
  const isolated=createElectronHomeIsolation({inheritedEnv:base,launchEnv:{NODE_ENV:'development',ORCA_E2E_HEADLESS:'1'},extraEnv:{},userDataDir:profile})
  const app=await electron.launch({args:['--noerrdialogs',...getOrcaElectronLaunchArgs(path.resolve('out/main/index.js'),false)],env:isolated.env,timeout:120000})
  try{
    const page=await app.firstWindow({timeout:120000})
    const paths=await app.evaluate(({app})=>[app.getPath('home'),app.getPath('userData')])
    assertElectronResolvedIsolatedHome(paths[0],isolated)
    assert.equal(fs.realpathSync.native(paths[1]).toLowerCase(),fs.realpathSync.native(profile).toLowerCase())
    await ready(page)
    stage('isolated client ready')
    assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible())),false)
    if(phase==='interactions')await interactions({app,page,ready,visible,rpc,check,stage,key,chatPaneKey})
    else await migration(page)
    await app.evaluate(({BrowserWindow})=>{
      for(const w of BrowserWindow.getAllWindows()){
        if(w.isVisible())throw Error('visible window')
        w.webContents.session.flushStorageData()
      }
    })
    assert.deepEqual(failures,[])
  } finally {
    await closeElectronAppForE2E(app,{cleanupDaemonsForUserDataDir:profile})
  }
  stage('completed')
}
run().catch(error=>{console.error('AF150 phase failed',phase,String(error?.message).slice(0,900));process.exitCode=1})
