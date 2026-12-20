const {ipcRenderer}=require('electron')
const {bindBotFolderRequests}=require('../../src/renderer/src/app-shell/startup/bot-folder-requests')
const {BOT_FOLDER_KEY:key, subscribeBotFolders}=require('../../src/renderer/src/components/bots/bot-folder-preference')
const legacy={folders:[{id:'work',name:'Work',parentId:null},{id:'child',name:'Child',parentId:'work'}],
  placements:{'local/same':'child','peer/same':'work'},groupParents:{'local/b':'local/a'}}
const original=JSON.stringify(legacy)
const controller=new AbortController()
const ui={
  notifyBotFoldersChanged:()=>ipcRenderer.send('bots:foldersChanged'),
  onBotFolderRequest(fn){
    const listener=(_,payload)=>fn(payload)
    ipcRenderer.on('bots:folderRequest',listener)
    return ()=>ipcRenderer.off('bots:folderRequest',listener)
  },
  replyBotFolder:reply=>ipcRenderer.send('bots:folderReply',reply)
}
window.api={ui}
if(location.search==='?main'){
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({folders:[{id:'official',name:'Official',icon:'Box',folded:false,keys:['peer/offline']}],loose:[]}))
  bindBotFolderRequests(ui,legacy,['bot-group:local/a','bot-folder:work'],controller.signal)
  const write=Storage.prototype.setItem
  ipcRenderer.on('deny',(_,deny)=>{
    Storage.prototype.setItem=deny?function(){throw Error('synthetic quota')}:write
    ipcRenderer.send('denied')
  })
  ipcRenderer.on('verify',()=>ipcRenderer.send('backup',JSON.stringify(legacy)===original))
}else{
  subscribeBotFolders(()=>ipcRenderer.send('replica',localStorage.getItem(key)))
}
