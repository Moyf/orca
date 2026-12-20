import { _electron as electron } from '@stablyai/playwright-test'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createElectronHomeIsolation, assertElectronResolvedIsolatedHome } from '../../tests/e2e/desktop/electron-fixtures/electron-home-isolation'
import { getOrcaElectronLaunchArgs } from '../../tests/e2e/desktop/electron-fixtures/electron-launch-args'
import { getE2ECompletedOnboardingProfile } from '../../tests/e2e/desktop/electron-fixtures/e2e-completed-onboarding-profile'
import { closeElectronAppForE2E } from '../../tests/e2e/desktop/electron-fixtures/electron-process-shutdown'
import { interactions } from './interactions'

const phase='notice'
const root=path.join(process.env.RUNNER_TEMP,'af150-client')
const profile=path.join(root,'notice-profile')
const stage=label=>console.log('AF150',phase,label)
async function rpc(page,method,params={}){
  const reply=await page.evaluate(({method,params})=>window.api.runtime.call({method,params}),{method,params})
  assert.equal(reply?.ok,true,method+' '+(reply?.error?.code??'no result')+' '+(reply?.error?.message??''))
  return reply.result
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
async function run(){
  assert.equal(process.env.AF_RUNNER,'github-hosted')
  assert.equal(process.env.ORCA_BACKGROUND_LAUNCH,'1')
  assert.equal(process.platform,'win32')
  fs.mkdirSync(root,{recursive:true})
  fs.mkdirSync(profile)
    const seed=getE2ECompletedOnboardingProfile()
    seed.settings.telemetry.optedIn=false
    Object.assign(seed.ui,{sidebarOpen:true,sidebarBotsHeight:580,botSidebarView:{compactRows:true,hideBotChats:true,sortBy:'manual'}})
    fs.writeFileSync(path.join(profile,'orca-data.json'),JSON.stringify(seed),{flag:'wx'})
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
    await interactions({app,page,rpc,stage})
    await app.evaluate(({BrowserWindow})=>{
      for(const w of BrowserWindow.getAllWindows()){
        if(w.isVisible())throw Error('visible window')
        w.webContents.session.flushStorageData()
      }
    })
  } finally {
    await closeElectronAppForE2E(app,{cleanupDaemonsForUserDataDir:profile})
  }
  stage('completed')
}
run().catch(error=>{console.error('AF150 phase failed',phase,String(error?.message).slice(0,900));process.exitCode=1})
