import assert from 'node:assert/strict'
import { botsChangeScopeOf } from '../../mobile/src/worktree/execution-hosts/host-worktree-refresh'
import { hostBotSidebarFolderFacts } from '../../mobile/src/bots/host-bot-listing'

export async function interactions({app,page,rpc,check,stage}){
  const local=(method,params={})=>rpc(page,method,params)
  const create=async name=>(await local('bots.create',{name,agent:'claude',takingOver:true})).bot
  const folder=async name=>(await local('bots.folders.create',{name})).folder.id
  const listing=async()=>(await local('bots.folders.list')).botSidebarFolders
  const left=await folder('AF West')
  const right=await folder('AF East')
  assert.equal((await local('bots.list')).bots.length,0)
  const mainWindow=await app.browserWindow(page)
  const sender=await mainWindow.evaluate(w=>w.webContents.id)
  await app.evaluate(({ipcMain})=>{
    globalThis.afFolderSenders=[]
    ipcMain.on('bots:foldersChanged',e=>globalThis.afFolderSenders.push(e.sender.id))
  })
  const notices=()=>app.evaluate(()=>globalThis.afFolderSenders)
  await page.evaluate(()=>{
    window.afScopes=[]
    window.afChanged=[]
    window.afPreload=[]
    window.api.botChanges.onChanged(scope=>window.afPreload.push(scope?.kinds??[]))
    window.addEventListener('orca:bots-changed',event=>{
      if(event.detail.hostId==='local' && event.detail.scope?.kinds?.includes('bot'))window.afScopes.push(event.detail.scope)
      window.afChanged.push({hostId:event.detail.hostId,kinds:event.detail.scope?.kinds??[]})
    })
  })
  const evidence=()=>page.evaluate(()=>({bridge:window.afPreload,events:window.afChanged}))
  await local('bots.folders.rename',{folderId:right,name:'Empty host'})
  await page.waitForTimeout(12000)
  stage('zero bots diagnostic '+JSON.stringify({senders:await notices(),...await evidence()}))
  assert.deepEqual(await notices(),[sender])
  assert.deepEqual(await evidence(),{bridge:[],events:[]})
  assert.equal((await listing()).folders.find(f=>f.id===right).name,'Empty host')
  const a=await create('Aster Oak')
  const b=await create('Cedar Elm')
  const homes=new Map()
  for(const bot of [a,b]){
    const {sessionId}=await local('bots.chat.open',{botId:bot.id})
    assert.ok(typeof sessionId==='string' && sessionId.trim().length>0)
    homes.set(bot.id,sessionId)
  }
  assert.equal(new Set(homes.values()).size,2)
  async function verifyHomes(){
    const {bots}=await local('bots.list')
    for(const [id,sessionId] of homes)assert.equal(bots.find(bot=>bot.id===id)?.chatSessionId,sessionId)
  }
  await verifyHomes()
  stage('PASS two distinct opened homes confirmed via list before mutation')
  await check('rename propagates from populated desktop through preload and window',async()=>{
    // Drain coalesced creation notices before observing the one folder write.
    await page.waitForTimeout(1500)
    await page.evaluate(()=>{window.afChanged=[];window.afPreload=[];window.afScopes=[]})
    await page.waitForTimeout(650)
    assert.deepEqual(await evidence(),{bridge:[],events:[]})
    const before=(await notices()).length
    await local('bots.folders.rename',{folderId:right,name:'AF Eastern'})
    try{
      await page.waitForFunction(()=>window.afChanged.some(e=>e.hostId==='local' && e.kinds.includes('bot')) &&
        window.afPreload.some(kinds=>kinds.includes('bot')),null,{polling:100,timeout:12000})
    }finally{
      stage('populated host diagnostic '+JSON.stringify({senders:(await notices()).slice(before),...await evidence()}))
    }
    assert.deepEqual((await notices()).slice(before),[sender])
    const scope=await page.evaluate(()=>window.afScopes.at(-1))
    assert.deepEqual(scope.kinds,['bot'])
    assert.equal(botsChangeScopeOf({type:'botsChanged',...scope}),'host')
  })
  await check('mobile projection of actual desktop listing',async()=>{
    const state=(await local('bots.list')).botSidebarFolders
    assert.equal(state.folders.find(f=>f.id===right).name,'AF Eastern')
    assert.deepEqual(hostBotSidebarFolderFacts('local',state),{botSidebarFolders:state})
    assert.deepEqual(hostBotSidebarFolderFacts('peer',state),{})
  })
  let parent,child
  await check('arrange nested groups for deletion',async()=>{
    const make=async name=>(await local('bots.groups.create',{name,botIds:[a.id,b.id]})).group
    parent=await make('AF Assembly')
    child=await make('AF Branch')
    await local('bots.groups.move',{groupKey:child.id,parentKey:parent.id})
    await local('bots.folders.place',{entryKey:parent.id,folderId:left})
    assert.equal((await listing()).groupParents['local/'+child.id],'local/'+parent.id)
  })
  await check('deleting folder preserves real groups and bot session identities',async()=>{
    assert.ok(parent && child)
    const before=(await local('bots.groups.list')).groups.find(g=>g.id===child.id).members.map(m=>m.sessionId)
    assert.ok(before.length===2 && before.every(Boolean))
    assert.equal((await listing()).placements['local/'+parent.id],left)
    await verifyHomes()
    await local('bots.folders.delete',{folderId:left})
    assert.ok(!(await listing()).folders.some(f=>f.id===left))
    assert.equal((await listing()).groupParents['local/'+child.id],'local/'+parent.id)
    const groups=(await local('bots.groups.list')).groups
    assert.ok(groups.some(g=>g.id===parent.id))
    assert.deepEqual(groups.find(g=>g.id===child.id).members.map(m=>m.sessionId),before)
    await verifyHomes()
  })
}
