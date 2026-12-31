set -euo pipefail
dest=src/renderer/src/components/native-chat/pane/actions/Chat295.fixture.tsx
menu=src/renderer/src/components/tab-bar/browser-tabs/JointBrowser.tsx
for f in "$dest" "$menu" fixture-main.cjs fixture-run.mjs menu.png failure.png diagnostic.png browser.png; do test ! -e "$f"; done
cleanup(){
  for f in menu.png failure.png diagnostic.png browser.png; do if test -f "$f"; then mv "$f" "$PAIR_DIR/"; fi; done
  rm -f "$dest" "$menu" fixture-main.cjs fixture-run.mjs
}
trap cleanup EXIT
cat > "$menu" <<'BROWSER'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { FLOATING_TERMINAL_WORKTREE_ID } from '#shared/workspace/identity/floating-workspace-id'
import type { BrowserWorkspace } from '#shared/browser/workspaces/browser-workspace-types'
import { BrowserTabContextMenu } from './BrowserTabContextMenu'

const noop = (): void => {}

const tab: BrowserWorkspace = {
  id: 'browser-ws-1',
  worktreeId: 'repo-1::/tmp/wt',
  activePageId: 'browser-page-1',
  pageIds: ['browser-page-1'],
  url: 'https://example.org/browser?joint=1#page',
  title: 'stablyai/orca',
  loading: false,
  faviconUrl: null,
  canGoBack: false,
  canGoForward: false,
  loadError: null,
  createdAt: 0
}

export function MenuFixture({ floatingTab, blankUrl }: { floatingTab?: boolean; blankUrl?: boolean }) {
  return (
    <div className="relative h-[460px] overflow-hidden bg-background">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button type="button">Browser tab</button>
        </ContextMenuTrigger>
        <BrowserTabContextMenu
          tab={
            floatingTab
              ? { ...tab, worktreeId: FLOATING_TERMINAL_WORKTREE_ID }
              : blankUrl
                ? { ...tab, url: 'about:blank' }
                : tab
          }
          unifiedTabId="unified-1"
          groupId="group-1"
          isPinned={false}
          tabCount={3}
          showAudioControl={false}
          audioMuted={false}
          toggleAudioMutedLabel=""
          onToggleAudioMuted={noop}
          onDuplicate={noop}
          onTogglePin={noop}
          onClose={noop}
          onCloseOthers={noop}
          onOpenExternally={noop}
        />
      </ContextMenu>
    </div>
  )
}


