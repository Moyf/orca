import { readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const dir = process.env.PAIR_DIR
function readSelection(){return JSON.parse(readFileSync(join(dir,'selected.json'),'utf8'))}
const files = process.env.PAIR_FILES?.split('|') ?? readSelection()
const output = (name, data) => writeFileSync(join(dir,name+'.json'),JSON.stringify(data,null,2))
const read = name => JSON.parse(readFileSync(join(dir,name+'.json'),'utf8').replace(/^\uFEFF/,''))
const clean = text => String(text ?? '').replace(/\x1b\[[0-9;]*m/g,'').replaceAll('\\','/')
const tags = new Set(('ok result ptyId code codex_windows_shared_history_restart_unavailable kept terminal_pane_owner_changed reason cause action outcome continued true false null undefined delete keep unchanged bot-workspace no-rule-matched git-status-error unpushed-commits moved unmoved app_opened telemetry_opted_in telemetry_opted_out stop_failed create_failed no_resume_command not_local busy missing disabled no-session clean dirty Error TypeError AssertionError TestTimeoutError TimeoutError RangeError ReferenceError ENOENT EACCES EPERM EBUSY').split(' '))
function safeTokens(input) {
  const raw = typeof input === 'string' ? input : JSON.stringify(input, (key,val)=>typeof val==='bigint'?'<number>':val)
  return (clean(raw).match(/[a-zA-Z0-9_-]+|[\[\]{}:,]/g) ?? []).map(t=>tags.has(t)||/^[01]$|^[\[\]{}:,]$/.test(t)?t:'?').join(' ')
}
function diagnostic(err) {
  const message = clean(err.message)
  const trace = clean(err.stack)
  const positions = [...trace.matchAll(/([\w-]+\.test\.ts):(\d+):(\d+)/g)]
    .filter(m=>files.some(f=>f.endsWith('/'+m[1]))).map(m=>m[1]+':'+m[2]+':'+m[3])
  for (const f of err.stacks ?? []) {
    const file=files.find(x=>clean(f.file).endsWith(x))
    if(file && Number.isInteger(f.line)) positions.push(file.split('/').at(-1)+':'+f.line+':'+Number(f.column))
  }
  const timeout = message.match(/timed out in (\d+)ms/i)
  const diff = clean(err.diff).split('\n').filter(l=>/^[-+] /.test(l) && !/^[-+] (Expected|Received)/.test(l))
    .map(l=>l[0]+' '+safeTokens(l.slice(2)))
  const length = message.match(/length of (\d+) but got \+?(\d+)/)
  const include = message.match(/expected (.+) to include (.+)/)
  const match = message.match(/^expected (.+) to (?:deeply equal|match object|equal|be) (.+)$/)
  const expected = err.expected ?? length?.[1] ?? include?.[2] ?? match?.[2]
  const actual = err.actual ?? length?.[2] ?? include?.[1] ?? match?.[1]
  return {calls:message.match(/Number of calls:\s*(\d+)/i)?.[1],calledWith:/to be called with|to have been called with/i.test(message),kind:tags.has(err.name)?err.name:'OtherError',locations:[...new Set(positions)],
    timeoutMs:timeout?Number(timeout[1]):null,expected:safeTokens(expected),actual:safeTokens(actual),diff,
    codes:[...new Set(message.split(/\W+/).filter(t=>tags.has(t)&&/^E[A-Z]+$/.test(t)))]}
}
function title(t) {
  return clean(t.fullName).replace(/(?:[A-Za-z]:\/|https?:\/\/)\S+/gi,'<path>')
    .replace(/\S+@\S+|[A-Za-z0-9_-]{36,}|(?:token|password|secret|key)\s*[:=]\s*\S+/gi,'<redacted>')
    .replace(/[^\w .,:()?!+;'"<>/-]/g,' ')
}
export default class PairReporter {
  onTestRunEnd(modules, errors, reason) {
    const rows=[], suites=[], selection=[]
    for (const mod of modules) {
      const file=relative(process.cwd(),mod.moduleId).replaceAll('\\','/')
      if(!files.includes(file)) throw Error('Unexpected file outside diagnostic scope')
      selection.push(file)
      const project=['bun','node-runtime'].includes(mod.project?.name)?mod.project.name:'other'
      for(const suite of [mod,...mod.children.allSuites()]) {
        for(const error of suite.errors?.() ?? []) suites.push({file,error:diagnostic(error)})
      }
      for(const t of mod.children.allTests()) {
        const result=t.result()
        rows.push({file,project,title:title(t),state:result.state,
          durationMs:t.diagnostic?.()?.duration,errors:(result.errors??[]).map(diagnostic)})
      }
    }
    const totals={selected:rows.length}
    for(const state of ['passed','failed','skipped','pending']) totals[state]=rows.filter(t=>t.state===state).length
    output(process.env.PAIR_SIDE+'-cases',{selection,totals,reason,rows,suites,unhandled:errors.map(diagnostic)})
  }
}

if(process.argv[2]==='compare-pair') {
  const data=['base','head'].map(side=>{
    try { return read(side+'-cases') } catch { return {rows:[],selection:[],missing:true} }
  })
  const groups={candidateOnly:[],baselineOnly:[],sameFailure:[],unmatched:[]}
  const id=r=>[r.project,r.file,r.title].join(' | ')
  const keys=new Set(data.flatMap(d=>d.rows.map(id)))
  for(const key of keys) {
    const [b,h]=data.map(d=>d.rows.filter(r=>id(r)===key))
    const record={key,base:b.map(r=>r.state),head:h.map(r=>r.state)}
    if(b.length!==1||h.length!==1) { groups.unmatched.push(record);continue }
    const x=b[0],y=h[0]
    if(x.state==='passed'&&y.state==='failed')groups.candidateOnly.push(record)
    else if(x.state==='failed'&&y.state==='passed')groups.baselineOnly.push(record)
    else if(x.state==='failed'&&y.state==='failed'&&x.errors.length &&
      x.errors.every(e=>e.locations.length && (e.timeoutMs || /[a-zA-Z01]/.test([e.expected,e.actual,...e.diff].join(" ")))) &&
      JSON.stringify(x.errors)===JSON.stringify(y.errors))groups.sameFailure.push(record)
    else if(x.state!==y.state || !['passed','skipped'].includes(x.state))groups.unmatched.push(record)
  }
  const complete=data.every(d=>!d.missing&&d.rows.length&&files.every(f=>d.rows.some(r=>r.file===f))&&!d.totals.pending)
  const summary={complete,exceptions:data.map(d=>({suite:d.suites?.length,unhandled:d.unhandled?.length})),totals:data.map(d=>d.totals),sameFileOrder:JSON.stringify(data[0].selection)===JSON.stringify(data[1].selection),groups}
  output('comparison',summary)
  console.log(JSON.stringify({complete,totals:summary.totals,groups:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length]))}))
  if(!complete)process.exitCode=1
}
