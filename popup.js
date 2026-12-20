const $ = s => document.querySelector(s)
const notice = msg => $('footer').textContent = msg
let sources = []
function element(parent,tag,text=''){
  const el = document.createElement(tag)
  el.textContent = text
  parent.append(el)
  return el
}
async function render(ticket=epoch){
  if(ticket!==epoch) return
  const main=$('main')
  main.replaceChildren()
  $('strong').textContent="已匹配作品 "+target
  for(const s of sources){
    const path = new URL(s.url).pathname
    const type = /\.m3u8$/i.test(path)?'HLS':/\.mpd$/i.test(path)?'DASH':path.match(/\.(mp4|mov|webm|m4v|flv)$/i)?.[1].toUpperCase() || '视频'
    const item={type,...s}
    const row = element(main,'article'), head = element(row,'section')
    element(head,'b',item.type)
    if(item.playing) element(head,'em','正在播放')
    element(head,'span',[item.res,item.size ? (item.size/1048576).toFixed(2)+' MB':''].filter(Boolean).join(' · '))
    const input = element(row,'input')
    input.readOnly=true
    input.value=item.url
    input.setAttribute('aria-label','视频地址')
    input.onclick=()=>input.select()
    const playlist = ['HLS','DASH'].includes(item.type)
    if(playlist) element(row,'details','').innerHTML='<summary>播放清单 · 仅支持复制</summary>清单指向多个分片，无法直接保存为完整视频。'
    const actions=element(row,'section')
    element(actions,'button',playlist?'复制清单地址':'复制地址').onclick=async()=>{
      try{await navigator.clipboard.writeText(item.url);notice('已复制完整地址。')}
      catch{input.select();notice('请按 Ctrl+C 复制选中的地址。')}
    }
    if(!playlist) element(actions,'button','下载视频').onclick=async()=>{
      try{
        if(item.playerTab){
          if(!window.showSaveFilePicker) return notice('浏览器不支持选择保存位置，已停止下载。')
          const id=target
          const name=(item.episode?item.episode+'-':'')+id+'.mp4'
          const handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:'MP4 视频',accept:{'video/mp4':['.mp4']}}]})
          notice('正在保存视频，请保持弹窗打开…')
          await writeVideo(item,id,handle)
          notice('视频已保存到所选位置。')
          return
        }
        const opts={url:item.url,saveAs:true}
        if(/^(MP4|WEBM|MOV|M4V|FLV|OGV)$/.test(item.type)) opts.filename='video-'+Date.now()+'.'+item.type.toLowerCase()
        await chrome.downloads.download(opts)
        notice('已提交下载，请在浏览器下载列表查看进度。')
      }catch{notice('下载已取消或链接不可用，请重新播放后再试。')}
    }
  }
}
let held,epoch=0,target=""
function status(message){
  $('strong').textContent=target?'指定作品 '+target:'抖音 · 单条识别'
  $('main').replaceChildren()
  element($('main'),'p',message)
}
async function lookup(read=false){
  releaseDetail()
  const ticket=++epoch
  describe()
  target=''
  sources=[]
  status('正在核对分享链接…')
  notice('只显示匹配作品的地址。')
  let text=$('#share').value
  if(read){
    try{text=await navigator.clipboard.readText()}
    catch{text=''}
  }
  if(ticket!==epoch) return
  const urls=extractShare(text)
  if(urls.length!==1){
    if(read) $('#share').value=''
    return status(urls.length?'检测到多个分享链接，请只粘贴一条。':'请复制抖音视频分享链接，或粘贴后点“查下载地址”。')
  }
  $('#share').value=urls[0]
  describe(caption(text.replace(/\\:/g,':')))
  const id=await resolveWork(urls[0]).catch(()=>'')
  if(ticket!==epoch) return
  if(!id) return status('短链接未能解析。请打开分享页，粘贴含作品编号的网址。')
  target=id
  const detail='https://www.douyin.com/video/'+id
  status('正在后台读取分享作品，请保持弹窗打开…')
  const found=await dynamicDetail(id,ticket)
  if(ticket!==epoch) return
  sources=found
  if(!sources.length){
    status('正在核对作品详情页和公开分享页…')
    for(const address of [detail,'https://www.iesdouyin.com/share/video/'+id+'/']){
      try{
        const response=await fetch(address,{credentials:'omit',signal:AbortSignal.timeout(4500)})
        if(ticket!==epoch) return
        if(!response.ok || workId(response.url)!==id) continue
        const html=await response.text()
        if(ticket!==epoch) return
        sources=findWork(id,html)
        if(sources.length) break
      }catch{if(ticket!==epoch) return}
    }
  }
  if(!sources.length){
    status('未找到能确认属于该作品的直链。请确认链接有效，稍后重试。')
    const btn=element($('main p'),'button','打开该作品')
    btn.style.display='block'
    btn.style.margin='12px auto 0'
    btn.onclick=()=>chrome.tabs.create({url:detail})
    return
  }
  const item=sources[0]
  if(item.desc) describe(item.desc,item.episode)
  await render(ticket)
}
$('#match').onclick=()=>lookup()
$('#share').onkeydown=e=>{if(e.key==='Enter') lookup()}
$('#share').oninput=()=>{releaseDetail();epoch++;describe();target='';status('点击“查下载地址”核对分享链接。')}
lookup(true)
function describe(desc='',episode=''){
  const box=$('#caption')
  box.textContent=(episode&&!desc.includes(episode)?episode+' · ':'')+desc
  box.hidden=!box.textContent
}
async function dynamicDetail(id,ticket){
  const port=chrome.runtime.connect({name:'detail'})
  try{
    const temp=await new Promise(resolve=>{
      port.onMessage.addListener(resolve)
      port.onDisconnect.addListener(()=>resolve(null))
      port.postMessage(id)
      setTimeout(()=>resolve(null),4000)
    })
    if(!temp) return []
    for(let i=0;i<26 && ticket===epoch;i++){
      await new Promise(r=>setTimeout(r,850))
      const info=(await chrome.scripting.executeScript({target:{tabId:temp},func:readDetail,args:[id],injectImmediately:true}).catch(()=>[]))[0]?.result
      if(ticket!==epoch) return []
      if(info?.desc) describe(info.desc,info.episode)
      if(info?.url){held={port,temp};return [{...info,playerTab:temp}]}
    }
    return []
  }finally{if(held?.port!==port) port.disconnect()}
}
function releaseDetail(){
  held?.port.disconnect()
  held=null
}
async function writeVideo(item,id,handle){
  const token=crypto.randomUUID()
  const invoke=async action=>{
    const [entry]=await chrome.scripting.executeScript({
      target:{tabId:item.playerTab},func:pageVideoChunk,args:[action,token,item.url,id]
    })
    if(!entry?.result) throw Error('读取失败')
    return entry.result
  }
  let writer
  try{
    const size=await invoke('open')
    writer=await handle.createWritable()
    let n=0
    while(n<size){
      const data=await invoke('next')
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      if(!bytes.length || n+bytes.length>size) throw Error('文件长度错误')
      await writer.write(bytes)
      n+=bytes.length
      notice('正在保存 '+Math.floor(n*100/size)+'%，请保持弹窗打开…')
    }
    await writer.close()
  }catch(err){
    if(writer) await writer.abort().catch(()=>{})
    throw err
  }finally{await invoke('release').catch(()=>{})}
}
// Keep the media request in the player context and transfer bounded chunks to the selected file.
async function pageVideoChunk(action,token,url,id){
  const cache=globalThis.clipLensFiles??=new Map()
  const drop=()=>{clearTimeout(cache.get(token)?.timer);cache.delete(token)}
  if(action==='release'){drop();return true}
  if(location.hostname!=='www.douyin.com'||location.pathname.split('/')[2]!==id) return false
  if(action==='open'){
    const response=await fetch(url,{credentials:'omit'})
    if(!response.ok || !response.headers.get('content-type')?.startsWith('video/')) return false
    const blob=await response.blob()
    cache.set(token,{blob,offset:0,timer:setTimeout(drop,120000)})
    return blob.size
  }
  const file=cache.get(token)
  if(!file) return false
  clearTimeout(file.timer)
  file.timer=setTimeout(drop,120000)
  const chunk=file.blob.slice(file.offset,file.offset+1024*1024)
  file.offset+=chunk.size
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=reject
    reader.readAsDataURL(chunk)
  })
}
