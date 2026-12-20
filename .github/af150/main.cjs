const {app,BrowserWindow,ipcMain}=require('electron')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const path=require('node:path')
const {setRuntimeDesktopSurface}=require('../../src/main/runtime/construction/runtime-desktop-surface')
const {requestRendererReply}=require('../../src/main/window/renderer-relays/renderer-reply-request')
const {BOT_SIDEBAR_FOLDER_METHODS:methods}=require('../../src/main/runtime/rpc/methods/bots-sidebar-folders')
app.setPath('userData',path.join(__dirname,'profile'))
app.on('window-all-closed',()=>{})
let primary
setRuntimeDesktopSurface({
  windowIdOfKey:()=>primary?.isDestroyed()?null:primary?.id,
  hasLiveRenderer:id=>!!BrowserWindow.fromId(id),
  requestRenderer:(id,r)=>requestRendererReply(BrowserWindow.fromId(id),{
    requestChannel:r.channel,replyChannel:r.replyChannel,timeoutMs:r.timeoutMs,
    timeoutError:r.timeoutMessage,payload:r.payload})
})
async function rpc(name,args={}){
  const method=methods.find(m=>m.name==='bots.'+name)
  assert.ok(method)
  return method.handler(method.params?.parse(args),{runtime:{bots:{enabled:()=>true}}})
}
async function open(query){
  const w=new BrowserWindow({show:false,width:1024,height:768,webPreferences:{
    preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}})
  w.webContents.on('preload-error',(_,p,e)=>console.error(p,e))
  await w.loadFile(path.join(__dirname,'index.html'),{search:'?'+query})
  assert.equal(w.isVisible(),false)
  return w
}
app.whenReady().then(async()=>{
  const secondary=await open('secondary')
  await assert.rejects(rpc('folders.create',{name:'No window'}),/open Orca/)
  let changed=0
  ipcMain.on('bots:foldersChanged',()=>changed++)
  primary=await open('main')
  const list=async()=>(await rpc('folders.list')).botSidebarFolders
  const before=await list()
  assert.equal(before.folders.length,3)
  assert.equal(before.folders.find(f=>f.id==='child').parentId,'work')
  assert.equal(before.placements['peer/offline'],'official')
  assert.equal(before.placements['peer/same'],'work')
  assert.equal(before.placements['local/same'],'child')
  assert.equal(before.groupParents['local/b'],'local/a')
  assert.deepEqual(await list(),before)
  if(process.argv.includes('create')){
    const replica=new Promise(resolve=>ipcMain.on('replica',(_,raw)=>{
      if(JSON.parse(raw).folders.some(f=>f.name==='Temporary'))resolve()
    }))
    const {folder:{id:folderId}}=await rpc('folders.create',{name:'Temporary'})
    await replica
    await rpc('folders.rename',{folderId,name:'Renamed'})
    await rpc('folders.move',{folderId,parentId:'work'})
    await rpc('folders.place',{entryKey:'local/new',folderId})
    await rpc('groups.move',{groupKey:'b',parentKey:null})
    await rpc('groups.move',{groupKey:'b',parentKey:'a'})
    await rpc('folders.delete',{folderId})
    assert.equal((await list()).placements['local/new'],'work')
    assert.equal(changed,8)
    const deny=async value=>{
      const done=once(ipcMain,'denied')
      primary.webContents.send('deny',value)
      await done
    }
    await deny(true)
    await assert.rejects(rpc('folders.rename',{folderId:'work',name:'Should fail'}),/synthetic quota/)
    await deny(false)
    assert.equal((await list()).folders.find(f=>f.id==='work').name,'Work')
    assert.equal(changed,8)
  }else{
    assert.equal(before.placements['local/new'],'work')
    assert.equal(changed,0)
  }
  const check=once(ipcMain,'backup')
  primary.webContents.send('verify')
  assert.equal((await check)[1],true)
  await primary.webContents.session.flushStorageData()
  primary.destroy()
  await assert.rejects(rpc('folders.delete',{folderId:'work'}),/open Orca/)
  secondary.destroy()
  console.log('AF150 hidden Electron phase passed',process.argv.at(-1))
  app.quit()
}).catch(e=>{console.error(e);app.exit(1)})
