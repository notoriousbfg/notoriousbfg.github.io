import {image} from './render.js'
import {readGameState,updateGameState,restoreStory,AUDIUS_DELAY} from './state.js'
export async function computer(refresh,warn,evidence,lineLost){
  const saved=readGameState(),savedComputer=saved.computer||{}
  let story=restoreStory(saved.story),outageTimer
  const offline=()=>story.chapter>=2
  const screen=document.createElement('canvas')
  screen.width=512;screen.height=384
  const ctx=screen.getContext('2d'),pages={}
  const [allMail,connectData,clockPairs]=await Promise.all([fetch('assets/mail.json?v=2').then(r=>r.json()),fetch('assets/connect.json?v=6').then(r=>r.json()),image('clock-pairs.png?v=2')])
  if(evidence.signalPinned&&story.chapter===3)story.chapter=4
  let mounted=story.chapter>=4&&!!savedComputer.mounted
  const inbox=()=>allMail.filter(message=>message.chapter<=story.chapter)
  let mailMessages=inbox()
  const books=['fieldbook','samps','samps-recordings']
  const connectPages=['connect','connect-local','connect-mail','connect-lost','mounted',...books,...books.flatMap(book=>(connectData[book]||[]).map(entry=>entry.page))]
  const availableFiles=()=>connectData.targets[connectTarget].files.filter(id=>
    connectFile(id).chapter<=story.chapter)
  let bookOffset=0
  const entries=()=>(connectData[page]||[]).filter(entry=>entry.chapter<=story.chapter)
  const recordingPage=name=>name.startsWith('connect-recording-')||name.startsWith('samps-recording-')
  let dropAt=savedComputer.dropAt
  function checkLine(){
    if(!dropAt||story.chapter>=3)return
    if(Date.now()<dropAt){setTimeout(checkLine,dropAt-Date.now());return}
    story.chapter=3;mailMessages=inbox()
    history.splice(0,history.length,'home','connect')
    display('connect-lost');lineLost()
  }
  for(const target of connectData.targets)connectPages.push(target.dialPage,target.connectedPage,target.filesPage)
  for(const file of connectData.files)if(!connectPages.includes(file.page))connectPages.push(file.page)
  const connectWindows={dial:{x:42,y:70,w:428,h:240},connected:{x:26,y:54,w:460,h:276}}
  const names=['home','startup','mail','drum','about','daybook','birds','maps','utilities','station','clock','stores','print','waste','audius','audius-node','audius-offline','audius-node-offline',...new Set(connectPages),...allMail.map((_,i)=>'mail-detail-'+i)]
  await Promise.all(names.map(async n=>pages[n]=await image(n+'.png'+(n.startsWith('mail')?'?v=2':'?v=3'))))
  const click=new Audio('assets/mouse-click.mp3'),modem=new Audio('assets/dial-up-short.mp3')
  click.volume=.45;modem.volume=.24
  let near=0,page='home',timer,overlay=false,gain=false
  let mailHover=-1
  let selected='SO1',paused=false,muted=true,traceClock=0,lastTrace=0
  const history=[],mailRead=allMail.map(()=>false),audioTrace=Array(220).fill(0),vibrationTrace=Array(220).fill(0)
  const nodes=[['SO1',256,112],['SO2',386,156],['SO3',386,244],['SO4',256,288],['SO5',126,244],['SO6',126,156]]
  const soundProfiles=[
    {types:['sine','triangle'],frequencies:[44,73],levels:[.42,.14],filter:220,noise:.16},
    {types:['triangle','sine'],frequencies:[58,91],levels:[.34,.18],filter:360,noise:.10},
    {types:['sine','sine'],frequencies:[36,108],levels:[.48,.10],filter:170,noise:.24},
    {types:['square','triangle'],frequencies:[32,64],levels:[.16,.20],filter:150,noise:.06},
    {types:['sawtooth','triangle'],frequencies:[82,123],levels:[.12,.16],filter:420,noise:.12},
    {types:['sine','square'],frequencies:[52,147],levels:[.38,.08],filter:680,noise:.20}
  ]
  const systemIcons=[['mail',81],['connect',163],['audius',245],['fieldbook',327]]
  let audioCtx=null,audioGain=null,audioFilter=null,audioNoiseGain=null,audioNodes=[],audioOscillators=[],audioLevels=[]
  let connectTarget=0,mailSyncStatus='Not synchronised yet.',recordingFile=null,recordingAudio=null,recordingPlaying=false,lastRecordingFrame=0
  let computerReady=false,restorePage='startup',lastMorseFrame=0,lastPrintFrame=0
  const localFiles=[],mailOutbox=[]
  const clockStartedAt=Number.isFinite(savedComputer.clockStartedAt)?savedComputer.clockStartedAt:Date.now()
  const clockMinute=()=>16*60+42+Math.max(0,Math.floor((Date.now()-clockStartedAt)/60000))
  const drawPair=(value,x,width=16)=>ctx.drawImage(clockPairs,value*16,0,width,20,x,0,width,20)
  let shownMinute=-1
  function update(changed){
    // Full-screen bitmaps include a static clock. Replace its digits before every CRT upload.
    if(changed&&page!=='startup'){
      shownMinute=clockMinute()
      // Station time starts on 21 November 1997, independent of the browser's time zone.
      const date=new Date(Date.UTC(1997,10,21,0,shownMinute))
      drawPair(date.getUTCDate(),382)
      drawPair(100,398,7)
      drawPair(date.getUTCMonth()+1,405)
      drawPair(100,421,7)
      drawPair(date.getUTCFullYear()%100,428)
      drawPair(date.getUTCHours(),454)
      drawPair(date.getUTCMinutes(),475)
    }
    refresh(changed)
  }
  ctx.drawImage(pages.home,0,0)
  function computerState(){
    return {clockStartedAt,dropAt,mounted,page,history:[...history],overlay,gain,selected,paused,mailRead:[...mailRead],
      connectTarget,mailSyncStatus,localFiles:[...localFiles],mailOutbox:[...mailOutbox],recordingFile}
  }
  function persistComputer(){if(computerReady)updateGameState('computer',computerState(),story)}
  function checkOutage(){
    clearTimeout(outageTimer)
    if(offline()||story.audiusOpenedAt===null)return
    const remaining=story.audiusOpenedAt+AUDIUS_DELAY-Date.now()
    if(remaining>0){
      outageTimer=setTimeout(checkOutage,remaining)
      return
    }
    story=restoreStory(story)
    showOutage()
  }
  function showOutage(){
    mailMessages=inbox()
    history.length=0
    paused=false
    resetTraces()
    display('audius')
    warn()
  }
  function restoreComputer(){
    const s=savedComputer
    if(typeof s.overlay==='boolean')overlay=s.overlay
    if(typeof s.gain==='boolean')gain=s.gain
    if(/^SO[1-6]$/.test(s.selected))selected=s.selected
    if(typeof s.paused==='boolean')paused=s.paused
    if(Number.isInteger(s.connectTarget))connectTarget=Math.max(0,Math.min(connectData.targets.length-1,s.connectTarget))
    if(typeof s.mailSyncStatus==='string')mailSyncStatus=s.mailSyncStatus
    if(Array.isArray(s.mailRead))s.mailRead.forEach((read,i)=>{if(i<mailRead.length)mailRead[i]=!!read})
    if(Array.isArray(s.localFiles))localFiles.push(...new Set(s.localFiles.filter(id=>connectData.files.some(file=>file.id===id))))
    if(Array.isArray(s.mailOutbox))mailOutbox.push(...s.mailOutbox)
    if(Array.isArray(s.history))history.push(...s.history.filter(name=>typeof name==='string'&&pages[name]&&!name.startsWith('connect-dial-')))
    restorePage=typeof s.page==='string'?(pages[s.page]?s.page:'home'):'startup'
    if(restorePage.startsWith('connect-dial-'))restorePage='connect'
    if(typeof s.recordingFile==='string'&&connectData.files.some(file=>file.id===s.recordingFile&&file.kind==='recording'&&file.page===restorePage))recordingFile=s.recordingFile
    if(recordingPage(restorePage)&&!recordingFile)restorePage=restorePage.startsWith('samps-recording-')?'samps-recordings':'connect-local'
  }
  function drawMorse(){
    ctx.drawImage(pages['fieldbook-morse'],0,0)
    evidence.lookup(story.chapter)
    if(story.chapter<6)return
    const message='KIRKS HEAD',count=evidence.outgoingCount
    let x=34,letter=0
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left';ctx.font='bold 16px Geneva, sans-serif'
    for(const char of message){
      const width=ctx.measureText(char).width
      ctx.fillStyle=char!==' '&&letter<count?'#007A3D':'#000'
      ctx.fillText(char,x,56);x+=width+2
      if(char!==' ')letter++
    }
    const reply=evidence.replyText
    const status=evidence.complete?'Reply: MEET':reply?'Reply: '+reply:evidence.transmitting?'Transmitting… '+count+' / '+message.replace(/ /g,'').length:evidence.transmitted?'Transmission complete. Listening…':'Look at the desk lamp and press E.'
    fitText(status,34,80,440,'12px Monaco, monospace','#005C32')
    ctx.restore()
  }
  function drawPrintButton(){
    if(page!=='connect-document-blackout'&&page!=='samps-04-boom')return
    const status=page==='samps-04-boom'?evidence.grahamPrintStatus:evidence.printStatus
    const flash=!status&&Math.floor(performance.now()/700)%2===0
    ctx.drawImage(pages[page],34,322,90,24,34,322,90,24)
    if(!flash)return
    ctx.save()
    ctx.fillStyle='#000';ctx.fillRect(35,323,88,22)
    ctx.fillStyle='#fff';ctx.font='12px Geneva, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText('Print',79,334)
    ctx.restore()
  }
  function display(name){
    clearTimeout(timer);modem.pause();stopRecording()
    page=name;mailHover=-1
    if(name==='samps-04-boom'&&story.chapter===4){story.chapter=5;mailMessages=inbox()}
    if((name==='audius'||name==='audius-node')&&!offline()&&story.audiusOpenedAt===null){
      story.audiusOpenedAt=Date.now()
      checkOutage()
    }
    if(page==='home'&&mounted)ctx.drawImage(pages.mounted,0,0)
    else if(page==='mail')drawMail()
    else if(books.includes(page))drawFiles(entries().slice(bookOffset,bookOffset+5))
    else if(page==='audius'&&offline())ctx.drawImage(pages['audius-offline'],0,0)
    else if(page==='connect')drawConnect()
    else if(connectWindowRect())drawConnectWindow()
    else if(page==='connect-local')drawConnectLocal()
    else if(page==='connect-mail')drawConnectMail()
    else if(page.startsWith('connect-files-'))drawConnectFiles()
    else if(page==='fieldbook-morse')drawMorse()
    else if(recordingPage(page))drawConnectRecording()
    else ctx.drawImage(pages[name],0,0)
    // Early reading is safe. Only start the countdown once the village is dark.
    if(page==='connect-document-342-a'&&story.chapter===2&&evidence.dark&&!dropAt){
      dropAt=Date.now()+20000
      checkLine()
    }
    if(page==='connect-document-blackout'||page==='samps-04-boom'){
      ctx.save();ctx.textBaseline='top'
      fitText(page==='samps-04-boom'?evidence.grahamPrintStatus:evidence.printStatus,138,326,247,'12px Geneva, sans-serif','#000')
      ctx.restore()
    }
    drawPrintButton()
    if(page==='startup')timer=setTimeout(()=>display('home'),1900)
    const dial=page.match(/^connect-dial-(\d+)$/)
    if(dial){
      // Keep the same connection time when audio is muted or blocked.
      timer=setTimeout(()=>display('connect-connected-'+dial[1]),5000)
      modem.currentTime=0
      modem.play().catch(()=>{})
    }
    if(page==='drum'){
      ctx.save()
      if(gain){
        ctx.beginPath();ctx.rect(23,228,464,73);ctx.clip()
        ctx.drawImage(pages.drum,23,248,464,32,23,228,464,73)
      }
      if(overlay){
        ctx.globalAlpha=.45;ctx.globalCompositeOperation='multiply'
        ctx.drawImage(pages.drum,23,115,464,73,23,228,464,73)
      }
      ctx.restore()
      for(const [x,y,w,on] of [[300,336,85,overlay],[354,58,56,gain]])if(on){
        ctx.globalCompositeOperation='difference';ctx.fillStyle='white';ctx.fillRect(x,y,w,19)
        ctx.globalCompositeOperation='source-over'
      }
    }
    if(page==='audius-node')drawAudius(performance.now(),false)
    syncAudius();persistComputer()
    update(true)
  }
  function back(){display(history.pop()||'home')}
  function choose(target){
    click.currentTime=0;click.play().catch(()=>{})
    if(target==='back')return back()
    if(books.includes(target))bookOffset=0
    if(target==='print-report'){evidence.print();display(page);return}
    if(target==='print-graham'){evidence.printGraham();display(page);return}
    if(target==='previous-entries'||target==='next-entries'){
      bookOffset+=target==='previous-entries'?-5:5
      display(page);return
    }
    if(target==='zoom'){if(!near)zoom();return}
    if(target.startsWith('connect-target-')){
      if(story.chapter>=3){history.push(page);display('connect-lost');return}
      connectTarget=Number(target.replace('connect-target-',''))
      history.push(page);display('connect-dial-'+connectTarget);return
    }
    if(target==='connect-open-mail'){history.push(page);display('connect-mail');return}
    if(target==='connect-open-files'){history.push(page);display('connect-files-'+connectTarget);return}
    if(target==='connect-local'){history.push(page);display('connect-local');return}
    if(target==='connect-disconnect'){history.length=0;connectTarget=0;display('home');return}
    if(target==='connect-sync'){
      const sent=mailOutbox.length;mailOutbox.length=0
      mailSyncStatus='Sync complete. '+sent+' replies sent; no new messages.'
      display('connect-mail');return
    }
    if(target==='connect-play'){toggleRecording();return}
    if(target.startsWith('connect-file-')){openConnectFile(target.replace('connect-file-',''));return}
    if(target.startsWith('mail-row-')){
      const index=Number(target.slice(9))
      mailRead[index]=true;history.push(page)
      display('mail-detail-'+index);return
    }
    if(target==='audius-pause'){paused=!paused;display('audius-node');return}
    if(/^so[1-6]$/.test(target)){
      if(page!=='audius-node')history.push(page)
      selected=target.toUpperCase();paused=false;resetTraces()
      if(!offline())ensureAudius()
      display('audius-node');return
    }
    if(target==='overlay'||target==='gain'){
      if(target==='overlay')overlay=!overlay
      else gain=!gain
      display('drum');return
    }
    if(target==='home')history.length=0
    else if(target!==page)history.push(page)
    display(target)
  }
  function hotspot(x,y){
    const inBox=(a,b,c,d)=>x>=a&&x<=c&&y>=b&&y<=d
    if(page==='startup')return 'home'
    if(y<23)return x<34?'about':page==='mail'&&x>400?'connect':'home'
    if(inBox(436,27,511,83))return 'home'
    const connectRect=connectWindowRect()
    if(connectRect&&inBox(connectRect.x+3,connectRect.y+2,connectRect.x+22,connectRect.y+21))return 'back'
    if(page==='home'){
      if(mounted&&inBox(438,88,500,147))return 'samps'
      if(inBox(437,313,510,382))return 'waste'
      for(const [target,cx] of systemIcons)if(inBox(cx-38,108,cx+38,174))return target
    }else if(books.includes(page)){
      if(bookOffset&&inBox(14,288,100,312))return 'previous-entries'
      if(bookOffset+5<entries().length&&inBox(110,288,196,312))return 'next-entries'
      for(const [i,entry] of entries().slice(bookOffset,bookOffset+5).entries())if(inBox(14,94+i*38,498,124+i*38))return entry.kind==='recording'?'connect-file-'+entry.id:entry.page
      if(inBox(406,288,488,312)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page==='connect'){
      for(let i=0;i<connectData.targets.length;i++)if(inBox(14,94+i*36,498,124+i*36))return 'connect-target-'+i
      if(inBox(14,278,194,302))return 'connect-local'
      if(inBox(406,278,488,302)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page.startsWith('connect-dial-')){
      if(inBox(330,264,440,290))return 'back'
      return null
    }else if(page.startsWith('connect-connected-')){
      if(inBox(44,176,164,202))return 'connect-open-mail'
      if(inBox(180,176,300,202))return 'connect-open-files'
      if(inBox(330,276,460,302))return 'connect-disconnect'
      return null
    }else if(page==='connect-mail'){
      if(inBox(44,266,164,290))return 'connect-sync'
      if(inBox(180,266,260,290)||inBox(5,28,37,58))return 'back'
      if(inBox(330,266,460,290))return 'connect-disconnect'
      return null
    }else if(page.startsWith('connect-files-')){
      const files=availableFiles()
      for(let i=0;i<files.length;i++)if(inBox(14,94+i*38,498,124+i*38))return 'connect-file-'+files[i]
      if(inBox(14,278,96,302)||inBox(5,28,37,58))return 'back'
      if(inBox(366,278,488,302))return 'connect-disconnect'
      return null
    }else if(page==='connect-local'){
      for(let i=0;i<localFiles.length;i++)if(inBox(14,94+i*38,498,124+i*38))return 'connect-file-'+localFiles[i]
      if(inBox(406,278,488,302)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page.startsWith('connect-document-')||page.startsWith('fieldbook-')||(page.startsWith('samps-')&&!recordingPage(page))){
      if((page==='connect-document-blackout'||page==='samps-04-boom')&&inBox(34,322,124,346))return page==='samps-04-boom'?'print-graham':'print-report'
      if(inBox(396,322,478,346)||inBox(5,28,37,58))return 'back'
      return null
    }else if(recordingPage(page)){
      if(inBox(34,266,116,290))return 'connect-play'
      if(inBox(396,322,478,346)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page==='audius'){
      const half=offline()?52:25
      for(const [name,cx,cy] of nodes)if(inBox(cx-half,cy-18,cx+half,cy+18))return name.toLowerCase()
      return 'back'
    }else if(page==='audius-node'){
      if(inBox(34,314,116,338))return 'audius-pause'
      if(inBox(396,314,478,338)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page==='mail'){
      for(let i=0;i<mailMessages.length;i++)if(inBox(14,90+i*34,498,120+i*34))return 'mail-row-'+i
      if(inBox(406,248,488,272)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page.startsWith('mail-detail-')){
      if(inBox(396,322,478,346)||inBox(5,28,37,58))return 'back'
      return null
    }else if(page==='drum'){
      if(inBox(345,53,415,83))return 'gain'
      if(inBox(415,53,497,83))return 'print'
      if(inBox(295,330,390,362))return 'overlay'
      if(inBox(390,330,497,362)||inBox(5,28,37,58))return 'back'
    }else return 'back'
    return !near?'zoom':null
  }
  function hit(point,apply=false){
    if(point){
      const target=hotspot(...point)
      if(apply&&target)choose(target)
      return !!target
    }
    if(apply)zoom()
    return false
  }
  function fitText(value,x,y,width,font,color){
    ctx.font=font;ctx.fillStyle=color
    let label=value
    if(ctx.measureText(label).width>width){
      while(label.length>1&&ctx.measureText(label+'…').width>width)label=label.slice(0,-1)
      label=label.trimEnd()+'…'
    }
    ctx.fillText(label,x,y)
  }
  function drawMail(){
    ctx.drawImage(pages.mail,0,0)
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left'
    ctx.fillStyle='#000';ctx.font='12px Geneva, sans-serif'
    ctx.fillText(`${mailMessages.length} messages`,22,254)
    mailMessages.forEach((message,i)=>{
      const y=90+i*34,hover=mailHover===i
      ctx.fillStyle=hover?'#000':'#fff';ctx.fillRect(14,y,484,30)
      ctx.strokeStyle='#000';ctx.lineWidth=1;ctx.strokeRect(14.5,y+.5,483,29)
      const color=hover?'#fff':'#000',font=(!mailRead[i]?'bold ':'')+'12px Geneva, sans-serif'
      fitText(message.sender,22,y+7,145,font,color)
      fitText(message.subject,180,y+7,220,font,color)
      fitText(message.date,414,y+7,72,'12px Monaco, monospace',color)
    })
    ctx.restore()
  }
  function hover(point){
    const target=point?hotspot(...point):null
    const next=page==='mail'&&target&&target.startsWith('mail-row-')?Number(target.slice(9)):-1
    if(next===mailHover)return !!target
    mailHover=next
    if(page==='mail'){drawMail();update(true)}
    return !!target
  }
  function connectFile(id){return connectData.files.find(file=>file.id===id)}
  function connectWindowRect(){
    if(page.startsWith('connect-dial-'))return connectWindows.dial
    if(page.startsWith('connect-connected-'))return connectWindows.connected
    return null
  }
  function drawConnectWindow(){
    drawConnect()
    const rect=connectWindowRect()
    ctx.save()
    ctx.fillStyle='#000';ctx.fillRect(rect.x+2,rect.y+2,rect.w,rect.h)
    ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip()
    ctx.drawImage(pages[page],0,0)
    ctx.restore()
  }
  function drawConnect(){
    ctx.drawImage(pages.connect,0,0)
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left'
    fitText(localFiles.length+' downloaded',210,285,170,'12px Geneva, sans-serif','#000')
    ctx.restore()
  }
  function drawConnectFiles(){
    drawFiles(availableFiles().map(connectFile))
  }
  function drawFiles(files){
    ctx.drawImage(pages[page],0,0)
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left'
    if(!files.length)fitText('No files available.',24,100,440,'12px Geneva, sans-serif','#000')
    if(books.includes(page)){
      if(bookOffset)fitText('‹ Previous',20,293,80,'12px Geneva, sans-serif','#000')
      if(bookOffset+5<entries().length)fitText('Next ›',118,293,70,'12px Geneva, sans-serif','#000')
    }
    files.forEach(({id,name},i)=>{
      const y=94+i*38
      ctx.strokeStyle='#000';ctx.strokeRect(14.5,y+.5,483,29)
      fitText(name,24,y+7,265,'12px Geneva, sans-serif','#000')
      if(!books.includes(page))fitText(connectFile(id).kind,300,y+7,80,'12px Geneva, sans-serif','#000')
      fitText(books.includes(page)?'Open':localFiles.includes(id)?'Downloaded':'Download',390,y+7,96,'12px Geneva, sans-serif','#000')
    })
    ctx.restore()
  }
  function drawConnectLocal(){
    ctx.drawImage(pages['connect-local'],0,0)
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left'
    if(!localFiles.length)fitText('No downloaded files.',24,100,440,'12px Geneva, sans-serif','#000')
    localFiles.forEach((id,i)=>{
      const file=connectFile(id),y=94+i*38
      ctx.fillStyle='#fff';ctx.fillRect(14,y,484,30)
      ctx.strokeStyle='#000';ctx.lineWidth=1;ctx.strokeRect(14.5,y+.5,483,29)
      fitText(file.name,24,y+7,260,'12px Geneva, sans-serif','#000')
      fitText(file.kind,300,y+7,80,'12px Geneva, sans-serif','#000')
      fitText('Open',390,y+7,96,'12px Geneva, sans-serif','#000')
    })
    ctx.restore()
  }
  function drawConnectMail(){
    ctx.drawImage(pages['connect-mail'],0,0)
    ctx.save();ctx.textBaseline='top';ctx.textAlign='left'
    ctx.fillStyle='#fff';ctx.fillRect(40,104,430,142)
    const lines=['Local messages: '+mailMessages.length,'New messages: 0','Queued replies: '+mailOutbox.length,mailSyncStatus]
    lines.forEach((line,i)=>fitText(line,44,112+i*28,410,'12px Geneva, sans-serif','#000'))
    ctx.restore()
  }
  function drawConnectRecording(){
    const file=connectFile(recordingFile)
    if(!file)return
    ctx.drawImage(pages[file.page],0,0)
    const current=recordingAudio?recordingAudio.currentTime||0:0
    const progress=Math.max(0,Math.min(1,current/(file.duration||1)))
    ctx.save()
    const waveform=file.waveform||[]
    if(waveform.length>1){
      const split=Math.round(progress*(waveform.length-1)),step=440/(waveform.length-1)
      const trace=(start,end,alpha,width)=>{
        ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.beginPath()
        for(let i=start;i<=end;i++){
          const x=36+i*step,amplitude=waveform[i]*52
          ctx.moveTo(x,170-amplitude);ctx.lineTo(x,170+amplitude)
        }
        ctx.stroke()
      }
      ctx.strokeStyle='#000'
      trace(0,split,1,1.25)
      if(split<waveform.length-1)trace(split,waveform.length-1,.22,1)
    }
    ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(35+progress*440,111,1,118)
    ctx.fillStyle='#fff';ctx.fillRect(37,268,76,18)
    ctx.fillStyle='#000';ctx.font='12px Geneva, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(recordingPlaying?'Pause':'Play',75,277)
    ctx.textAlign='left';ctx.textBaseline='top'
    const status=recordingPlaying?'Playing':(recordingAudio?.ended||current>=file.duration)?'Ended':current>0?'Paused':'Ready'
    fitText(status,134,266,240,'12px Monaco, monospace','#000')
    ctx.strokeStyle='#000';ctx.lineWidth=1;ctx.strokeRect(134.5,287.5,240,8)
    ctx.fillStyle='#000';ctx.fillRect(136,289,238*progress,6)
    ctx.restore()
  }
  function prepareRecording(file){
    stopRecording();recordingFile=file.id;lastRecordingFrame=0
    recordingAudio=new Audio('assets/'+file.audio)
    recordingAudio.preload='auto';recordingAudio.muted=muted
    recordingAudio.onended=()=>{recordingPlaying=false;if(page===file.page){drawConnectRecording();update(true)}}
    recordingAudio.ontimeupdate=()=>{if(page===file.page){drawConnectRecording();update(true)}}
  }
  function stopRecording(){
    if(recordingAudio)recordingAudio.pause()
    recordingPlaying=false
  }
  function toggleRecording(){
    if(!recordingAudio)return
    if(recordingPlaying){recordingAudio.pause();recordingPlaying=false}
    else{
      if(recordingAudio.ended)recordingAudio.currentTime=0
      recordingAudio.play().catch(()=>{recordingPlaying=false;drawConnectRecording();update(true)})
      recordingPlaying=true
    }
    drawConnectRecording();update(true)
  }
  function openConnectFile(id){
    const file=connectFile(id)
    if(!file)return
    if(!file.page.startsWith('samps-')&&!localFiles.includes(id))localFiles.push(id)
    history.push(page)
    if(file.kind==='recording')prepareRecording(file)
    display(file.page)
  }
  function sampleAudius(t){
    if(offline())return [0,0]
    const n=Number(selected.slice(2))||1
    const audio=Math.sin(t*5.3+n)*.42+Math.sin(t*13.7+n*2)*.2+Math.sin(t*31.1+n)*.08
    const vibration=audio*.72+Math.sin(t*2.1+n)*.2+Math.sin(t*17.3+n)*.1
    return [audio,vibration]
  }
  function resetTraces(){
    traceClock=0;lastTrace=0
    for(let i=0;i<audioTrace.length;i++){
      const [audio,vibration]=sampleAudius((i-audioTrace.length+1)/30)
      audioTrace[i]=audio;vibrationTrace[i]=vibration
    }
  }
  function drawTrace(values,x,y,w,h){
    ctx.beginPath()
    values.forEach((value,i)=>{
      const px=x+i/(values.length-1)*w
      const py=y+h/2-Math.max(-1,Math.min(1,value))*h*.42
      if(i)ctx.lineTo(px,py)
      else ctx.moveTo(px,py)
    })
    ctx.stroke()
  }
  function drawAudius(t,advance){
    ctx.drawImage(pages[offline()?'audius-node-offline':'audius-node'],0,0)
    if(advance&&near&&!paused){
      const dt=lastTrace?Math.min(.1,(t-lastTrace)/1000):1/30
      traceClock+=dt
      const [audio,vibration]=sampleAudius(traceClock)
      audioTrace.push(audio);audioTrace.shift()
      vibrationTrace.push(vibration);vibrationTrace.shift()
    }
    lastTrace=t
    ctx.save()
    ctx.strokeStyle='#000';ctx.lineWidth=1.25
    drawTrace(audioTrace,36,96,440,74)
    drawTrace(vibrationTrace,36,208,440,74)
    ctx.fillStyle='#fff';ctx.fillRect(128,306,254,32)
    ctx.fillStyle='#000';ctx.font='12px Monaco, monospace';ctx.textAlign='left';ctx.textBaseline='alphabetic'
    ctx.fillText(selected+'  '+(offline()?'OFFLINE':paused?'PAUSED':'LIVE'),134,325)
    ctx.fillStyle='#fff';ctx.fillRect(37,316,76,18)
    ctx.fillStyle='#000';ctx.font='12px Geneva, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(paused?'Resume':'Pause',75,325)
    ctx.restore()
  }
  function ensureAudius(){
    if(audioCtx)return
    const AudioCtx=window.AudioContext||window.webkitAudioContext
    if(!AudioCtx)return
    try{
      audioCtx=new AudioCtx()
      const profile=soundProfiles[Math.max(0,(Number(selected.slice(2))||1)-1)]||soundProfiles[0]
      audioGain=audioCtx.createGain()
      audioGain.gain.value=0
      audioGain.connect(audioCtx.destination)
      audioFilter=audioCtx.createBiquadFilter()
      audioFilter.type='lowpass';audioFilter.frequency.value=profile.filter
      audioFilter.connect(audioGain)
      for(let i=0;i<2;i++){
        const oscillator=audioCtx.createOscillator(),levelGain=audioCtx.createGain()
        oscillator.type=profile.types[i];oscillator.frequency.value=profile.frequencies[i];levelGain.gain.value=profile.levels[i]
        oscillator.connect(levelGain).connect(audioFilter);oscillator.start()
        audioOscillators.push(oscillator);audioLevels.push(levelGain);audioNodes.push(oscillator)
      }
      const buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate),data=buffer.getChannelData(0)
      let seed=19
      for(let i=0;i<data.length;i++){seed=seed*16807%2147483647;data[i]=(seed/2147483647*2-1)*.12}
      const source=audioCtx.createBufferSource()
      source.buffer=buffer;source.loop=true
      audioNoiseGain=audioCtx.createGain();audioNoiseGain.gain.value=profile.noise
      source.connect(audioNoiseGain).connect(audioFilter);source.start();audioNodes.push(source)
    }catch{audioCtx=audioGain=audioFilter=audioNoiseGain=null}
  }
  function syncAudius(){
    if(!audioCtx||!audioGain||!audioFilter||!audioNoiseGain)return
    const active=!offline()&&near&&page==='audius-node'&&!paused&&!muted
    if(active&&audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})
    const t=audioCtx.currentTime,index=Math.max(0,(Number(selected.slice(2))||1)-1)
    const profile=soundProfiles[index]||soundProfiles[0]
    audioGain.gain.cancelScheduledValues(t)
    audioGain.gain.setTargetAtTime(active ? .14 : 0,t,.04)
    audioFilter.frequency.setTargetAtTime(profile.filter,t,.08)
    audioNoiseGain.gain.setTargetAtTime(profile.noise,t,.08)
    audioOscillators.forEach((oscillator,i)=>{
      oscillator.type=profile.types[i]
      oscillator.frequency.setTargetAtTime(profile.frequencies[i],t,.08)
      audioLevels[i].gain.setTargetAtTime(profile.levels[i],t,.08)
    })
  }
  function zoom(){
    near=1-near;syncAudius()
    if(!near)stopRecording()
    if(near&&page==='audius-node'){drawAudius(performance.now(),false);update(true)}
    else update()
  }
  function animateScreen(t){
    if((page==='connect-document-blackout'||page==='samps-04-boom')&&!document.hidden&&t-lastPrintFrame>=100){
      lastPrintFrame=t;drawPrintButton();update(true)
    }else if(page==='fieldbook-morse'&&story.chapter>=6&&evidence.lampAutomatic&&!document.hidden&&t-lastMorseFrame>=32){
      lastMorseFrame=t;drawMorse();update(true)
    }else if(recordingPage(page)&&recordingPlaying&&near&&!document.hidden&&t-lastRecordingFrame>=32){
      lastRecordingFrame=t;drawConnectRecording();update(true)
    }else if(page==='audius-node'&&!offline()&&near&&!paused&&!document.hidden&&t-lastTrace>=32){
      drawAudius(t,true);update(true)
    }else if(computerReady&&page!=='startup'&&shownMinute!==clockMinute())update(true)
    requestAnimationFrame(animateScreen)
  }
  requestAnimationFrame(animateScreen)
  return {screen,hit,hover,back,zoom,get close(){return !!near},
    morse:connectData.morse,
    refreshFiles(){
      if(evidence.signalPinned&&story.chapter===3){
        story.chapter=4;mailMessages=inbox();persistComputer()
      }
      const latest=restoreStory(readGameState().story)
      if(latest.chapter>story.chapter||latest.complete!==story.complete||latest.endingDismissed!==story.endingDismissed){
        story={...story,...latest};mailMessages=inbox();persistComputer()
      }
      if(page==='connect-document-blackout'||page==='connect-document-342-a'||page==='samps-04-boom'||page==='fieldbook-morse'||page.startsWith('connect-files-'))display(page)
    },
    get mounted(){return mounted},
    get endingDismissed(){return !!story.endingDismissed},
    continueExploring(){story.endingDismissed=true;persistComputer()},
    insertDisk(){mounted=true;history.length=0;display('home')},
    get chapter(){return story.chapter},
    get time(){
      const minute=clockMinute()%1440
      return [Math.floor(minute/60),minute%60].map(n=>String(n).padStart(2,'0')).join(':')
    },
    start(){
      restoreComputer()
      computerReady=true
      document.addEventListener('visibilitychange',checkOutage)
      window.addEventListener('pageshow',checkOutage)
      if(offline()&&!(saved.story?.chapter>=2))return showOutage()
      if(restorePage==='audius-node')resetTraces()
      if(recordingFile){const file=connectFile(recordingFile);if(file)prepareRecording(file)}
      display(restorePage)
      checkLine()
      checkOutage()
    },
    enter(){near=0;syncAudius();stopRecording();persistComputer()},
    mute(b){muted=b;click.muted=modem.muted=b;if(recordingAudio)recordingAudio.muted=b;syncAudius()}}
}