BROWSER
node config/scripts/electron-installation/platform-layout/install-electron-package-binary.mjs
cat > src/renderer/src/components/native-chat/pane/actions/Chat295.fixture.tsx <<'ORCAEOF'
import {getWindowOwnershipSnapshot,setWindowOwnershipSnapshot} from '@/lib/workspace/ownership/window-ownership-client'
import {isFloatingTerminalOwnedByThisWindow} from '@/lib/workspace/ownership/window-ownership-index'
import {workspaceIdentityOf} from '#shared/window-ownership/window-claims'
import {MenuFixture} from '@/components/tab-bar/browser-tabs/JointBrowser'
import {drawTabsFromMain} from '@/store/slices/tabs/tabs-drawn-from-main.test-fixture'
import {layoutApplyTestTransport as transport,runtimeLayoutClientWithTestFrames} from '@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture'
import {useState} from 'react'
import {defineFixture} from '@/component-fixtures/component-fixture'
import {useAppStore} from '@/store'
import {makeWorktree} from '@/store/slices/worktrees/worktree.test-fixture'
import {makeStructuredChatTab,makeTabGroup} from '@/store/slices/tabs/tab-group.test-fixture'
import {registerHttpLinkStoreAccessor} from '@/lib/browser/navigation/http-link-routing'
import {FLOATING_TERMINAL_WORKTREE_ID as floating} from '#shared/workspace/identity/floating-workspace-id'
import {DropdownMenu,DropdownMenuContent,DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {readNativeChatContextMenuTarget} from './native-chat-context-menu-target'
import {NativeChatContextMenuTargetItems} from './NativeChatContextMenuItems'
import {Toaster} from '@/components/ui/sonner'
const id='repo-1::/tmp/wt'
const linkContext={worktreeId:id,worktreePath:'/tmp/wt',runtimeEnvironmentId:null,sourceTabId:'source'}
const get=useAppStore.getState
function Message(){
  const [target,setTarget]=useState(null)
  return <div data-native-chat-message-id="m" data-native-chat-message-author="agent">
    <Toaster closeButton toastOptions={{className:'font-sans text-sm'}}/>
    <DropdownMenu open={!!target} onOpenChange={v=>{if(!v)setTarget(null)}}>
      <DropdownMenuTrigger asChild><a href="https://example.org/chat?q=1#part" onContextMenu={e=>{
        e.preventDefault()
        setTarget(readNativeChatContextMenuTarget(e.target,{root:null,composer:null,messageList:{messageCopyText:()=> 'Sample message'},linkContext}))
      }}>Synthetic chat link</a></DropdownMenuTrigger>
      <DropdownMenuContent>{target && <NativeChatContextMenuTargetItems target={target} onQuote={()=>{}} rewind={undefined}/>}</DropdownMenuContent>
    </DropdownMenu>
  </div>
}
export const sample=defineFixture({
 width:600,
 async interact(){
   const api=window.api.runtime
   const {call,subscribe}=api
   const envelope=result=>({ok:true,result,_meta:{runtimeId:'synthetic295'}})
   const stream=runtimeLayoutClientWithTestFrames({})
   const received=[]
   api.subscribe=async(request,send)=>{
     if(request.method!=='layout.subscribe')return subscribe(request,send)
     const sub=stream.subscribeRuntimeLayout({kind:'local'},request.params,frame=>{
       received.push([frame.type,frame.seq])
       // The fixture snapshot omits the stream epoch used by its subsequent records.
       send(envelope(frame.type==='snapshot'?{...frame,epoch:'layout-apply-test-epoch'}:frame))
     },()=>{})
     return {unsubscribe:()=>sub.close()}
   }
   api.call=async request=>request.method==='layout.apply'
     ? envelope(await transport.call(request.params))
     : call(request)
   window.frames295=await drawTabsFromMain(useAppStore)
   if(received[0]?.[0]!=='snapshot')throw Error('Missing synthetic layout snapshot')
   window.reveals=0
   window.addEventListener('orca-toggle-floating-terminal',()=>window.reveals++)
   const tab=makeStructuredChatTab({worktreeId:id,id:'source',entityId:'session',executionHostId:'local'})
   const group=makeTabGroup({worktreeId:id,id:'g',activeTabId:'source',tabOrder:['source']})
   useAppStore.setState({settings:{...get().settings,floatingTerminalEnabled:true,openLinksInApp:true,openLinksInAppPlacement:'split'},
     activeWorktreeId:id,repos:[{id:'repo-1',path:'/tmp/wt',displayName:'sample',executionHostId:'local'}],
     worktreesByRepo:{'repo-1':[makeWorktree({id,repoId:'repo-1',hostId:'local'})]},
     unifiedTabsByWorktree:{[id]:[tab],[floating]:[]},groupsByWorktree:{[id]:[group]},activeGroupIdByWorktree:{[id]:'g'}})
   registerHttpLinkStoreAccessor(get)
   window.probe=()=>({received,session:get().unifiedTabsByWorktree[id]?.map(t=>t.entityId),activeUrls:get().browserPagesByWorkspace[get().activeBrowserTabIdByWorktree[floating]]?.map(p=>p.url),reveals:window.reveals,commands:transport.sent.map(c=>[c.type,c.workspace]),active:get().activeBrowserTabIdByWorktree[floating],source:get().unifiedTabsByWorktree[id]?.map(t=>t.id),tabs:get().browserTabsByWorktree[floating]?.map(t=>[t.worktreeId,t.url,t.executionHostId]),pages:Object.values(get().browserPagesByWorkspace).flat().map(p=>p.url),floating})
   const prior=getWindowOwnershipSnapshot()
   window.setElsewhere=away=>{
     setWindowOwnershipSnapshot(away?{...prior,ownerByWorkspace:{...prior.ownerByWorkspace,[workspaceIdentityOf('local',floating)]:'synthetic-other-window'}}:prior)
     return isFloatingTerminalOwnedByThisWindow()
   }
   window.enable=()=>useAppStore.setState({settings:{...get().settings,floatingTerminalEnabled:true}})
   window.disable=()=>useAppStore.setState({settings:{...get().settings,floatingTerminalEnabled:false}})
 },
 render:()=> <><Message/><MenuFixture/></>
})
ORCAEOF
cat > fixture-main.cjs <<'ORCAEOF'
const {app,BrowserWindow}=require('electron')
app.on('window-all-closed',()=>app.quit())
app.whenReady().then(async()=>{
  global.win=new BrowserWindow({show:false,width:1280,height:900,useContentSize:true,webPreferences:{backgroundThrottling:false}})
  global.win.on('show',()=>{console.error('Unexpected visible window');app.exit(2)})
  const wc=global.win.webContents
  const fs=require('node:fs'),path=require('node:path')
  const out=file=>path.join(process.env.PAIR_DIR,file)
  const record=(stage)=>fs.appendFileSync(out('native.txt'),Date.now()+' '+stage+' visible='+global.win.isVisible()+' throttled='+wc.getBackgroundThrottling()+' captured='+wc.isBeingCaptured()+' frames='+frames+'\n')
  let frames=0
  wc.beginFrameSubscription(false,()=>{frames++})
  record('subscribed')
  wc.on('console-message',async(event,level,message)=>{
    const text=event.message??message
    if(typeof text!=='string'||!text.startsWith('joint-image '))return
    const {kind,name,rects}=JSON.parse(text.slice(12))
    if(!['menu.png','browser.png','failure.png'].includes(name)||!['native','cdp'].includes(kind))return
    const key=kind+'-'+name
    record('start '+key)
    try{
      if(global.win.isVisible())throw Error('visible')
      const img=kind==='native'?await wc.capturePage(undefined,{stayHidden:true}):require('electron').nativeImage.createFromPath(out('raw-'+name))
      if(img.isEmpty())throw Error('empty')
      if(kind==='native')fs.writeFileSync(out(key),img.toPNG())
      const {width,height}=img.getSize()
      const spans=rects.map(([x,y,w,h])=>{
        if(x<0||y<0||w<2||h<2||x+w>width||y+h>height)return 0
        const b=img.crop({x,y,width:w,height:h}).toBitmap()
        let lo=255,hi=0
        for(let i=0;i<b.length;i+=4){const l=(b[i]+b[i+1]+b[i+2])/3;lo=Math.min(lo,l);hi=Math.max(hi,l)}
        return Math.round(hi-lo)
      })
      record('saved '+key+' size='+width+'x'+height+' spans='+spans.join(','))
      const ok=!global.win.isVisible()&&spans.length>0&&spans.every(n=>n>=4)
      console.log('joint-ack '+key+' '+(ok?'ok':'blank'))
    }catch(error){record('failed '+key+' '+error.name);console.log('joint-ack '+key+' error')}
  })
  await global.win.loadURL('about:blank')
  console.log('fixture-ready',global.win.isVisible())
  global.win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
})
ORCAEOF
cat > fixture-run.mjs <<'ORCAEOF'
import {createServer} from 'vite'
import {spawn} from 'node:child_process'
import {pickFreePort,connectToApp} from './config/scripts/windows-apphang-repro/electron-dev-session.mjs'
import {writeFileSync,appendFileSync} from 'node:fs'
const mark=stage=>appendFileSync(process.env.PAIR_DIR+'/chat-stages.txt',stage+'\n')
import {createInterface} from 'node:readline'
import electron from 'electron'
import assert from 'node:assert/strict'
const vite=await createServer({configFile:'config/vite.fixtures.config.ts',experimental:{bundledDev:true},server:{host:'127.0.0.1',open:false,hmr:false,port:5197,strictPort:true},logLevel:'warn'})
let child,browser,page,cdp,visible=true
function diagnose(error){
 const name=['AssertionError','TimeoutError','Error','TypeError','ProtocolError','RangeError','ReferenceError'].includes(error.name)?error.name:'other'
 const tag=String(error.message).match(/Target closed|Session closed|Protocol error|Unable to capture screenshot|timeout|timed out|ENOENT|EPERM|EACCES|ENOSPC|not visible|strict mode violation|Execution context was destroyed/i)?.[0]??'unknown'
 return name+' '+tag+' line='+(String(error.stack).match(/fixture-run\.mjs:(\d+)/)?.[1]??'unknown')
}
const shotErrors=[]
const ack=new Map()
const inspect=async(kind,name,rects)=>{
  const key=kind+'-'+name
  const answer=new Promise(resolve=>ack.set(key,resolve))
  await page.evaluate(data=>console.log('joint-image '+JSON.stringify(data)),{kind,name,rects})
  return answer
}
async function shot(path,ms=30000){
  let timer,expired=false,phase='render',session
  const start=Date.now()
  const note=s=>mark(path+' '+s+' ms='+(Date.now()-start))
  const capture=async()=>{
    session=await page.context().newCDPSession(page)
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))})
    if(path==='failure.png'){
      phase='toast-animation'
      const style=await page.evaluate(async()=>{
        const el=Array.from(document.querySelectorAll('[data-sonner-toast]')).find(n=>n.textContent.includes('Unable to open URL'))
        const title=el?.querySelector('[data-title]')
        if(!el||!title)throw Error('Missing toast content')
        let last='',stable=0
        while(stable<4){
          await new Promise(done=>requestAnimationFrame(done))
          if(!el.isConnected||el.dataset.removed==='true')throw Error('Toast expired before capture')
          const r=el.getBoundingClientRect(),t=title.getBoundingClientRect()
          const moving=el.getAnimations({subtree:true}).some(a=>a.pending||a.playState==='running')
          const box=[r.x,r.y,r.width,r.height,t.x,t.y,t.width,t.height].join(',')
          const visible=el.dataset.mounted==='true'&&el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&
            r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&t.width>0&&t.height>0&&
            t.left>=r.left&&t.top>=r.top&&t.right<=r.right&&t.bottom<=r.bottom
          stable=visible&&!moving&&box===last?stable+1:0
          last=box
        }
        return [document.documentElement.classList.contains('dark'),el.closest('[data-sonner-toaster]')?.dataset.theme,
          getComputedStyle(el).backgroundColor,getComputedStyle(title).color,Math.round(innerHeight-el.getBoundingClientRect().bottom)]
      })
      note('stable theme/background/text/bottom '+JSON.stringify(style))
    }
    const read=()=>page.evaluate(name=>{
      const toast=name==='failure.png'
      const all=Array.from(document.querySelectorAll(toast?'[data-sonner-toast]':'[role="menuitem"]'))
      const nodes=all.filter(n=>n.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&n.textContent.includes(toast?'Unable to open URL':name==='browser.png'?'Open in Floating Workspace':''))
      const rects=nodes.map(n=>{
        const range=document.createRange()
        const label=n.querySelector('[data-title]')??n
        range.selectNodeContents(label)
        if(toast){
          const box=n.getBoundingClientRect()
          if(box.bottom>innerHeight||box.top<0||box.left<0||box.right>innerWidth||n.dataset.removed==='true')throw Error('Clipped toast')
        }
        const r=range.getBoundingClientRect()
        return [Math.floor(r.left),Math.floor(r.top),Math.ceil(r.width),Math.ceil(r.height)]
      })
      return {visibility:document.visibilityState,rects}
    },path)
    const before=await read()
    note('render '+before.visibility+' count='+before.rects.length)
    const diag=path==='diagnostic.png'
    if(!diag)assert.equal(before.rects.length,path==='menu.png'?7:1)
    phase='capture'
    if(expired)return
    const native=diag?Promise.resolve('ok'):inspect('native',path,before.rects).then(r=>{note('native '+r);return r})
    const pending=session.send('Page.captureScreenshot',{format:'png'}).then(({data})=>{
      if(expired)return
      const png=Buffer.from(data,'base64')
      assert.ok(png.length>8 && png.toString('ascii',1,4)==='PNG')
      writeFileSync(path,png)
      writeFileSync(process.env.PAIR_DIR+'/raw-'+path,png)
      note('cdp saved')
      return diag?'ok':inspect('cdp',path,before.rects)
    })
    const heartbeat=setTimeout(()=>{
      if(expired)return
      void cdp.send('Runtime.evaluate',{expression:'1'}).then(()=>note('control-responsive'),()=>note('control-error'))
      void session.send('Runtime.evaluate',{expression:'1'}).then(()=>note('capture-session-responsive'),()=>note('capture-session-error'))
    },1000)
    try{
      const [a,b]=await Promise.all([native,pending])
      if(expired)return
      phase='visibility'
      const after=await read()
      note('post '+after.visibility+' count='+after.rects.length)
      if(!diag)assert.equal(after.rects.length,before.rects.length)
      if(path==='failure.png')assert.deepEqual(after.rects,before.rects)
      assert.equal(a,'ok')
      assert.equal(b,'ok')
    }finally{clearTimeout(heartbeat)}
  }
  try{
    await Promise.race([capture(),new Promise((_,reject)=>{
      timer=setTimeout(()=>{expired=true;reject(Error(path+' CDP timeout'))},ms)
    })])
  }catch(error){
    note('capture-error '+phase+' '+(expired?'timeout':diagnose(error)))
    shotErrors.push(path+': '+error.message)
  }finally{
    clearTimeout(timer)
    if(session)void session.detach().then(()=>note('detached'),()=>note('detach-error'))
  }
}
try {
 await vite.listen()
 const port=await pickFreePort()
 const env={...process.env}
 delete env.ELECTRON_RUN_AS_NODE
 child=spawn(electron,['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--user-data-dir='+process.env.TEMP+'/joint-chat','--remote-debugging-port='+port,'fixture-main.cjs'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 const lines=createInterface({input:child.stdout})
 lines.on('line',line=>{const match=line.match(/^joint-ack ([a-z.-]+) (ok|blank|error)$/);if(match)ack.get(match[1])?.(match[2]);console.log(line);if(line.trim()==='fixture-ready false')visible=false})
 const connected=await connectToApp(port)
 browser=connected.browser
 page=connected.page
 console.log('CDP ready',page.url())
 page.on('pageerror',e=>console.log('page error',e.message.slice(0,300)))
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,240))})
 cdp=await page.context().newCDPSession(page)
 await cdp.send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false})
 await page.goto('http://127.0.0.1:5197/fixtures.html?id=native-chat/pane/actions/Chat295:sample',{timeout:150000})
 await page.waitForFunction(()=>document.documentElement.dataset.fixtureState!=='loading' && !!document.documentElement.dataset.fixtureState,null,{timeout:90000})
 console.log(await page.evaluate(()=>document.documentElement.dataset.fixtureError||document.body.innerText.slice(0,200)))
 const right=()=>page.getByText('Synthetic chat link').click({button:'right',timeout:8000})
 const item=page.getByRole('menuitem',{name:'Open in Floating Workspace',exact:true})
 await right()
 await page.getByRole('menuitem').first().waitFor({timeout:8000})
 const rows=await page.getByRole('menuitem').allTextContents()
 console.log('menu',rows)
 const initial=await page.evaluate(()=>window.probe())
 console.log('layout before click',JSON.stringify(initial))
 await shot('menu.png')
 mark('menu')
 assert.equal(visible,false)
 await item.click({timeout:5000})
 await page.waitForFunction(()=>window.probe().tabs?.length||document.querySelector('[data-sonner-toast]'),null,{timeout:12000}).catch(()=>{})
 await page.evaluate(()=>window.frames295.settle())
 const result=await page.evaluate(()=>window.probe())
 const firstErrors=await page.locator('[data-sonner-toast]').allTextContents()
 console.log('result',JSON.stringify(result),firstErrors)
 await item.waitFor({state:'hidden',timeout:5000})
 await right()
 await item.waitFor({timeout:5000})
 await page.evaluate(()=>window.disable())
 await item.click()
 await page.locator('[data-sonner-toast]').first().waitFor({timeout:8000})
 console.log('failure',await page.locator('[data-sonner-toast]').allTextContents())
 const toastText=await page.locator('[data-sonner-toast]').allTextContents()
 await shot('failure.png')
 mark('failure-toast')
 await item.waitFor({state:'hidden',timeout:5000})
 await right()
 await page.getByRole('menuitem').first().waitFor()
 assert.equal(await item.count(),0)
 assert.deepEqual(await page.evaluate(()=>window.probe().tabs),result.tabs)
 const final=await page.evaluate(()=>window.probe())
 console.log('disabled state',JSON.stringify(final))
 assert.ok(toastText.some(t=>t.includes('Unable to open URL')))
 assert.deepEqual(initial.session,['session'])
 assert.deepEqual(result.session,initial.session)
 assert.deepEqual(final.session,initial.session)
 assert.deepEqual(result.activeUrls,['https://example.org/chat?q=1#part'])
 assert.ok(result.received.some(([kind])=>kind==='records'))
 assert.deepEqual(result.commands.filter(([kind])=>kind==='openBrowserTab'),[['openBrowserTab',result.floating]])
 assert.deepEqual(final.commands.filter(([kind])=>kind==='openBrowserTab'),[['openBrowserTab',result.floating]])
 assert.deepEqual(final.pages,result.pages)
 assert.equal(final.reveals,1)
 assert.equal(final.active,result.active)
 assert.deepEqual(firstErrors,[])
 assert.equal(result.reveals,1)
 assert.ok(result.active)
 assert.equal(result.tabs?.length,1)
 for(const name of ['Orca Browser','System Browser','Open in new tab','Open in Floating Workspace','Copy link','Copy message','Reply'])assert.ok(rows.some(x=>x.includes(name)),name)
 assert.deepEqual(result.source,['source'])
 assert.equal(result.tabs?.[0][0],result.floating)
 assert.ok(result.pages.includes('https://example.org/chat?q=1#part'))
 console.log('behavior checks passed; screenshot issues:',JSON.stringify(shotErrors))
 assert.equal(rows.length,7)
 mark('chat-assertions')
 await page.keyboard.press('Escape')
 await page.getByRole('menuitem').first().waitFor({state:'hidden',timeout:5000})
 await page.evaluate(()=>window.enable())
 await page.getByRole('button',{name:'Browser tab',exact:true}).click({button:'right',timeout:8000})
 await item.waitFor({timeout:5000})
 await shot('browser.png')
 mark('browser-menu')
 await item.click({timeout:5000})
 await page.waitForFunction(()=>window.probe().tabs?.length===2,null,{timeout:12000})
 await page.evaluate(()=>window.frames295.settle())
 const after=await page.evaluate(()=>window.probe())
 assert.deepEqual(after.session,initial.session)
 assert.deepEqual(after.source,['source'])
 assert.deepEqual(after.activeUrls,['https://example.org/browser?joint=1#page'])
 assert.ok(after.pages.includes('https://example.org/chat?q=1#part'))
 assert.equal(after.reveals,2)
 assert.equal(after.tabs.length,2)
 assert.equal(await page.evaluate(()=>window.setElsewhere(true)),false)
 await item.waitFor({state:'hidden',timeout:5000})
 for(const openMenu of [right,()=>page.getByRole('button',{name:'Browser tab',exact:true}).click({button:'right',timeout:8000})]){
   await openMenu()
   await page.getByRole('menuitem').first().waitFor({timeout:5000})
   assert.equal(await item.count(),0)
   await page.keyboard.press('Escape')
   await page.getByRole('menuitem').first().waitFor({state:'hidden',timeout:5000})
 }
 await page.evaluate(()=>window.frames295.settle())
 const blocked=await page.evaluate(()=>window.probe())
 for(const k of ['tabs','source','session','activeUrls','pages','reveals','commands'])assert.deepEqual(blocked[k],after[k])
 assert.equal(await page.evaluate(()=>window.setElsewhere(false)),true)
 mark('ownership-refusal')
 mark('browser-behavior-passed')
 assert.deepEqual(shotErrors,[])
 mark('browser-assertions')
}catch(e){
  mark('failed '+diagnose(e))
  mark('failure-line-'+(String(e.stack).match(/fixture-run\.mjs:(\d+)/)?.[1]??'unknown'))
  console.error(e)
  if(page)await shot('diagnostic.png',5000)
  process.exitCode=1
}finally{
  if(cdp)await cdp.detach().catch(error=>{mark('detach-error '+diagnose(error));process.exitCode=1})
  if(page)await page.close().catch(()=>{})
  await browser?.close().catch(()=>{})
  if(child && child.exitCode===null)child.kill()
  await vite.close()
}
ORCAEOF
git diff --quiet HEAD
code=0
timeout 900 node fixture-run.mjs || code=$?
echo "fixture-run=$code" >> "$PAIR_DIR/exits.txt"
if test "$code" != 0; then exit "$code"; fi
git diff --quiet HEAD --
test "$(git rev-parse HEAD^{tree})" = "$EXPECTED_TREE"
