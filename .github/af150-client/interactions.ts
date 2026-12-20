import assert from 'node:assert/strict'
import { expect } from '@stablyai/playwright-test'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { retainHostEventRouter } from '../../mobile/src/query/host-event-router'
import { listingOptions } from '../../mobile/src/bots/host-bot-listing-query'
import { hostBotSidebarFolderFacts } from '../../mobile/src/bots/host-bot-listing'
import { buildMobileBotEntryRows } from '../../mobile/src/bots/host-bot-folder-rows'

const remote='runtime:office', key='runtime:office/qa'
const paired='paired'
function project(local,relay,expected){
  const folderState=local.botSidebarFolders
  const common={folderState,folderFolds:{},hierarchy:true,pairedHostId:paired}
  const empty=buildMobileBotEntryRows({...common,arranged:[],listings:[local]})
  assert.deepEqual(empty.flatMap(row=>row.items),[])
  const arranged=[{hostKey:key,entry:{kind:'bot',id:'qa'},items:[{row:{worktreeId:'relay-home'},view:{}}]}]
  const units=buildMobileBotEntryRows({...common,arranged,listings:[local,relay]})
  const folders=units.filter(u=>u.kind==='folder').map(u=>{
    const f=u.items[0].view.botFolder
    return [f.name,u.depth,f.memberCount]
  })
  assert.deepEqual(folders,expected)
  assert.deepEqual(units.filter(u=>u.kind==='entry').map(u=>[u.key,u.depth,u.parentKeys]),[[key,0,[]]])
}
export async function interactions({app,page,rpc,stage}){
  const call=(method,params={})=>rpc(page,method,params)
  const main=await app.browserWindow(page)
  const sender=await main.evaluate(w=>w.webContents.id)
  await app.evaluate(({ipcMain})=>{
    globalThis.afSenders=[]
    ipcMain.on('bots:foldersChanged',e=>globalThis.afSenders.push(e.sender.id))
  })
  const sent=()=>app.evaluate(()=>globalThis.afSenders)
  await page.evaluate(async()=>{
    window.afStream=[]
    window.afBridge=[]
    window.afWindow=[]
    window.api.botChanges.onChanged(s=>window.afBridge.push(s?.kinds))
    window.addEventListener('orca:bots-changed',e=>window.afWindow.push([e.detail.hostId,e.detail.scope?.kinds]))
    window.afHandle=await window.api.runtime.subscribe({method:'runtime.clientEvents.subscribe',params:{}},r=>{
      if(!r.ok){window.afError=r.error?.code??'subscribe failed';return}
      if(r.result.type==='ready')window.afReady={type:'ready',subscriptionId:r.result.subscriptionId}
      if(r.result.type==='botsChanged')window.afStream.push(r.result)
    })
  })
  await page.waitForFunction(()=>window.afReady||window.afError,null,{polling:100,timeout:12000})
  assert.equal(await page.evaluate(()=>window.afError??null),null)
  const events=()=>page.evaluate(()=>({bridge:window.afBridge,desktop:window.afWindow,stream:window.afStream}))
  const reset=async()=>{
    await page.evaluate(()=>{window.afStream=[];window.afBridge=[];window.afWindow=[]})
    await app.evaluate(()=>{globalThis.afSenders=[]})
  }
  const quiet=async()=>{
    await page.waitForTimeout(1100)
    assert.deepEqual(await events(),{bridge:[],desktop:[],stream:[]})
  }
  await reset()
  await app.evaluate(({ipcMain},id)=>{
    for(const sender of [{id:-1,isDestroyed:()=>false},{id,isDestroyed:()=>true}]){
      if(!ipcMain.emit('bots:foldersChanged',{sender}))throw Error('missing IPC listener')
    }
  },sender)
  await quiet()
  assert.deepEqual(await sent(),[-1,sender])
  stage('PASS unregistered and destroyed synthetic senders through actual registry')
  let deliver
  const client={getState:()=>'connected',getGeneration:()=>1,getLastConnectedAt:()=>1,
    onStateChange:()=>()=>{},subscribe:(method,params,cb)=>{
      assert.equal(method,'runtime.clientEvents.subscribe')
      deliver=cb
      return ()=>{}
    }}
  const cache=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}})
  const router=retainHostEventRouter(cache,paired,client)
  deliver(await page.evaluate(()=>window.afReady))
  assert.ok(router.handle.isReady())
  const reads={local:0,[remote]:0,other:0}
  const invalid=[]
  cache.getQueryCache().subscribe(e=>{
    if(e.type==='updated' && e.action.type==='invalidate')invalid.push([e.query.queryKey[1],e.query.queryKey[3].exec])
  })
  const stops=[]
  const watch=async(hostId,pair=paired)=>{
    const read=async()=>{
      reads[pair===paired?hostId:'other']++
      if(pair!==paired||hostId===remote)return {kind:'listed',hostId,bots:[{id:'qa'}],groups:[]}
      const result=await call('bots.list')
      assert.ok(result.botSidebarFolders)
      return {kind:'listed',hostId,bots:result.bots,groups:[],...hostBotSidebarFolderFacts(hostId,result.botSidebarFolders)}
    }
    const options=listingOptions(client,pair,{client,hostId,read},true)
    await cache.fetchQuery(options)
    const observer=new QueryObserver(cache,options)
    stops.push(observer.subscribe(()=>{}))
    return ()=>observer.getCurrentResult().data.listing
  }
  try{
    const local=await watch('local')
    const relay=await watch(remote)
    await watch('local','other-pair')
    assert.equal(local().bots.length,0)
    assert.deepEqual(reads,{local:1,[remote]:1,other:1})
    const mutate=async(op,params,expected)=>{
      await reset()
      const result=await call('bots.folders.'+op,params)
      await page.waitForFunction(()=>window.afBridge.length && window.afWindow.length && window.afStream.length,null,{timeout:12000,polling:100})
      await page.waitForTimeout(750)
      assert.deepEqual(await sent(),[sender])
      const seen=await events()
      assert.deepEqual(seen.bridge,[['bot']])
      assert.deepEqual(seen.desktop,[['local',['bot']]])
      assert.equal(seen.stream.length,1)
      assert.deepEqual(seen.stream[0].kinds,['bot'])
      const previous=reads.local
      invalid.length=0
      deliver(seen.stream[0])
      assert.deepEqual(invalid,[[paired,'local']])
      await expect.poll(()=>local().botSidebarFolders,{timeout:12000}).toEqual(result.botSidebarFolders)
      assert.deepEqual(reads,{local:previous+1,[remote]:1,other:1})
      if(expected)project(local(),relay(),expected)
      stage('PASS '+op+' desktop + client stream, local-only invalidation and refetch')
      return result
    }
    const root=(await mutate('create',{name:'West'},[['West',0,0]])).folder.id
    const nested=(await mutate('create',{name:'Child',parentId:root},[['West',0,0],['Child',1,0]])).folder.id
    await mutate('place',{entryKey:key,folderId:nested},[['West',0,0],['Child',1,0]])
    assert.equal(local().botSidebarFolders.placements[key],nested)
    await mutate('rename',{folderId:root,name:'Renamed'},[['Renamed',0,0],['Child',1,0]])
    await reset()
    const storageKey='orca.botSidebarFolders.v1'
    const prior=await page.evaluate(k=>{
      window.afSet=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key===k){window.afFailed=true;throw new DOMException('AF synthetic quota','QuotaExceededError')}
        return window.afSet.call(this,key,value)
      }
      return localStorage.getItem(k)
    },storageKey)
    try{
      const reply=await page.evaluate(folderId=>window.api.runtime.call({method:'bots.folders.rename',params:{folderId,name:'Denied'}}),root)
      assert.equal(reply.ok,false)
      assert.equal(await page.evaluate(()=>window.afFailed),true)
    }finally{await page.evaluate(()=>{Storage.prototype.setItem=window.afSet})}
    await quiet()
    assert.deepEqual(await sent(),[])
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),storageKey),prior)
    stage('PASS quota failure leaves data intact without notification')
    await mutate('move',{folderId:nested,parentId:null},[['Renamed',0,0],['Child',0,0]])
    await mutate('delete',{folderId:nested},[['Renamed',0,0]])
    await mutate('delete',{folderId:root},[])
    await call('bots.create',{name:'Home',agent:'claude',takingOver:true})
    await page.waitForTimeout(1500)
    assert.equal((await call('bots.list')).bots.length,1)
    await reset()
    await quiet()
    await mutate('create',{name:'With local bot'},null)
    assert.equal(local().bots.length,1)
    stage('PASS populated host emits once')
  }finally{
    stops.forEach(stop=>stop())
    router.release()
    cache.clear()
    await page.evaluate(()=>window.afHandle.unsubscribe())
  }
}
