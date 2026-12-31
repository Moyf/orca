// Copy to each disposable checkout root after dependency setup, run serially, remove before gate.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
const [side,expectedTree,output]=process.argv.slice(2)
assert.equal(process.env.GITHUB_ACTIONS,'true')
assert.equal(process.env.RUNNER_OS,'Windows')
assert.equal(process.env.ORCA_BACKGROUND_LAUNCH,'1')
assert.ok(['before','after'].includes(side)&&path.isAbsolute(output))
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD^{tree}'),expectedTree)
git('diff','--quiet','HEAD','--')
const fixture='src/renderer/src/components/bots/sidebar/rows/BotRow.fixture.tsx'
const original=readFileSync(fixture)
const canonical=readFileSync(path.join(output,'paired-fixture.tsx'))
assert.ok(canonical.toString().includes('Suggestions with and without pending decisions'))
if(side==='after')assert.equal(canonical.toString(),original.toString())
assert.equal(git('hash-object','--no-filters',fixture),git('rev-parse','HEAD:'+fixture))
const extra=`
import {useState as useProbeState} from 'react'
import {BotGroupRow} from './BotGroupRow'
import {BotSidebarRow} from './BotSidebarRow'
function ProbeRows({small}) {
  const [folded,toggle]=useProbeState(true)
  const [reviews,review]=useProbeState(0)
  const [opens,open]=useProbeState(0)
  const [name,rename]=useProbeState('Keyboard probe')
  const group={id:'sample-room',name:'Sample group',hostId:'local',folder:'sample-room',folderWorkspaceId:'fw-sample-room',revision:1,createdAt:1,threads:[],formerSessionIds:[],replyMode:{kind:'all'},members:[disk,release].map(x=>({botId:x.id,sessionId:'s-'+x.id})),latest:{authorName:null,text:'Synthetic group message',at:now}}
  return <ConfirmationDialogProvider>
    <div data-probe="rows" data-opens={opens} data-reviews={reviews} className="flex flex-col rounded-lg border border-border bg-worktree-sidebar py-1 pr-1.5 text-worktree-sidebar-foreground" style={{width:280}}>
      {row(disk)}
      {row(quiet,{fold:{...fold(folded),onToggle:()=>toggle(x=>!x)}})}
      {row(triage,{isActive:true})}
      <BotGroupRow group={group} members={[disk,release]} home={makeFolderWorkspace({id:group.folderWorkspaceId,name:group.name,folderPath:'/bots/sample-room'})} isActive={false} onOpen={()=>{}} onManageMembers={()=>{}} onDelete={()=>{}}/>
      <BotSidebarRow {...(small?{compact:true}:{})} entryKey="probe" hostId="local" workspaceId="probe" avatar={<span className="size-5"/>} name={name} status={null} isUnread={false} isActive={false} onOpen={()=>open(n=>n+1)} onRename={async value=>rename(value)} age={null} line={null} hoverDetails={()=>null} menuItems={null} menuFooter={null}/>
      {row(longTriage,{asks:1,fold:{...fold(folded),onToggle:()=>toggle(x=>!x)},onReview:()=>review(n=>n+1)})}
    </div>
  </ConfirmationDialogProvider>
}
export const probeRegular = defineFixture({...botRowCases,width:280,render:()=> <ProbeRows small={false}/>})
export const probeCompact = defineFixture({...compact,width:280,render:()=> <ProbeRows small={true}/>})
`
mkdirSync(output,{recursive:true})
const save=(n,v)=>writeFileSync(path.join(output,n+'.json'),JSON.stringify(v,null,2))
const data={scenarioHash:git('hash-object','--no-filters',path.join(output,'paired-fixture.tsx')),tree:expectedTree,commit:git('rev-parse','HEAD'),modes:{}}
const start=Date.now(), events=[], pending=new Map()
const ms=()=>Date.now()-start
const classify=url=>{
 const p=new URL(url).pathname
 if(p.includes('/deps/'))return 'dependency'
 if(p.includes('component-fixture-explorer'))return 'explorer'
 if(p.includes('BotRow.fixture'))return 'bot'
 if(p.endsWith('fixtures.html'))return 'html'
 return p.endsWith('.css')?'style':'other'
}
const record=(kind,details={})=>{
 events.push({ms:ms(),stage,kind,...details})
 save(side+'-vite',{events,pending:[...pending.values()].slice(0,30)})
}
let server,browser,page,stage='setup'
try {
 writeFileSync(fixture,Buffer.concat([canonical,Buffer.from(extra)]))
 server=await createServer({configFile:'config/vite.fixtures.config.ts',clearScreen:false,logLevel:'warn',server:{host:'127.0.0.1',port:0,hmr:false,open:false}})
 stage='listen'
 record('begin')
 await server.listen()
 const origin='http://127.0.0.1:'+server.httpServer.address().port
 record('listening')
 const entry='/src/component-fixtures/component-fixture-explorer.tsx'
 const warm=async p=>{
  const url=new URL(p,origin)
  assert.equal(url.origin,origin)
  const kind=classify(url)
  const began=ms()
  const res=await fetch(url,{headers:{Accept:p.startsWith('/fixtures.html')?'text/html':'*/*'},signal:AbortSignal.timeout(30000),redirect:'error'})
  const body=await res.text()
  record('http',{kind,status:res.status,duration:ms()-began,bytes:body.length})
  assert.equal(res.status,200)
  assert.ok(body.length>0)
  return body
 }
 stage='vite html'
 assert.ok((await warm('/fixtures.html?worker=1')).includes(entry))
 stage='vite entry'
 const code=await warm(entry)
 stage='vite dependency crawl'
 const client=server.environments.client
 const idle=client.waitForRequestsIdle?.bind(client)??server.waitForRequestsIdle?.bind(server)
 if(idle){
  let timer
  try {
   await Promise.race([idle(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Vite crawl timeout')),60000)})])
  } finally {clearTimeout(timer)}
 }
 const deps=[...new Set([...code.matchAll(/["'](\/[^"'\s]*\/deps\/[^"'\s]+)["']/g)].map(m=>m[1]))]
 record('crawl',{idleApi:!!idle,dependencies:deps.length})
 for(const dep of deps)await warm(dep)
 stage='vite styles'
 await warm('/src/assets/main.css')
 record('prepared')
 stage='browser'
 browser=await chromium.launch({headless:true,channel:'msedge'})
 for(const mode of ['Regular','Compact']){
  stage=mode+' render'
  page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1,locale:'en-US'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  const counts={requests:0,completed:0,failed:0,warning:0,error:0}
  page.on('request',req=>{counts.requests++;pending.set(req,{kind:classify(req.url()),start:ms(),type:req.resourceType()})})
  page.on('requestfinished',req=>{counts.completed++;pending.delete(req)})
  page.on('requestfailed',req=>{
   counts.failed++
   if(counts.failed<=10)record('requestfailed',{kind:classify(req.url()),error:req.failure()?.errorText?.match(/ERR_[A-Z_]+/)?.[0]})
   pending.delete(req)
  })
  page.on('response',res=>{
   if(res.status()>=400||res.request().isNavigationRequest())record('response',{kind:classify(res.url()),status:res.status()})
  })
  page.on('console',msg=>{
   const level=msg.type()
   if((level==='warning'||level==='error')&&++counts[level]<=8)record('console',{level,code:msg.text().match(/ERR_[A-Z_]+|SyntaxError|TypeError|ReferenceError|Outdated Optimize Dep/)?.[0]})
  })
  page.on('pageerror',err=>record('pageerror',{name:err.name}))
  page.on('domcontentloaded',()=>record('dom',{...counts}))
  page.on('load',()=>record('load',{...counts}))
  stage=mode+' navigation'
  record('goto')
  const response=await page.goto(origin+'/fixtures.html?worker=1',{timeout:30000,waitUntil:'load'})
  assert.equal(response?.status(),200)
  record('navigated',{...counts})
  stage=mode+' host'
  await page.waitForFunction(()=>Boolean(window.__orcaComponentFixtureHost),undefined,{timeout:60000})
  record('host-ready',{...counts})
  stage=mode+' render'
  await page.evaluate(m=>window.__orcaComponentFixtureHost.render('bots/sidebar/rows/BotRow:probe'+m,'light'),mode)
  await page.waitForFunction(()=>['ready','error'].includes(document.documentElement.dataset.fixtureState),undefined,{timeout:60000})
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.fixtureState),'ready')
  const block=page.locator('[data-probe="rows"]')
  const rows=block.locator('[data-worktree-card-surface="true"]')
  const title='[data-worktree-title-inline-rename]'
  const bulb=rows.nth(2).locator('[role="img"]').filter({hasText:/^2$/})
  const mixed=rows.nth(5)
  const two=mixed.locator('[role="img"]').filter({hasText:/^2$/})
  const review=mixed.locator('button:not([aria-expanded])').filter({hasText:/1/})
  const arrow=mixed.locator('button[aria-expanded]')
  await two.waitFor({state:'visible'})
  await review.waitFor({state:'visible'})
  await bulb.waitFor({state:'visible'})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  stage=mode+' geometry'
  assert.equal(await rows.count(),6)
  const sample=async()=>block.evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}
    const root=rect(el)
    const boxes=Array.from(el.querySelectorAll('[data-worktree-card-surface="true"]'),r=>{
      const t=r.querySelector('[data-worktree-title-inline-rename]')
      return {...rect(r),min:getComputedStyle(r).minHeight,title:rect(t),reserve:r.classList.contains('min-h-12')}
    })
    return {rootPx:parseFloat(getComputedStyle(document.documentElement).fontSize),dpr:devicePixelRatio,zoom:visualViewport.scale,width:root.w,boxes,gaps:boxes.slice(1).map((b,i)=>b.y-boxes[i].y-boxes[i].h),pitch:boxes[1].y-boxes[0].y}
  })
  const g=await sample()
  const badge=await bulb.boundingBox()
  data.modes[mode]={...g,badge,errors}
  save(side,data)
  const shot=n=>block.screenshot({path:path.join(output,side+'-'+mode+'-'+n+'.png')})
  await shot('rows')
  assert.equal(g.width,280);assert.equal(g.dpr,1);assert.equal(g.zoom,1)
  assert.ok(g.rootPx>0&&g.gaps.every(n=>n>=0))
  const [idle,quiet,suggestion,group]=g.boxes
  for(const r of g.boxes)assert.ok(r.title.h>0&&r.title.y>=r.y-0.5&&r.title.y+r.title.h<=r.y+r.h+0.5)
  const inline=side==='after'&&mode==='Compact'
  assert.equal(await rows.nth(2).getAttribute('data-worktree-card-active'),'primary')
  assert.equal(await rows.first().locator('svg.lucide-lightbulb').count(),0)
  assert.ok(await bulb.getAttribute('aria-label'))
  assert.ok(badge.width>0&&badge.height>0&&badge.x+badge.width<=suggestion.x+suggestion.w+0.5)
  assert.ok(group.reserve&&group.h>=parseFloat(group.min))
  for(const i of [0,1,2,5])assert.equal(g.boxes[i].reserve,mode==='Regular')
  if(mode==='Compact') assert.deepEqual(g.boxes.map(r=>r.h),[32,32,inline?32:48,48,32,inline?32:48])
  if(!inline)assert.ok(badge.y>=suggestion.title.y+suggestion.title.h-0.5)
  if(side==='after'){
    const prior=JSON.parse(readFileSync(path.join(output,'before.json'),'utf8'))
    assert.equal(prior.scenarioHash,data.scenarioHash)
    const pre=prior.modes[mode]
    for(const key of ['width','dpr','zoom','rootPx','gaps'])assert.deepEqual(g[key],pre[key])
    assert.equal(group.h,pre.boxes[3].h)
    assert.equal(badge.height,pre.badge.height)
    assert.equal(badge.width,pre.badge.width)
    if(mode==='Regular')assert.deepEqual(g.boxes.map(r=>r.h),pre.boxes.map(r=>r.h))
    else assert.equal(g.pitch,pre.pitch)
  }
  stage=mode+' badges'
  const checkInline=async(label)=>{
    const x=await sample()
    const counts=[await bulb.boundingBox(),await two.boundingBox()]
    const action=await review.boundingBox()
    const control=await arrow.boundingBox()
    data.modes[mode][label]={counts,action,control,boxes:x.boxes}
    save(side,data)
    await shot(label)
    assert.deepEqual(x.boxes.map(r=>r.h),g.boxes.map(r=>r.h))
    if(!inline)return
    for(const [j,i] of [2,5].entries()){
      const c=counts[j],r=x.boxes[i]
      assert.ok(c.width>0&&c.height>0&&c.x>=r.title.x+r.title.w-0.5&&c.x+c.width<=r.x+r.w)
      assert.ok(Math.abs(c.y+c.height/2-r.y-r.h/2)<1)
      assert.ok(await [bulb,two][j].evaluate(el=>{
        const r=el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&getComputedStyle(el).visibility==='visible'
      }))
    }
    assert.ok(action.x>=counts[1].x+counts[1].width&&action.x+action.width<=x.boxes[5].x+x.boxes[5].w)
    assert.ok(control.x+control.width<=counts[1].x)
  }
  await checkInline('idle-counts')
  await rows.nth(2).hover()
  await checkInline('active-hover')
  await mixed.hover()
  await checkInline('long-hover')
  if(inline){
    await review.click()
    assert.equal(await block.getAttribute('data-reviews'),'1')
    await arrow.click()
    await page.waitForFunction(()=>document.querySelectorAll('[data-probe="rows"] [data-worktree-card-surface="true"]')[5].getAttribute('aria-expanded')==='true')
    await checkInline('mixed-open')
    await arrow.click()
    await page.waitForFunction(()=>document.querySelectorAll('[data-probe="rows"] [data-worktree-card-surface="true"]')[5].getAttribute('aria-expanded')==='false')
  }
  stage=mode+' fold'
  const foldRow=rows.nth(1)
  const toggle=foldRow.locator('button[aria-expanded]')
  await foldRow.hover()
  for(const value of ['true','false']){
    await toggle.click()
    await page.waitForFunction(v=>document.querySelectorAll('[data-probe="rows"] [data-worktree-card-surface="true"]')[1].getAttribute('aria-expanded')===v,value)
    assert.equal(await toggle.getAttribute('aria-expanded'),value)
    if(value==='true')await shot('expanded')
  }
  stage=mode+' keyboard'
  await page.mouse.move(1200,800)
  const botTitle=rows.first().locator(title)
  await botTitle.focus()
  assert.ok(await botTitle.evaluate(el=>document.activeElement===el))
  await botTitle.dblclick()
  const botInput=rows.first().locator('input')
  await botInput.fill('Cancel this edit')
  await shot('bot-edit')
  await botInput.press('Escape')
  await botInput.waitFor({state:'hidden'})
  assert.ok((await botTitle.innerText()).includes('Disk Space'))
  const keyRow=rows.nth(4)
  const keyTitle=keyRow.locator(title)
  await keyTitle.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await page.waitForFunction(()=>document.querySelector('[data-probe="rows"]').dataset.opens==='2')
  stage=mode+' rename'
  const input=keyRow.locator('input')
  for(const [key,label] of [['Escape','Keyboard probe'],['Enter','Saved probe']]){
    await keyTitle.dblclick()
    await input.fill('Saved probe')
    await shot('rename-'+key)
    await input.press(key)
    await input.waitFor({state:'hidden'})
    assert.ok((await keyTitle.innerText()).includes(label))
  }
  assert.deepEqual(errors,[])
  data.modes[mode].interaction='passed'
  save(side,data)
  record('passed',{...counts})
  await page.close()
 }
 assert.equal(data.modes.Regular.rootPx,data.modes.Compact.rootPx)
 assert.equal(data.modes.Regular.boxes[3].h,data.modes.Compact.boxes[3].h)
} catch(e){
 record('failure',{name:e.name,code:e.code})
 save(side+'-failure',{stage,name:e.name,code:e.code})
 await page?.screenshot({path:path.join(output,side+'-failure.png')}).catch(()=>{})
 throw e
} finally {
 writeFileSync(fixture,original)
 await browser?.close()
 await server?.close()
 git('diff','--quiet','HEAD','--')
 assert.equal(git('write-tree'),expectedTree)
}
