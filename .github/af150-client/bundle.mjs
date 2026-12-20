import { build } from 'esbuild'

// Only the mobile projection and event classifier run offline. No substitutions in the desktop app.
const excluded = {
  'server-host-health': ['serverHostDesktopReach','serverHostHealth','serverHostHealthLabel'],
  'worktree-host-health': ['getHostHealthBadgeLabel'],
  'shared-client-events': ['subscribeSharedClientEvents']
}
await build({
  entryPoints:['.github/af150-client/client.ts'], outfile:'.github/af150-client/client.cjs',
  bundle:true, platform:'node', target:'node24', format:'cjs', packages:'external',
  plugins:[{name:'offline-mobile',setup(ctx){
    ctx.onResolve({filter:/.*/},args=>{
      const key=args.path.split('/').at(-1)
      if(Object.hasOwn(excluded,key))return {path:key,namespace:'offline'}
    })
    ctx.onLoad({filter:/.*/,namespace:'offline'},args=>({
      contents:excluded[args.path].map(name=>'export function '+name+'(){throw Error("unexpected mobile transport or health lookup")}').join('\n')
    }))
  }}]
})
