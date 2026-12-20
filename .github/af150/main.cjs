const {app,BrowserWindow,ipcMain}=require('electron')
const fs=require('node:fs')
const stage=globalThis.stage
const {guardDesktopSurface}=require('../../src/main/runtime/client/events/window-relay-guard')
const {registerBotFolderChanges}=require('../../src/main/ipc/bot-folder-changes')
const {botsChangeScopeOf}=require('../../mobile/src/worktree/execution-hosts/host-worktree-refresh')
const {hostBotSidebarFolderFacts}=require('../../mobile/src/bots/host-bot-listing')
const {MOBILE_BOT_RPC_METHODS}=require('../../src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods')
async function bounded(label,promise,ms=8000){
  stage(label)
  let timer
  try {
    return await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('stage deadline')),ms)
    })])
  } finally {clearTimeout(timer)}
}
const assert=require('node:assert/strict')
const path=require('node:path')
const {setRuntimeDesktopSurface}=require('../../src/main/runtime/construction/runtime-desktop-surface')
const {requestRendererReply}=require('../../src/main/window/renderer-relays/renderer-reply-request')
const {BOT_SIDEBAR_FOLDER_METHODS:methods}=require('../../src/main/runtime/rpc/methods/bots-sidebar-folders')
app.setPath('userData',path.join(__dirname,'profile'))
app.on('window-all-closed',()=>{})
let primary
setRuntimeDesktopSurface(guardDesktopSurface({
  windowIdOfKey:()=>primary?.isDestroyed()?null:primary?.id,
  hasLiveRenderer:id=>!!BrowserWindow.fromId(id),
  requestRenderer:(id,r)=>requestRendererReply(BrowserWindow.fromId(id),{
    requestChannel:r.channel,replyChannel:r.replyChannel,timeoutMs:r.timeoutMs,
    timeoutError:r.timeoutMessage,payload:r.payload})
},{heldPty:()=>false,heldPage:()=>false}))
async function rpc(name,args={}){
  const method=methods.find(m=>m.name==='bots.'+name)
  stage('request-'+name)
  assert.ok(method)
  assert.equal(method.share,'not-shared')
  assert.ok(MOBILE_BOT_RPC_METHODS.includes(method.name))
  return method.handler(method.params?.parse(args),{runtime:{bots:{enabled:()=>true}}})
}
let token=0
function fromWindow(w,channel,accept=()=>true){
  return new Promise(resolve=>{
    function receive(event,...args){
      if(event.sender!==w.webContents || !accept(...args))return
      ipcMain.off(channel,receive)
      w.off('closed',cleanup)
      resolve(args)
    }
    ipcMain.on(channel,receive)
    const cleanup=()=>ipcMain.off(channel,receive)
    w.once('closed',cleanup)
  })
}
async function snapshot(w,label,ms=8000){
  const id=++token
  const response=fromWindow(w,'af:snapshot',n=>n===id)
  w.webContents.send('af:probe',id)
  const [,raw]=await bounded(label,response,ms)
  assert.ok(raw)
  return raw
}
async function open(query){
  stage('construct-'+query)
  const w=new BrowserWindow({show:false,width:1024,height:768,webPreferences:{
    additionalArguments:['--af-'+query,'--af-'+(process.env.AF_PHASE==='create'?'seed':'restart')],preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}})
  const initial=query==='secondary'?fromWindow(w,'af:initial'):null
  const ready=new Promise((resolve,reject)=>{
    fromWindow(w,'af:ready').then(resolve)
    w.webContents.on('preload-error',(_,p,e)=>{stage('preload-error-'+query);reject(e)})
  })
  await bounded('load-'+query,Promise.all([ready,w.loadFile(path.join(__dirname,'index.html'))]),12000)
  if(initial){
    const [present]=await bounded('secondary-first-read',initial)
    assert.equal(present,process.env.AF_PHASE==='restart')
  }
  stage('ready-'+query)
  assert.equal(w.isVisible(),false)
  return w
}
app.whenReady().then(async()=>{
  const secondary=await open('secondary')
  await assert.rejects(rpc('folders.create',{name:'No window'}),/open Orca/)
  let changed=0
  registerBotFolderChanges({notifyBotsChanged:scope=>{
    assert.equal(botsChangeScopeOf({type:'botsChanged',...scope}),'host')
    changed++
    stage('mobile-refresh-'+changed)
  }})
  primary=await open('main')
  assert.equal(primary.webContents.session,secondary.webContents.session)
  assert.equal(primary.webContents.getURL(),secondary.webContents.getURL())
  assert.equal(new URL(primary.webContents.getURL()).protocol,'file:')
  stage('matched-session-url')
  const list=async()=>(await rpc('folders.list')).botSidebarFolders
  const before=await list()
  assert.deepEqual(hostBotSidebarFolderFacts('local',before),{botSidebarFolders:before})
  assert.deepEqual(hostBotSidebarFolderFacts('peer',before),{})
  assert.equal(before.folders.length,3)
  assert.equal(before.folders.find(f=>f.id==='child').parentId,'work')
  assert.equal(before.placements['peer/offline'],'official')
  assert.equal(before.placements['peer/same'],'work')
  assert.equal(before.placements['local/same'],'child')
  assert.equal(before.groupParents['local/b'],'local/a')
  assert.deepEqual(await list(),before)
  const baseline=await snapshot(primary,'main-baseline')
  assert.equal(await snapshot(secondary,'secondary-baseline'),baseline)
  const layout=JSON.parse(baseline)
  assert.equal(layout.migratedAF,true)
  assert.equal(layout.migratedGroups,true)
  assert.ok(layout.folders.find(f=>f.id==='work').folded)
  const checkpoint=path.join(__dirname,'checkpoint.json')
  if(process.env.AF_PHASE==='create'){
    assert.ok(layout.foldedGroups.includes('local/a'))
    const channels=['af:native','af:subscriber']
    const observed=new Map(channels.map(channel=>[channel,new Set()]))
    let folderId
    let resolveBoth
    const replica=new Promise(resolve=>{resolveBoth=resolve})
    const complete=()=>{
      if(folderId && channels.every(c=>observed.get(c).has(folderId)))resolveBoth()
    }
    const listeners=channels.map(channel=>{
      const receive=(event,ids)=>{
        if(event.sender!==secondary.webContents)return
        stage(channel+'-received')
        for(const id of ids)observed.get(channel).add(id)
        complete()
      }
      ipcMain.on(channel,receive)
      return ()=>ipcMain.off(channel,receive)
    })
    try {
      folderId=(await rpc('folders.create',{name:'Temporary'})).folder.id
      assert.ok(folderId && !layout.folders.some(f=>f.id===folderId))
      complete()
      await bounded('second-window-storage-event',replica)
      stage('both-saw-created-id')
    } catch(error) {
      for(const channel of channels)stage(channel+'-matched-'+observed.get(channel).has(folderId))
      try {
        const raw=await snapshot(secondary,'diagnostic-only',1500)
        stage('independent-has-id-'+JSON.parse(raw).folders.some(f=>f.id===folderId))
      } catch { stage('independent-read-failed') }
      throw error
    } finally { for(const off of listeners)off() }
    await rpc('folders.rename',{folderId,name:'Renamed'})
    await rpc('folders.move',{folderId,parentId:'work'})
    await rpc('folders.place',{entryKey:'local/new',folderId})
    await rpc('groups.move',{groupKey:'b',parentKey:null})
    await rpc('groups.move',{groupKey:'b',parentKey:'a'})
    await rpc('folders.delete',{folderId})
    assert.equal((await list()).placements['local/new'],'work')
    assert.equal(changed,8)
    const deny=async value=>{
      const done=fromWindow(primary,'denied')
      primary.webContents.send('deny',value)
      await bounded('quota-injection-'+value,done)
    }
    const committed=await snapshot(primary,'before-denial')
    await deny(true)
    await assert.rejects(rpc('folders.rename',{folderId:'work',name:'Should fail'}),/synthetic quota/)
    await deny(false)
    assert.equal((await list()).folders.find(f=>f.id==='work').name,'Work')
    assert.equal(changed,8)
    assert.equal(await snapshot(primary,'after-denial'),committed)
    assert.equal(await snapshot(secondary,'secondary-after-denial'),committed)
    fs.writeFileSync(checkpoint,committed,{flag:'wx'})
    stage('rollback-confirmed')
  }else{
    assert.equal(baseline,fs.readFileSync(checkpoint,'utf8'))
    stage('restart-exact-snapshot')
    assert.equal(before.placements['local/new'],'work')
    assert.equal(changed,0)
  }
  const check=fromWindow(primary,'backup')
  primary.webContents.send('verify')
  assert.equal((await bounded('legacy-backup',check))[0],true)
  stage('flush')
  primary.webContents.session.flushStorageData()
  primary.destroy()
  await assert.rejects(rpc('folders.delete',{folderId:'work'}),/open Orca/)
  secondary.destroy()
  stage('verified-'+process.env.AF_PHASE)
  app.quit()
}).catch(e=>{throw e})
