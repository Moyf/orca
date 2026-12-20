import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { collectSourceFiles } from '../../config/scripts/localization/catalog-validation/verify-localization-catalog.mjs'
import { collectKeyLiterals,findUnreferencedKeys } from '../../config/scripts/localization/source-extraction/verify-localization-extraction.mjs'

const root=process.cwd()
const evidence={literals:new Set(),dynamicPrefixes:new Set()}
for(const file of await collectSourceFiles(root,path.join(root,'src'))) {
  collectKeyLiterals(fs.readFileSync(file,'utf8'),evidence)
}
const locales='src/renderer/src/i18n/locales'
const english=JSON.parse(fs.readFileSync(path.join(locales,'en.json'),'utf8'))
const candidates=[
  ...Object.keys(english.bots.folders).map(key=>'bots.folders.'+key),
  ...['newUnder','moveGroupTitle','moveGroupDescription','moveGroupMenu'].map(key=>'bots.groups.'+key)
]
const remove=findUnreferencedKeys(candidates,new Set(),evidence)
assert.ok(remove.length>35 && remove.length<50)
const commands=fs.readFileSync('src/renderer/src/components/bots/bot-folder-commands.ts','utf8')
const defaults=Object.fromEntries([...commands.matchAll(/translate\('bots\.folders\.(\w+)', '([^']+)'\)/g)].map(m=>[m[1],m[2]]))
assert.equal(Object.keys(defaults).length,7)
const chinese={cycleGroup:'不能将群聊移到自身下级。',duplicateId:'文件夹标识已存在。',notFound:'找不到文件夹。',cycleFolder:'不能将文件夹移到自身下级。',closed:'窗口已关闭。',expired:'Bot 文件夹请求已过期。',storageUnavailable:'Bot 文件夹存储不可用。'}
console.log('Retired keys',remove)
for(const file of fs.readdirSync(locales).filter(file=>file.endsWith('.json'))){
  const target=path.join(locales,file)
  const original=fs.readFileSync(target,'utf8')
  const catalog=JSON.parse(original)
  if(!catalog.bots)continue
  const before=JSON.stringify(catalog.bots)
  for(const key of remove){
    const [,section,leaf]=key.split('.')
    if(catalog.bots[section]) delete catalog.bots[section][leaf]
  }
  if(file==='en.json'||file==='zh.json')Object.assign(catalog.bots.folders,file==='en.json'?defaults:chinese)
  if(JSON.stringify(catalog.bots)===before)continue
  const start=original.indexOf('\n  "bots": {')
  assert.ok(start>=0)
  const end=original.indexOf('\n  }',start)+4
  const block=JSON.stringify(catalog.bots,null,2).replaceAll('\n','\n  ')
  const next=original.slice(0,start)+'\n  "bots": '+block+original.slice(end)
  assert.deepEqual(JSON.parse(next),catalog)
  fs.writeFileSync(target,next)
}
