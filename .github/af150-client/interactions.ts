import assert from 'node:assert/strict'
import { expect } from '@stablyai/playwright-test'
import { botsChangeScopeOf } from '../../mobile/src/worktree/execution-hosts/host-worktree-refresh'
import { hostBotSidebarFolderFacts } from '../../mobile/src/bots/host-bot-listing'

export async function interactions({app,page,ready,visible,rpc,check,stage,key,chatPaneKey}){
  const local=(method,params={})=>rpc(page,method,params)
  const create=async name=>(await local('bots.create',{name,agent:'claude',takingOver:true})).bot
  const folder=async name=>(await local('bots.folders.create',{name})).folder.id
  const listing=async()=>(await local('bots.folders.list')).botSidebarFolders
  const entry=id=>'[data-bot-sidebar-entry="local/'+id+'"]'
  const group=id=>'[data-bot-folder="'+id+'"]'
  const toggle=id=>group(id)+' button[aria-expanded]'
  const left=await folder('AF West')
  const right=await folder('AF East')
  await check('mobile refresh scope and local-only folder projection from actual desktop event',async()=>{
    await page.evaluate(()=>{
      window.afChanged=[]
      window.addEventListener('orca:bots-changed',event=>{
        if(event.detail.hostId==='local' && event.detail.scope?.kinds?.includes('bot'))
          window.afChanged.push(event.detail.scope)
      })
    })
    await local('bots.folders.rename',{folderId:right,name:'AF Eastern'})
    await page.waitForFunction(()=>window.afChanged.length>0,null,{polling:100})
    const scope=await page.evaluate(()=>window.afChanged.at(-1))
    assert.equal(botsChangeScopeOf({type:'botsChanged',...scope}),'host')
    const state=(await local('bots.list')).botSidebarFolders
    assert.equal(state.folders.find(f=>f.id===right).name,'AF Eastern')
    assert.deepEqual(hostBotSidebarFolderFacts('local',state),{botSidebarFolders:state})
    assert.deepEqual(hostBotSidebarFolderFacts('peer',state),{})
  })
  await check('pointer drag and persisted manual folder order',async()=>{
    const source=await visible(page,toggle(left))
    const target=await visible(page,toggle(right))
    const a=await source.boundingBox(), b=await target.boundingBox()
    assert.ok(a && b)
    const x=a.x+a.width/2,y=a.y+a.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    try {
      await page.mouse.move(x+12,y,{steps:6})
      await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:16})
      await expect(page.locator(group(right))).toHaveAttribute('data-bot-folder-drop','inside')
    }finally{await page.mouse.up()}
    await page.waitForFunction(({key,right})=>JSON.parse(localStorage.getItem(key)).folders[0].id===right,{key,right},{polling:100})
    assert.deepEqual((await listing()).folders.map(f=>f.id),[right,left])
    await expect(page.locator('[data-bot-folder]').first()).toHaveAttribute('data-bot-folder',right)
  })
  stage('create local bots without starting a model turn')
  const a=await create('Aster Oak')
  const b=await create('Cedar Elm')
  await check('compact row, search and keyboard result navigation',async()=>{
    const row=await visible(page,entry(a.id))
    await expect(row).toContainText(a.name)
    await expect(row.locator('.size-5.rounded').first()).toBeVisible()
    const button=await visible(page,'[data-bot-sidebar-search-toggle]')
    await button.click()
    try {
      const input=await visible(page,'[data-bot-sidebar-search] input[type=search]')
      await input.fill(a.name)
      const result=await visible(page,'[data-bot-search-result="local/'+a.id+'"]')
      await expect(result).toContainText(a.name)
      await expect(page.locator('[data-bot-search-result]')).toHaveCount(1)
      await input.press('ArrowDown')
      await expect(result).toBeFocused()
    }finally{await page.keyboard.press('Escape')}
    await expect(button).toHaveAttribute('aria-expanded','false')
  })
  let parent,child
  await check('real group nesting and keyboard fold',async()=>{
    const make=async name=>(await local('bots.groups.create',{name,botIds:[a.id,b.id]})).group
    parent=await make('AF Assembly')
    child=await make('AF Branch')
    await local('bots.groups.move',{groupKey:child.id,parentKey:parent.id})
    await local('bots.folders.place',{entryKey:parent.id,folderId:left})
    assert.equal((await listing()).groupParents['local/'+child.id],'local/'+parent.id)
    await visible(page,entry(child.id))
    const fold=await visible(page,entry(parent.id)+' button[aria-expanded]')
    await expect(fold).toHaveAttribute('aria-expanded','true')
    await fold.press('Enter')
    await expect(fold).toHaveAttribute('aria-expanded','false')
    await expect(page.locator(entry(child.id))).toHaveCount(0)
    await fold.press('Space')
    await visible(page,entry(child.id))
  })
  await check('folded decision routes to matching group room (synthetic blocked status)',async()=>{
    assert.ok(parent && child)
    const {groups}=await local('bots.groups.list')
    const room=groups.find(g=>g.id===child.id)
    const paneKey=chatPaneKey(room.members[0].sessionId)
    const button=await visible(page,toggle(left))
    if(await button.getAttribute('aria-expanded')==='true')await button.click()
    await expect(button).toHaveAttribute('aria-expanded','false')
    await page.evaluate(paneKey=>{
      const now=Date.now()
      const item={paneKey,state:'blocked',prompt:'AF synthetic decision',agentType:'claude',updatedAt:now,stateStartedAt:now,stateHistory:[]}
      const store=window.__store
      store.setState({agentStatusByPaneKey:store.getState().agentStatusByPaneKey.replace([[paneKey,item]])})
    },paneKey)
    const badge=page.locator(group(left)).getByRole('button',{name:'1 needs you',exact:true})
    await expect(badge).toBeVisible({timeout:15000})
    await badge.click()
    await page.waitForFunction(id=>{
      const s=window.__store.getState()
      const key=s.activeWorkspaceKey??s.activeWorktreeId
      const active=s.groupsByWorktree[key]?.find(g=>g.id===s.activeGroupIdByWorktree[key])?.activeTabId
      return s.activeView==='terminal' && s.unifiedTabsByWorktree[key]?.some(t=>t.id===active && t.contentType==='room' && t.entityId===id)
    },child.id,{polling:100,timeout:20000})
    await expect(page.getByText(child.name,{exact:true}).first()).toBeVisible()
  })
  await check('second actual bot window writes through main, reads back main edit',async()=>{
    const claimed=await local('window.claim',{item:{kind:'bot',hostId:'local',homeWorkspaceKey:'folder:'+b.folderWorkspaceId,botId:b.id},target:'new-window',cause:'user',select:true})
    assert.ok(claimed.ok && claimed.windowKey)
    let other
    await expect.poll(async()=>{
      for(const w of app.windows()){
        if(w!==page && await w.evaluate(()=>window.api?.ownership?.windowKey).catch(()=>null)===claimed.windowKey){other=w;return true}
      }
      return false
    },{timeout:45000}).toBe(true)
    await ready(other)
    const made=(await rpc(other,'bots.folders.create',{name:'AF Secondary'})).folder
    await expect(await visible(page,toggle(made.id))).toContainText('AF Secondary')
    await local('bots.folders.rename',{folderId:made.id,name:'AF Primary Edit'})
    const fromOther=(await rpc(other,'bots.folders.list')).botSidebarFolders
    assert.equal(fromOther.folders.find(f=>f.id===made.id).name,'AF Primary Edit')
    await other.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)).folders.some(f=>f.id===id && f.name==='AF Primary Edit'),{key,id:made.id},{polling:100})
    await rpc(other,'bots.folders.delete',{folderId:made.id})
    await expect(page.locator(group(made.id))).toHaveCount(0)
  })
  await check('deleting folder preserves real groups and bot session identities',async()=>{
    assert.ok(parent && child)
    const before=(await local('bots.groups.list')).groups.find(g=>g.id===child.id).members.map(m=>m.sessionId)
    assert.ok(before.length===2 && before.every(Boolean))
    assert.equal((await listing()).placements['local/'+parent.id],left)
    await local('bots.folders.delete',{folderId:left})
    assert.ok(!(await listing()).folders.some(f=>f.id===left))
    assert.equal((await listing()).groupParents['local/'+child.id],'local/'+parent.id)
    const groups=(await local('bots.groups.list')).groups
    assert.ok(groups.some(g=>g.id===parent.id))
    assert.deepEqual(groups.find(g=>g.id===child.id).members.map(m=>m.sessionId),before)
    const bots=(await local('bots.list')).bots
    for(const original of [a,b]){
      assert.ok(original.chatSessionId)
      assert.equal(bots.find(bot=>bot.id===original.id).chatSessionId,original.chatSessionId)
    }
  })
}
