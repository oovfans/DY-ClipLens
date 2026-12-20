function workId(url){
  const u=new URL(url)
  if(!['www.douyin.com','douyin.com','m.douyin.com','www.iesdouyin.com','iesdouyin.com'].includes(u.hostname)) return ''
  const id=u.searchParams.get('modal_id') || u.pathname.match(/^\/(?:share\/)?video\/(\d+)(?:\/|$)/)?.[1] || u.searchParams.get('aweme_id')
  return /^\d{10,24}$/.test(id)?id:''
}
function extractShare(text){
  text=text.replace(/(https?)\\:\/\//gi,'$1://')
  const urls=text.match(/https?:\/\/(?:v\.douyin\.com|(?:(?:www|m)\.)?(?:ies)?douyin\.com)\/[a-z0-9_./?=&%+~-]+/ig)||[]
  return [...new Set(urls.filter(url=>workId(url)||/^https?:\/\/v\.douyin\.com\/[\w-]+\/?(?:\?|$)/i.test(url)))]
}
async function resolveWork(url){
  if(workId(url)) return workId(url)
  if(!/^https?:\/\/v\.douyin\.com\/[\w-]+\/?(?:\?|$)/i.test(url)) return ''
  const short=new URL(url)
  const response=await fetch('https://v.douyin.com'+short.pathname,{credentials:'omit',signal:AbortSignal.timeout(7000)})
  response.body?.cancel().catch(()=>{})
  return workId(response.url)
}
function findWork(id,html){
  const template=document.createElement('template')
  template.innerHTML=html
  const page=template.content
  const direct=s=>/^https?:\/\//i.test(s||'') && !/\.(ts|m4s|m4a|aac|cmfv)(?:[?#]|$)/i.test(s)
  // Only inspect playback fields belonging to the requested work.
  for(const script of page.querySelectorAll('script:not([src])')){
    let raw=script.textContent.trim()
    if(!raw.includes(id)||raw.length>12000000) continue
    try{
      if(raw.startsWith('%')) raw=decodeURIComponent(raw)
      raw=raw.replace(/^(?:window\.)?(?:_ROUTER_DATA|__INITIAL_STATE__|__NEXT_DATA__|__INIT_PROPS__)\s*=\s*/,'').replace(/;\s*$/,'')
      const stack=[JSON.parse(raw.replace(/("(?:aweme_id|awemeId|itemId)"\s*:\s*)(\d{10,24})(?=\s*[,}])/g,'$1"$2"'))]
      while(stack.length){
        const obj=stack.pop()
        if(!obj || typeof obj!=='object') continue
        if(String(obj.aweme_id??obj.awemeId??obj.itemId)===id && obj.video){
          const video=obj.video
          const rates=video.bit_rate||video.bitRateList||video.bitRate||[]
          const addresses=[video.play_addr,video.playAddr,video.playApi,video.play_addr_h264,video.play_addr_265]
          if(Array.isArray(rates)) for(const rate of rates) addresses.push(rate?.play_addr,rate?.playAddr,rate?.playApi)
          for(const addr of addresses){
            const urls=typeof addr==='string'?[addr]:Array.isArray(addr)?addr:addr?.url_list||addr?.urlList||addr?.srcList||[]
            if(!Array.isArray(urls)) continue
            for(const entry of urls){
              let src=typeof entry==='string'?entry:entry?.src||entry?.url
              if(typeof src!=='string') continue
              if(src.startsWith('//')) src='https:'+src
              if(direct(src)) return [{url:src,res:video.width&&video.height?video.width+' × '+video.height:''}]
            }
          }
        }
        for(const value of Object.values(obj)) if(value && typeof value==='object') stack.push(value)
      }
    }catch{}
  }
  return []
}
function readDetail(id){
  if(location.hostname!=='www.douyin.com'||location.pathname.split('/')[2]!==id) return null
  let data
  function receive(event){
    try{data=JSON.parse(event.detail)}catch{}
  }
  document.addEventListener('cliplens-detail',receive)
  document.dispatchEvent(new Event('cliplens-read'))
  document.removeEventListener('cliplens-detail',receive)
  const title=document.title.replace(/\s*#?\s*- 抖音$/,'')
  const desc=data?.id===id && data.desc || (title.includes('抖音')?'':title)
  const episode=data?.id===id && Number(data.episode)>0?'第'+Number(data.episode)+'集':[...document.querySelectorAll('h1,[data-e2e="video-desc"],[data-e2e="video-info-detail"]')].map(el=>el.innerText?.match(/第\s*\d+\s*集/)?.[0]).find(Boolean)
  const meta={desc,episode}
  if(data?.id===id && /^https:\/\/([\w-]+\.)*(douyinvod|douyin|bytecdn)\.com\//i.test(data.url))
    return {...meta,url:data.url,type:'MP4',res:data.width&&data.height?data.width+' × '+data.height:''}
  return meta
}
function caption(text){
  return text.split(/https?:\/\//i)[0].replace(/^.{0,60}?(?=「|第\d+集)/,'').split(/\s+#/)[0].trim().slice(0,500)
}
