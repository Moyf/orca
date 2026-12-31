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
const scene=/  \[\n    'Row spacing before a two-line suggestion',[\s\S]*?\n  \],\n/
assert.ok(scene.test(canonical.toString()))
assert.equal(side==='before'?canonical.toString().replace(scene,''):canonical.toString(),original.toString())
assert.equal(git('hash-object','--no-filters',fixture),git('rev-parse','HEAD:'+fixture))
const extra=`
import {useState as useProbeState} from 'react'
import {BotGroupRow} from './BotGroupRow'
import {BotSidebarRow} from './BotSidebarRow'
function ProbeRows({small}) {
  const [folded,toggle]=useProbeState(true)
  const [opens,open]=useProbeState(0)
  const [name,rename]=useProbeState('Keyboard probe')
  const group={id:'sample-room',name:'Sample group',hostId:'local',folder:'sample-room',folderWorkspaceId:'fw-sample-room',revision:1,createdAt:1,threads:[],formerSessionIds:[],replyMode:{kind:'all'},members:[disk,release].map(x=>({botId:x.id,sessionId:'s-'+x.id})),latest:{authorName:null,text:'Synthetic group message',at:now}}
  return <ConfirmationDialogProvider>
    <div data-probe="rows" data-opens={opens} className="flex flex-col rounded-lg border border-border bg-worktree-sidebar py-1 pr-1.5 text-worktree-sidebar-foreground" style={{width:280}}>
      {row(disk)}
      {row(quiet,{fold:{...fold(folded),onToggle:()=>toggle(x=>!x)}})}
      {row(release)}
      <BotGroupRow group={group} members={[disk,release]} home={makeFolderWorkspace({id:group.folderWorkspaceId,name:group.name,folderPath:'/bots/sample-room'})} isActive={false} onOpen={()=>{}} onManageMembers={()=>{}} onDelete={()=>{}}/>
      <BotSidebarRow {...(small?{compact:true}:{})} entryKey="probe" hostId="local" workspaceId="probe" avatar={<span className="size-5"/>} name={name} status={null} isUnread={false} isActive={false} onOpen={()=>open(n=>n+1)} onRename={async value=>rename(value)} age={null} line={null} hoverDetails={()=>null} menuItems={null} menuFooter={null}/>
    </div>
  </ConfirmationDialogProvider>
}
export const probeRegular = defineFixture({...botRowCases,width:280,render:()=> <ProbeRows small={false}/>})
export const probeCompact = defineFixture({...compact,width:280,render:()=> <ProbeRows small={true}/>})
`
mkdirSync(output,{recursive:true})
const save=(n,v)=>writeFileSync(path.join(output,n+'.json'),JSON.stringify(v,null,2))
const data={scenarioHash:git('hash-object','--no-filters',path.join(output,'paired-fixture.tsx')),tree:expectedTree,commit:git('rev-parse','HEAD'),modes:{}}
let server,browser,page,stage='setup'
try {
 writeFileSync(fixture,Buffer.concat([canonical,Buffer.from(extra)]))
 server=await createServer({configFile:'config/vite.fixtures.config.ts',clearScreen:false,logLevel:'warn',server:{host:'127.0.0.1',port:0,hmr:false,open:false}})
 await server.listen()
 browser=await chromium.launch({headless:true,channel:'msedge'})
 for(const mode of ['Regular','Compact']){
  stage=mode+' render'
  page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1,locale:'en-US'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/fixtures.html?worker=1')
  await page.waitForFunction(()=>Boolean(window.__orcaComponentFixtureHost),undefined,{timeout:60000})
  await page.evaluate(m=>window.__orcaComponentFixtureHost.render('bots/sidebar/rows/BotRow:probe'+m,'light'),mode)
  await page.waitForFunction(()=>['ready','error'].includes(document.documentElement.dataset.fixtureState),undefined,{timeout:60000})
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.fixtureState),'ready')
  const block=page.locator('[data-probe="rows"]')
  const rows=block.locator('[data-worktree-card-surface="true"]')
  const title='[data-worktree-title-inline-rename]'
  const bulb=rows.nth(2).locator('[role="img"]').filter({hasText:/^3$/})
  await bulb.waitFor({state:'visible'})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  stage=mode+' geometry'
  assert.equal(await rows.count(),5)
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
  assert.ok(badge.width>0&&badge.height>0&&badge.y>=suggestion.title.y+suggestion.title.h-0.5&&badge.y+badge.height<=suggestion.y+suggestion.h+0.5&&badge.x+badge.width<=suggestion.x+suggestion.w+0.5)
  assert.ok(group.reserve&&group.h>=parseFloat(group.min))
  for(const r of [idle,quiet,suggestion])assert.equal(r.reserve,side==='before'||mode==='Regular')
  if(side==='after'){
    const prior=JSON.parse(readFileSync(path.join(output,'before.json'),'utf8'))
    assert.equal(prior.scenarioHash,data.scenarioHash)
    const pre=prior.modes[mode]
    for(const key of ['width','dpr','zoom','rootPx','gaps'])assert.deepEqual(g[key],pre[key])
    assert.equal(group.h,pre.boxes[3].h)
    assert.equal(badge.height,pre.badge.height)
    assert.equal(badge.width,pre.badge.width)
    if(mode==='Regular')assert.deepEqual(g.boxes.map(r=>r.h),pre.boxes.map(r=>r.h))
    else assert.ok(idle.h<pre.boxes[0].h&&quiet.h<pre.boxes[1].h&&g.pitch<pre.pitch&&suggestion.h>idle.h)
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
  await page.close()
 }
 assert.equal(data.modes.Regular.rootPx,data.modes.Compact.rootPx)
 assert.equal(data.modes.Regular.boxes[3].h,data.modes.Compact.boxes[3].h)
} catch(e){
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
