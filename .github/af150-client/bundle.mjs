import { build } from 'esbuild'
import path from 'node:path'

// The connection adapter supplies the real desktop stream and list. No phone login or server.
const offline={
  'host-status-query':'export const hostConnectionEpoch=()=>1',
  'host-settings-query':'export const invalidateHostSettingsCache=()=>{}',
  'host-query-errors':'export class ReadCrossedReconnectError extends Error {}',
  'host-connection-invalidation':'export const useHostConnectionInvalidation=fail',
  'host-query-persistence':'export const holdsRestoredHostQueryData=fail',
  'host-read-client':'export const hostReadClient=fail, readViewBase=c=>c',
  'use-kept-by-key':'export const useKeptByKey=fail',
  'relay-hosts-feed':'export const relayHostsFeed=()=>({getServerReturns:()=>undefined})',
  'host-bots-read':'export const botRelayFeeds=new WeakMap(),relayInstall=()=>undefined',
  'host-bot-listing-read':'export const NO_FACTS={threads:false,ownWork:false}, ALL_FACTS={threads:true,ownWork:true},readHostBotListing=(target)=>target.read()',
  'server-host-health':'export const serverHostDesktopReach=fail,serverHostHealth=fail,serverHostHealthLabel=fail',
  'worktree-host-health':'export const getHostHealthBadgeLabel=fail',
  'host-bot-row-facts':'export const mobileBotAvatarSource=fail',
  'mobile-bot-row-line':'export const mobileBotRowNeedsYou=fail',
  'async-storage':'export default {getItem:async()=>null,setItem:fail}'
}
await build({
  entryPoints:['.github/af150-client/client.ts'],outfile:'.github/af150-client/client.cjs',
  bundle:true,platform:'node',target:'node24',format:'cjs',external:['@stablyai/playwright-test'],
  nodePaths:[path.resolve('mobile/node_modules')],
  plugins:[{name:'synthetic-transport',setup(ctx){
    ctx.onResolve({filter:/.*/},args=>{
      const key=args.path.split('/').at(-1)
      if(Object.hasOwn(offline,key))return {path:key,namespace:'offline'}
    })
    ctx.onLoad({filter:/.*/,namespace:'offline'},args=>({
      contents:'const fail=()=>{throw Error("unexpected dependency: '+args.path+'")};'+offline[args.path]
    }))
  }}]
})
