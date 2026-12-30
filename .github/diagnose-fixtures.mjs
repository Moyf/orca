import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=process.env.PAIR_FILES.split('|')
const common=String.raw`import {appendFileSync as noteLine} from 'node:fs'
function trace(stage:string){
 noteLine(process.env.PAIR_DIR+'/trace-'+TRACE_KIND+'.txt',performance.now().toFixed(1)+' '+stage+'\n')
}
`
for(const file of root){
 const orig=file.replace('.diagnose.test.ts','.test.ts')
 assert(!existsSync(file))
 const raw=readFileSync(orig,'utf8')
 let text=raw
 const restart=file.includes('restart-agent-pane')
 if(restart){
  text=text.replaceAll("transcriptPath: '/home/user/", "transcriptPath: join(tmpdir(), 'fixture-home', '")
   .replaceAll(".jsonl'",".jsonl')")
   .replace("const runtime = new OrcaRuntimeService(store)",`const runtime = new OrcaRuntimeService(store)
  const resolve=runtime['resolveMobileSessionResumeCommand'].bind(runtime)
  runtime['resolveMobileSessionResumeCommand']=(workspace,record)=>{
    trace('resolve '+record.agent+' foreign-original='+agentSessionRecordedOnAnotherOs({transcriptPath:'/home/user/example.jsonl'},process.platform)+' foreign-fixture='+agentSessionRecordedOnAnotherOs(record.providerSession,process.platform))
    try {
      const value=resolve(workspace,record)
      trace('resolved='+!!value+' command='+!!value?.command+' platform='+value?.launchRuntime?.platform)
      return value
    }catch(error){trace('resolver-threw');throw error}
  }`)
   .replace("expect(spawns).toHaveLength(1)","trace('spawns='+spawns.length+' ok='+result.ok);expect(spawns).toHaveLength(1)")
  text+="\nimport {agentSessionRecordedOnAnotherOs} from '../../../../shared/agent-launch/startup/agent-resume-recorded-os'\n"
  assert.equal(text.match(/join\(tmpdir\(\), 'fixture-home'/g)?.length,2)
 }else{
  text=text.replace("const { provider } = o","const { provider } = o;trace('setup '+provider)")
   .replace("await o.onSwitchStart?.()",`trace('switch '+provider)
    const priorStop=input.stop
    if(priorStop)input={...input,stop:(reason)=>{
      trace('stop '+provider+' '+(['could-not-check','person_or_newer_work','timeout','source_unknown','no-other-account','busy','disabled'].includes(reason)?reason:'other'))
      return priorStop(reason)
    }}
    await o.onSwitchStart?.()`)
   .replace("await o.onSelect?.()", "trace('managed-select '+provider);await o.onSelect?.()")
   .replace("onVaultRead: o.onSelect,", "onVaultRead: ()=>{trace('vault-read');return o.onSelect?.()},")
   .replace("return { ok: true, ptyId: nextId", "trace('synthetic-restarted '+provider);return { ok: true, ptyId: nextId")
   .replace("expect(await staggerTwo(h, gate)).toEqual([MOVED, MOVED])",`const outcomes=await staggerTwo(h, gate)
      trace('pair '+provider+' moves='+outcomes.filter(t=>t?.outcome==='moved').length+' switches='+h.switchSpy.mock.calls.length+' host-is-c='+(h.hostAccount()==='c')+' holds='+hold)
      expect(outcomes).toEqual([MOVED, MOVED])`)
   .replace("const tracked = vi.hoisted",`vi.mock('../../../../shared/secure-storage/windows-credential-file-io', async orig=>{
    const actual=await orig<typeof import('../../../../shared/secure-storage/windows-credential-file-io')>()
    return {...actual,readPrivateWindowsCredentialFile:async(...args:Parameters<typeof actual.readPrivateWindowsCredentialFile>)=>{
      try{
        const result=await actual.readPrivateWindowsCredentialFile(...args)
        trace('private-read '+(result?'present':'absent'))
        return result
      }catch(e){
        const message=String((e as Error).message)
        trace('private-read '+(message.includes('another user')?'dacl':message.includes('unavailable')?'addon-unavailable':'error'))
        throw e
      }
    }}
  })
const tracked = vi.hoisted`)
  assert(text.includes("trace('pair '"))
 }
 assert.equal(text.match(/\bexpect\(/g).length,raw.match(/\bexpect\(/g).length)
 writeFileSync(file,text+'\n'+common.replace('TRACE_KIND',restart?"'restart'":"'spent'"),{flag:'wx'})
}
