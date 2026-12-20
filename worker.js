chrome.runtime.onConnect.addListener(port=>{
  if(port.name!=='detail' || port.sender.url!==chrome.runtime.getURL('popup.html')) return
  let temp,closed=false
  async function cleanup(){
    closed=true
    if(!temp) return
    const t=await chrome.tabs.get(temp).catch(()=>null)
    if(t && !t.active && (t.url==='about:blank'||t.url?.startsWith('https://www.douyin.com/video/'))) await chrome.tabs.remove(temp).catch(()=>{})
  }
  port.onDisconnect.addListener(cleanup)
  port.onMessage.addListener(async id=>{
    if(temp || !/^\d{10,24}$/.test(id)) return
    temp=(await chrome.tabs.create({url:'about:blank',active:false})).id
    if(closed) return chrome.tabs.remove(temp).catch(()=>{})
    await chrome.tabs.update(temp,{muted:true,url:'https://www.douyin.com/video/'+id})
    if(!closed) port.postMessage(temp)
  })
})
