// Observe only the public detail response for this video page.
(()=>{
  const id=location.pathname.match(/^\/video\/(\d+)/)?.[1]
  if(!id) return
  let result
  function publish(){
    if(result) document.dispatchEvent(new CustomEvent('cliplens-detail',{detail:JSON.stringify(result)}))
  }
  document.addEventListener('cliplens-read',publish)
  function inspect(data){
    const item=data?.aweme_detail
    if(String(item?.aweme_id)!==id) return
    const video=item.video||{}
    const choices=[video.play_addr,video.play_addr_h264,...(video.bit_rate||[]).map(r=>r.play_addr)]
    const url=choices.flatMap(x=>x?.url_list||[]).find(s=>/^https:\/\/([\w-]+\.)*(douyinvod|douyin|bytecdn)\.com\//i.test(s))
    result={id,episode:item.mix_info?.statis?.current_episode,desc:item.desc||'',url,width:video.width,height:video.height}
    publish()
  }
  const matches=s=>/^https:\/\/www\.douyin\.com\/aweme\/v1\/web\/aweme\/detail\/?(?:\?|$)/.test(s)
  const original=window.fetch
  window.fetch=function(...args){
    const promise=original.apply(this,args)
    promise.then(r=>{if(matches(r.url)) return r.clone().json().then(inspect)}).catch(()=>{})
    return promise
  }
  const send=XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.send=function(...args){
    this.addEventListener('load',()=>{
      if(matches(this.responseURL)) try{inspect(this.responseType==='json'?this.response:JSON.parse(this.responseText))}catch{}
    },{once:true})
    return send.apply(this,args)
  }
})()
