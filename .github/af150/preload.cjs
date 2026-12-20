const {ipcRenderer}=require('electron')
const {bindBotFolderRequests}=require('../../src/renderer/src/app-shell/startup/bot-folder-requests')
const {BOT_FOLDER_KEY:key, subscribeBotFolders}=require('../../src/renderer/src/components/bots/bot-folder-preference')
const legacy={folders:[{id:'work',name:'Work',parentId:null},{id:'child',name:'Child',parentId:'work'}],
  placements:{'local/same':'child','peer/same':'work'},groupParents:{'local/b':'local/a'}}
const original=JSON.stringify(legacy)
const controller=new AbortController()
const {uiStateAndMenuCommandsApi:ui}=require('../../src/preload/api/window-ui/ui-bridge-state-and-menu-commands')
window.api={ui}
if(process.argv.includes('--af-main')){
  if(process.argv.includes('--af-seed') && !localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({folders:[{id:'official',name:'Official',icon:'Box',folded:false,keys:['peer/offline']}],loose:[]}))
  bindBotFolderRequests(ui,legacy,['bot-group:local/a','bot-folder:work'],controller.signal)
  const write=Storage.prototype.setItem
  ipcRenderer.on('deny',(_,deny)=>{
    Storage.prototype.setItem=deny?function(){throw Error('synthetic quota')}:write
    ipcRenderer.send('denied')
  })
  ipcRenderer.on('verify',()=>ipcRenderer.send('backup',JSON.stringify(legacy)===original))
}else{
  // The real gate reads the snapshot before subscribing.
  const initial=localStorage.getItem(key)
  ipcRenderer.send('af:initial',initial!==null)
  const ids=raw=>raw===null?[]:JSON.parse(raw).folders.map(folder=>folder.id)
  window.addEventListener('storage',event=>{
    if(event.key===key && event.storageArea===localStorage){
      ipcRenderer.send('af:native',ids(event.newValue))
    }
  })
  const stop=subscribeBotFolders(()=>ipcRenderer.send('af:subscriber',ids(localStorage.getItem(key))))
  window.addEventListener('pagehide',stop,{once:true})
}

ipcRenderer.on('af:probe',(_,token)=>ipcRenderer.send('af:snapshot',token,localStorage.getItem(key)))
ipcRenderer.send('af:ready')
