import {world,ground} from './render.js'
import {computer} from './computer.js?v=2'
import {evidenceBoard} from './evidence.js?v=3'
import {readGameState,updateGameState} from './state.js?v=2'
const initialState=readGameState(),initialWorld=initialState.world||{},hasBegun=!!initialState.welcome?.begun
const $=s=>document.querySelector(s),canvas=$('canvas'),footer=$('footer'),action=$('#action'),welcome=$('#welcome')
const hintButton=$('#hintButton'),hintPanel=$('#hintPanel')
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
const keys=new Set(),clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const camera={pos:[-.39,.17,1.59],yaw:0,pitch:-.04,fov:.535}
// Optional deep link: #x=..&y=..&z=..&yaw=..&pitch=.. for sharing a viewpoint.
const view=new URLSearchParams(location.hash.slice(1)),linked=view.has('x')&&view.has('y')
if(linked){camera.pos=[+view.get('x'),+view.get('y'),+(view.get('z')??1.59)];camera.yaw=+(view.get('yaw')??0);camera.pitch=+(view.get('pitch')??0)}
let angle=0,open=false,desk=!linked,dirty=true,drag=null,scene,pc,muted=false,topLight=false,lightLevel=0
let tapOn=false,tapLevel=0,waterLevel=0,washLevel=0,washed=false,draining=false,noticeTimer
const COFFEE_COLD_SECONDS=10*60,HINT_DELAY=60*1000
let lastHintProgress='',lastHintCheck=0,lastProgressAt=Date.now()
let coffeeLevel=1,machineCoffeeLevel=1,coffeeStreamLevel=0,refillTime=0,coffeePouredAt=Date.now()
let custardCreams=1
let deskLight=true,deskLightLevel=1,lightTable=true
let cabinetLight=false,cabinetLightLevel=0
let pullLight=false,pullLightLevel=0
const SEALED=0,DRY=1,EXPOSED=2,FOUND=3,INSERTED=4
let wallStage=SEALED,safelights=true,inscription=0,readingTime=0,rainLevel=1,thunder
let photoHeld=false,photoLevel=0,binocularView=false,opticLevel=0
let phoneHeld=false,phoneLevel=0
const LOCKED_DRAWER=19,TOY_DRAWER=31
let aloeLifted=false,aloeLevel=0,keyCollected=false,drawerUnlocked=false
let filmsPlaced=false,hikingPlaced=false,goldfinchMoved=false,goldfinchLevel=0
let note,endingPending=false,endingShown=false,endingTimer,lastAutoLamp=null
const loupe=$('#loupe'),lens=$('#lens'),film=$('#film')
const originalDescriptions=['Hiking in the fells','Two smiling hikers','A murmuration above the mountains','Graduation day']
const hikingDescriptions=['Abi and a goldfinch at a stile','Peter watching a dipper beside the beck','A raven above the summit cairn','Tea in the woods with a robin']
let descriptions=originalDescriptions
let slide=0,magnified=false,panX=0,panY=0,lensDrag=null
function panFilm(x,y){
  // Measure the fixed lens, since the entire strip moves beneath it.
  const radius=lens.getBoundingClientRect().width/2
  panX=clamp(x,-radius,radius);panY=clamp(y,-radius,radius)
  film.style.transform=`translate(${panX}px,${panY}px) scale(${magnified?2:1})`
}
function magnify(on,event){
  magnified=on
  const label=on?'2×':'1×'
  $('#magnify').textContent=label
  $('#magnify').ariaLabel=`Magnification ${label}`
  lens.style.cursor=on?'grab':'zoom-in'
  if(on&&event&&lens.contains(event.target)){
    const rect=lens.getBoundingClientRect()
    panFilm(rect.left+rect.width/2-event.clientX,rect.top+rect.height/2-event.clientY)
  }else panFilm(0,0)
}
function showSlide(index){
  slide=clamp(index,0,descriptions.length-1)
  $('#positive').style.backgroundPosition=`${slide%2*100}% ${Math.floor(slide/2)*100}%`
  $('#positive').ariaLabel=descriptions[slide]
  $('#position').textContent=`${descriptions===hikingDescriptions?'Hikes · ':''}${slide+1} / ${descriptions.length}`
  $('#frameNo').textContent=`▶  0${slide+1}  •  35mm`
  $('#previous').disabled=slide===0
  $('#next').disabled=slide===descriptions.length-1
  panFilm(0,0)
}
function useLoupe(on,index=0,hiking=false){
  if(on)releaseMouse()
  keys.clear();drag=lensDrag=null
  loupe.hidden=!on
  if(on){
    descriptions=hiking?hikingDescriptions:originalDescriptions
    $('#positive').style.backgroundImage=hiking?"url('assets/hiking-positives.webp')":''
    magnify(false);showSlide(index);loupe.focus({preventScroll:true})
  }
  else{
    help();dirty=true
    if(document.pointerLockElement!==canvas&&canvas.requestPointerLock){
      try{
        const request=canvas.requestPointerLock()
        if(request?.catch)request.catch(()=>{})
      }catch{}
    }
  }
}
$('#previous').onclick=()=>showSlide(slide-1)
$('#next').onclick=()=>showSlide(slide+1)
$('#magnify').onclick=()=>magnify(!magnified)
$('#putLoupe').onclick=()=>useLoupe(false)
lens.onpointerdown=e=>{
  lens.setPointerCapture(e.pointerId)
  lensDrag={x:e.clientX,y:e.clientY,px:panX,py:panY}
}
lens.onpointermove=e=>{
  if(lensDrag&&magnified)panFilm(lensDrag.px+e.clientX-lensDrag.x,lensDrag.py+e.clientY-lensDrag.y)
}
lens.onpointerup=e=>{
  if(!lensDrag)return
  const dx=e.clientX-lensDrag.x,dy=e.clientY-lensDrag.y
  lensDrag=null
  if(Math.hypot(dx,dy)<5)magnify(!magnified,e)
  else if(!magnified&&Math.abs(dx)>30)showSlide(slide-Math.sign(dx))
}
lens.onpointercancel=()=>lensDrag=null
const storage=[],addStorage=(label,point,pivot,axis,mode=0)=>storage.push({label,point,pivot,axis,mode})
addStorage('coffee drawer',[2.70,-1.95,.752],[2.747,-1.95,.752],[-1,0,0])
for(const k of [-1,1]){
  const y=-1.95+k*.1975,hinge=y+(k<0?-.1865:.1865)
  addStorage('coffee cupboard',[2.70,y,.40],[2.747,hinge,.40],[0,0,1],k<0?1:-1)
}
for(const k of [-1,1]){
  const y=-1.05+k*.25,hinge=y+(k<0?-.24:.24)
  addStorage('sink cupboard',[2.70,y,.478],[2.747,hinge,.478],[0,0,1],k<0?1:-1)
}
for(const [i,z] of [.24,.475,.71].entries())addStorage('kitchen drawer',[2.70,-.335,z],[2.747,-.335,z],[-1,0,0])
for(let j=0;j<6;j++){
  const y=-2.33+.18+j*.367,hinge=y+(j%2==0?-.18:.18)
  addStorage('wall cupboard',[2.96,y,2.16],[3.009,hinge,2.16],[0,0,1],j%2==0?1:-1)
}
for(const y of [.228,.636,1.044])for(const z of [.20,.49,.78])addStorage('filing drawer',[3.00,y,z],[3.057,y,z],[-1,0,0])
for(const x of [-1.58,.95])for(const z of [.16,.373,.586])addStorage('desk drawer',[x,1.35,z],[x,1.401,z],[0,-1,0])
for(const z of [.162,.412,.662])addStorage('west drawer',[-2.55,-.38,z],[-2.603,-.38,z],[1,0,0])
const storageState=storage.map(()=>({open:false,level:0})),storageA=new Float32Array(128),storageB=new Float32Array(128)
storage.forEach((s,i)=>{storageA.set(s.pivot,i*4+1);storageB.set(s.axis,i*4);storageB[i*4+3]=s.mode})
// Rain and wind start on the first click or key press (autoplay policy).
// The indoor mix is muffled; the outdoor mix opens up the high frequencies.
const rain=new Audio('assets/rain-ambience.mp3')
const warning=new Audio('assets/beeps.mp3')
warning.volume=.21
function computerWarning(){
  const caption=()=>notify('The computer beeps.')
  if(muted)queueMicrotask(caption)
  else warning.play().catch(caption)
}
rain.loop=true;rain.preload='auto';document.body.append(rain)
let rainCtx=null,rainGain=null,rainFilter=null,rainHighpass=null,rainPresence=null
try{
  const AudioCtx=window.AudioContext||window.webkitAudioContext
  rainCtx=new AudioCtx()
  const src=rainCtx.createMediaElementSource(rain)
  rainHighpass=rainCtx.createBiquadFilter();rainHighpass.type='highpass';rainHighpass.Q.value=.5;rainHighpass.frequency.value=60
  rainFilter=rainCtx.createBiquadFilter();rainFilter.type='lowpass';rainFilter.Q.value=.35;rainFilter.frequency.value=900
  rainPresence=rainCtx.createBiquadFilter();rainPresence.type='peaking';rainPresence.Q.value=.6;rainPresence.frequency.value=1400;rainPresence.gain.value=-3
  rainGain=rainCtx.createGain();rainGain.gain.value=0
  src.connect(rainHighpass);rainHighpass.connect(rainFilter);rainFilter.connect(rainPresence);rainPresence.connect(rainGain);rainGain.connect(rainCtx.destination)
}catch(e){rainCtx=rainGain=rainFilter=rainHighpass=rainPresence=null}
const effectsGain=rainCtx?.createGain(),sinkGain=rainCtx?.createGain(),clips={}
const windGain=rainCtx?.createGain(),windFilter=rainCtx?.createBiquadFilter()
let windFallback
function startWind(buffer){
  // Overlap the quiet ends of the recording so the gusts don't stop at the seam.
  const overlap=Math.round(buffer.sampleRate*1.4),end=buffer.length-overlap
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const samples=buffer.getChannelData(channel)
    for(let i=0;i<overlap;i++){
      const angle=i/overlap*Math.PI/2
      samples[end+i]=samples[end+i]*Math.cos(angle)+samples[i]*Math.sin(angle)
    }
  }
  const wind=rainCtx.createBufferSource(),rumble=rainCtx.createBiquadFilter()
  wind.buffer=buffer;wind.loop=true;wind.loopStart=overlap/buffer.sampleRate
  rumble.type='highpass';rumble.frequency.value=85;rumble.Q.value=.5
  windFilter.type='lowpass';windFilter.Q.value=.4
  wind.connect(rumble).connect(windFilter).connect(windGain).connect(rainCtx.destination)
  wind.start()
}
function useWindFallback(){
  windFallback=new Audio('assets/wind.mp3')
  windFallback.loop=true
  tuneAmbient(true)
  windFallback.play().catch(()=>{})
}
if(windGain){
  windGain.gain.value=0
  fetch('assets/wind.mp3').then(r=>r.arrayBuffer()).then(data=>rainCtx.decodeAudioData(data))
    .then(startWind).catch(useWindFallback)
}else useWindFallback()
let runningWater=null,lastSinkVolume=null,sipping=false,phoneTone=null
if(effectsGain){
  effectsGain.gain.value=0
  sinkGain.connect(effectsGain).connect(rainCtx.destination)
  for(const name of ['water-running','washing-hands','slurp','photo-pickup','lamp-switch','eating','printer','pencil-writing','boom','thunder']){
    fetch(`assets/${name}.mp3`).then(r=>r.arrayBuffer()).then(data=>rainCtx.decodeAudioData(data)).then(buffer=>{
      clips[name]=buffer
      if(name==='water-running'&&tapOn)startWater()
    }).catch(error=>console.warn(`Could not load ${name}`,error))
  }
}
function startWater(){
  if(!clips['water-running']||runningWater)return
  const source=rainCtx.createBufferSource(),gain=rainCtx.createGain()
  source.buffer=clips['water-running']
  // Keep the opening surge and loop only the steady flow before the shutoff.
  source.loop=true;source.loopStart=2.4;source.loopEnd=10.2
  const t=rainCtx.currentTime
  gain.gain.setValueAtTime(0,t).linearRampToValueAtTime(.085,t+.1)
  source.connect(gain).connect(sinkGain)
  source.start(t)
  runningWater={source,gain}
}
function playClip(name,offset,duration,level,output=effectsGain,attack=.04){
  if(!clips[name]||muted)return
  const source=rainCtx.createBufferSource(),gain=rainCtx.createGain(),t=rainCtx.currentTime
  source.buffer=clips[name]
  if(attack)gain.gain.setValueAtTime(0,t).linearRampToValueAtTime(level,t+attack)
  else gain.gain.setValueAtTime(level,t)
  gain.gain.setValueAtTime(level,t+duration-.12).linearRampToValueAtTime(0,t+duration)
  source.connect(gain).connect(output)
  source.start(t,offset,duration)
  return source
}
function setPhoneTone(on){
  if(!rainCtx||!effectsGain)return
  if(on){
    if(phoneTone)return
    const oscillator=rainCtx.createOscillator(),gain=rainCtx.createGain(),t=rainCtx.currentTime
    oscillator.type='sine';oscillator.frequency.value=420
    gain.gain.setValueAtTime(0,t).linearRampToValueAtTime(.035,t+.025)
    oscillator.connect(gain).connect(effectsGain)
    oscillator.start(t)
    phoneTone={oscillator,gain}
  }else if(phoneTone){
    const {oscillator,gain}=phoneTone,t=rainCtx.currentTime,current=gain.gain.value
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(current,t)
    gain.gain.linearRampToValueAtTime(0,t+.04)
    oscillator.stop(t+.05)
    phoneTone=null
  }
}
function setTap(on){
  tapOn=on
  if(on){draining=false;startWater()}
  else if(runningWater){
    const {source,gain}=runningWater,t=rainCtx.currentTime
    const current=gain.gain.value
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(current,t)
    gain.gain.linearRampToValueAtTime(0,t+.05)
    source.stop(t+.05)
    runningWater=null
    playClip('water-running',10.56,3.3,.085,sinkGain)
  }
}
function tuneSink([x,y,z]){
  if(!sinkGain)return
  const distance=Math.hypot(x-3.13,y+1.10,z-1.13)
  const volume=y< -2.7?0:1/Math.max(1,distance*distance)
  if(volume===lastSinkVolume)return
  lastSinkVolume=volume
  sinkGain.gain.setTargetAtTime(volume,rainCtx.currentTime,.035)
}
function tuneAmbient(instant){
  const inside=camera.pos[1]>-2.7,gain=muted||wallStage>=DRY?0:(inside?.38:.78),transition=instant?0:.3
  if(rainCtx&&rainGain){
    const t=rainCtx.currentTime
    effectsGain.gain.setTargetAtTime(muted?0:1,t,.01)
    rainGain.gain.setTargetAtTime(gain,t,instant?0:.25)
    windGain.gain.setTargetAtTime(muted?0:(inside?.04:.09),t,muted?.01:transition)
    windFilter.frequency.setTargetAtTime(inside?1250:12000,t,transition)
    rainFilter.frequency.setTargetAtTime(inside?900:18000,t,transition)
    rainHighpass.frequency.setTargetAtTime(inside?60:450,t,transition)
    rainPresence.frequency.setTargetAtTime(inside?1400:3200,t,transition)
    rainPresence.gain.setTargetAtTime(inside?-3:4,t,transition)
  }else{
    rain.muted=muted;rain.volume=Math.min(1,gain*1.3);rain.playbackRate=inside?.94:1.04
  }
  if(windFallback){windFallback.muted=muted;windFallback.volume=inside?.016:.035}
}
function playAmbient(){
  if(rainCtx&&rainCtx.state==='suspended')rainCtx.resume().catch(()=>{})
  if(rain.paused)rain.play().catch(()=>{})
  if(windFallback?.paused)windFallback.play().catch(()=>{})
}
function releaseMouse(){
  if(document.pointerLockElement&&document.exitPointerLock)document.exitPointerLock()
}
function canMouseLook(){
  return welcome.hidden&&!endingPending&&!note.active&&!photoHeld&&loupe.hidden&&(!desk||!pc.close)
}
const walkHelp=`<div class="keys"><section><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></section> Move</div>
<div class="keys"><svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/></svg> Click for mouse look</div>
<div class="keys"><kbd>E</kbd> Interact</div>`
function resize(){
  if(!loupe.hidden&&magnified)panFilm(panX,panY)
  const scale=Math.min(devicePixelRatio,1920/innerWidth,1300/innerHeight)
  canvas.width=innerWidth*scale;canvas.height=innerHeight*scale
  gl.viewport(0,0,canvas.width,canvas.height)
  camera.fov=Math.max(.52,.745*innerHeight/innerWidth)
  dirty=true
}
function reticleScore(point,radius,range,view=viewpoint()){
  const [x,y,z]=view.pos,dx=point[0]-x,dy=point[1]-y,dz=point[2]-z,distance=Math.hypot(dx,dy,dz)
  if(distance>range||distance<.001)return Infinity
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch)
  const along=dx*sy*cp+dy*cy*cp+dz*sp
  if(along<=0)return Infinity
  const rx=dx*cy-dy*sy,ry=-dx*sp*sy-dy*sp*cy+dz*cp
  const span=view.fov*innerWidth/innerHeight
  const px=rx/(along*span)*innerWidth*.5,py=ry/(along*view.fov)*innerHeight*.5
  const center=Math.hypot(px,py),projected=radius/(along*view.fov)*innerHeight*.5
  if(center>projected+14)return Infinity
  return center+along*.0001
}
function doorPoint(){
  const dx=1.05-.47,dy=-2.72+2.76,c=Math.cos(angle),s=Math.sin(angle)
  return [.47+c*dx-s*dy,-2.76+s*dx+c*dy,1.1]
}
function viewPoint(view,distance,vertical=0){
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch)
  const forward=[sy*cp,cy*cp,sp],up=[-sp*sy,-sp*cy,cp]
  return view.pos.map((v,i)=>v+forward[i]*distance+up[i]*vertical)
}
function heldPhotoHit(e){
  const view=viewpoint(),point=viewPoint(view,.48,-.06),[x,y,z]=view.pos
  const dx=point[0]-x,dy=point[1]-y,dz=point[2]-z
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch)
  const along=dx*sy*cp+dy*cy*cp+dz*sp,rx=dx*cy-dy*sy,ry=-dx*sp*sy-dy*sp*cy+dz*cp
  const span=view.fov*innerWidth/innerHeight,px=rx/(along*span)*innerWidth*.5,py=ry/(along*view.fov)*innerHeight*.5
  const hx=.13/(along*span)*innerWidth*.5,hy=.09/(along*view.fov)*innerHeight*.5
  return Math.abs(e.clientX-innerWidth*.5-px)<=hx&&Math.abs(e.clientY-innerHeight*.5+py)<=hy
}
function facingInscription(view){
  const [x,y,z]=view.pos
  if(inscription<.5||Math.abs(x)<.18||Math.abs(x)>3.35||Math.abs(y)>2.35||z>2.84)return false
  const d=(Math.sign(x)*.0775-x)/(Math.sin(view.yaw)*Math.cos(view.pitch))
  if(d<=0||d>3.8)return false
  const [,u,v]=viewPoint(view,d)
  return Math.abs(u+.36)<.92&&Math.abs(v-2.94)<.105
}
function readInscription(){
  wallStage=DRY;persistWorld();tuneAmbient()
  thunder?.stop();thunder=null
  notify('The rain has stopped.')
}
function lightsOut(){return !topLight&&!deskLight&&!cabinetLight&&!pullLight&&!lightTable&&!safelights}
function canTransmit(){return pc.chapter>=6&&lightsOut()&&note.morseReady&&!note.transmitted&&!note.lampAutomatic}
function interaction(){
  if(!welcome.hidden||endingPending||!loupe.hidden||note.active)return null
  const view=viewpoint(),[x,y]=view.pos,candidates=[]
  const add=(id,label,point,radius,range,enabled=true)=>{
    if(!enabled)return
    const score=reticleScore(point,radius,range,view)
    if(score<Infinity)candidates.push({id,label,score})
  }
  if(phoneHeld){
    const point=viewPoint(view,.32,-.03)
    point[0]+=Math.cos(view.yaw)*.10;point[1]-=Math.sin(view.yaw)*.10
    add('phone','Put the phone back',point,.20,.8)
    return candidates[0]||null
  }
  if(photoHeld){
    add('photo','Put down photograph',viewPoint(view,.48,-.06),.16,.8)
    return candidates[0]||null
  }
  if(!binocularView&&!pc.close&&!sit&&wallStage===SEALED&&facingInscription(view))
    return {id:'beam',label:'Read the inscription'}
  if(!desk&&y<-3.06&&x>3.3){
    if(wallStage===DRY)add('stone','Remove loose stone',[5.28,-4.522,.445],.135,2)
    if(wallStage===EXPOSED)add('bag','Take the floppy disk',[5.274,-4.522,.417],.074,2)
  }
  const mugRegion=y>-.23&&y<1.37&&Math.abs(x)<1.65
  if(wallStage===FOUND&&!pc.close&&!binocularView&&mugRegion)
    add('disk','Insert floppy disk',[-.262,1.739,.86],.08,1.7)
  add('mug','Drink coffee',[.58,1.617,.91],.075,1.55,mugRegion&&coffeeLevel>.05)
  let mainLampLabel=deskLight?'Turn off main desk lamp':'Turn on main desk lamp'
  if(note.transmitting)mainLampLabel='Transmitting…'
  else if(note.replying)mainLampLabel='Listening…'
  else if(canTransmit())mainLampLabel='Transmit KIRKS HEAD'
  add('lamp',mainLampLabel,[.50,1.80,1.50],.20,1.8,mugRegion)
  add('lamp',mainLampLabel,[.79,1.87,1.26],.20,1.8,mugRegion)
  add('lamp',mainLampLabel,[.757,1.874,.85],.17,1.8,mugRegion)
  add('photo','Pick up photograph',[-1.13,1.54,.813],.16,1.55,mugRegion&&!binocularView)
  add('binoculars',binocularView?'Lower binoculars':'Use binoculars',binocularView?viewPoint(view,.5):[-.906,1.65,.86],.13,binocularView?.8:1.55,binocularView||(mugRegion&&desk))
  if(!desk){
    const grahamMapLabel=note.grahamAnnotated?'Examine Graham’s printout':'Annotate Graham’s printout'
    add('kirk',grahamMapLabel,[3.327,.540,1.740],.09,1.8,pc.chapter>=5&&note.grahamReady&&!note.grahamPinned)
    const evidence=note.target(view,viewPoint(view,1),pc.chapter)
    if(evidence)return evidence
    // Intersect the reticle ray with the rotated film, so the chosen frame opens first.
    const distance=(.909-view.pos[2])/Math.sin(view.pitch)
    const onLoupe=reticleScore([1.734,1.782,.945],.042,1.6,view)<Infinity
    if((filmsPlaced||hikingPlaced)&&(onLoupe||distance>0&&distance<1.6)){
      const [fx,fy]=onLoupe?[1.46,1.666]:viewPoint(view,distance)
      const hiking=onLoupe?hikingPlaced:fy>(1.666+1.78)/2
      const dx=fx-1.46,dy=fy-(hiking?1.78:1.666)
      const along=dx*Math.cos(.06)-dy*Math.sin(.06),across=dx*Math.sin(.06)+dy*Math.cos(.06)
      if((hiking?hikingPlaced:filmsPlaced)&&(onLoupe||Math.abs(along)<.142&&Math.abs(across)<.042)){
        const index=onLoupe?0:clamp(Math.floor((along+.136)/.068),0,3)
        return lightTable?{id:'loupe',label:hiking?'Inspect hiking positives':'Use loupe',index,hiking}:{id:'lightTable',label:'Turn on light table'}
      }
    }
  }
  if(!desk){
    const benchRegion=x>1.55&&x<2.86&&y>.55&&y<1.5
    const filingRegion=x>1.55&&x<2.86&&y>-2.5&&y<1.5
    if(!keyCollected){
      add('aloe',aloeLifted?'Flip the aloe vera pot back':'Flip over the aloe vera pot',[3.025,1.89,1.02],.22,1.75,benchRegion)
      if(aloeLifted)add('drawerKey','Take the small brass key',[3.025,1.89,.825],.055,1.75,benchRegion)
    }
    const drawerFilm=[3.19-storageState[LOCKED_DRAWER].level*.30,.636,.70]
    add('films','Place the film positives on the light table',drawerFilm,.11,1.65,filingRegion&&storageState[LOCKED_DRAWER].level>.75&&!filmsPlaced)
  }
  add('lightTable',lightTable?'Turn off light table':'Turn on light table',[1.54,1.69,.907],.22,1.6,!desk)
  add('lightTable',lightTable?'Turn off light table':'Turn on light table',[1.813,1.424,.872],.04,1.6,!desk)
  for(let i=0;i<storage.length;i++){
    const region=i<23?x>1.55&&x<2.86&&y>-2.5&&y<1.5:(i<29?y>-.95&&y<1.45&&Math.abs(x)<1.8:x>-3.05&&x<-1.55&&y>-1.55&&y<.85)
    const s=storage[i]
    let label=(storageState[i].open?'Close':'Open')+' the '+s.label
    if(i===LOCKED_DRAWER&&!drawerUnlocked)label=keyCollected?'Unlock the filing drawer':'Try the locked filing drawer'
    add('storage'+i,label,s.point,s.label.includes('cupboard')?.18:.14,1.65,region)
  }
  if(desk){
    add('computer',pc.close?'Lean back':'Lean in',[-.39,1.74,1.23],.28,1.7)
  }else{
    const westRegion=x>-3.05&&x<-1.55&&y>-1.55&&y<.85
    const toyPoint=[-2.70+storageState[TOY_DRAWER].level*.30,-.38,.691]
    add('goldfinch','Take the stuffed goldfinch',toyPoint,.17,1.65,westRegion&&storageState[TOY_DRAWER].level>.75&&!goldfinchMoved)
    add('goldfinch','Examine the stuffed goldfinch',[.93,1.68,.935],.17,1.55,goldfinchMoved&&Math.abs(x)<1.65&&y>-.23&&y<1.5)
    const cabinetRegion=x<-2.15&&x>-3.05&&y>-1.8&&y<-.35
    add('cabinetLamp',cabinetLight?'Turn off cabinet lamp':'Turn on cabinet lamp',[-3.03,-1.043,1.274],.15,1.65,cabinetRegion)
    add('cabinetLamp',cabinetLight?'Turn off cabinet lamp':'Turn on cabinet lamp',[-2.996,-1.136,.895],.055,1.5,cabinetRegion)
    const entranceRegion=x>-.65&&x<.75&&y>-2.09&&y<-1.45
    add('pullLight',pullLight?'Turn off pull light':'Pull the light cord',[.12,-2.24,1.70],.09,1.55,entranceRegion)
    add('phone',pc.chapter>=3?'Check the phone line':'Pick up the phone',[.02,-2.28172886,1.47],.14,1.55,entranceRegion)
    add('light',topLight?'Turn off top light':'Turn on top light',[1.82,-2.36,1.25],.055,.95,y>=-2.25)
    add('machine','Refill the mug',[3.18,-1.93,1.08],.16,1.45,x>1.55&&x<2.64&&y<-1.55&&y>-2.34&&coffeeLevel<.99)
    const creamPoint=[2.94-storageState[7].level*.30,-.335,.692]
    add('custardCreams','Eat custard creams',creamPoint,.11,1.45,x>1.55&&x<2.86&&y>-.75&&y<.05&&storageState[7].level>.75&&custardCreams>.5)
    const sinkRegion=x>1.55&&x<2.64&&y>-1.85&&y<-.35
    if(x>1.44&&x<2.7&&y>-2.1&&y<.55){
      for(const sy of [-1.78,-1.24,-.70]){
        const t=(3.07-x)/(Math.sin(view.yaw)*Math.cos(view.pitch))
        if(t<=0||t>1.8)break
        const [,u,v]=viewPoint(view,t)
        if(Math.abs(u-sy)<(sy===-1.24?.085:.48)&&Math.abs(v-1.795)<.065)
          return {id:'safe',label:safelights?'Turn off darklights':'Turn on darklights'}
      }
    }
    // Follow the height of the strip so any of its four frames can be picked.
    if(sinkRegion&&!hikingPlaced){
      const distance=(3.27-x)/(Math.sin(view.yaw)*Math.cos(view.pitch))
      if(distance>0&&distance<1.65){
        const [,fy,fz]=viewPoint(view,distance)
        if(Math.abs(fy+1.045)<.045&&Math.abs(fz-1.496)<.15)
          return {id:'hikingFilms',label:'Place hiking positives under the loupe'}
      }
    }
    add('tap',tapOn?'Turn off the tap':'Run the tap',[3.13,-1.10,1.13],.075,1.45,sinkRegion)
    add('basin',waterLevel>=.55?(washed?'Wash your face again':'Wash your face'):(tapOn?'Turn off the tap':'Run the tap'),[2.98,-1.10,.86],.20,1.45,sinkRegion&&!draining)
    add('computer','Sit at the computer',[-.39,1.74,1.23],.28,1.7,mugRegion)
    add('door',open?'Close door':'Open door',doorPoint(),.52,1.96,!open||Math.abs(y+2.7)>.58)
  }
  candidates.sort((a,b)=>a.score-b.score)
  return candidates[0]||null
}
function notify(text){
  clearTimeout(noticeTimer);footer.textContent=text
  noticeTimer=setTimeout(help,1800)
}
const fade=$('#fade'),ending=$('#ending')
function showEnding(immediate=false){
  if(endingShown)return
  endingShown=true;endingPending=true;keys.clear();releaseMouse()
  if(immediate){
    fade.style.transition='none';fade.classList.add('on');ending.hidden=false
    requestAnimationFrame(()=>{fade.style.transition='';$('#continue').focus()})
  }else{
    fade.classList.add('on')
    endingTimer=setTimeout(()=>{ending.hidden=false;$('#continue').focus()},1500)
  }
}
function continueExploring(){
  clearTimeout(endingTimer);ending.hidden=true;endingPending=false
  fade.classList.remove('on');pc.continueExploring();help();dirty=true
  if(document.pointerLockElement!==canvas&&canvas.requestPointerLock){
    try{
      const request=canvas.requestPointerLock()
      if(request?.catch)request.catch(()=>{})
    }catch{}
  }
}
$('#continue').onclick=continueExploring
function worldState(){
  return {muted,coffeeLevel,machineCoffeeLevel,coffeePouredAt,refillTime,custardCreams,
    storage:storageState.map(s=>s.open),aloeLifted,keyCollected,drawerUnlocked,filmsPlaced,hikingPlaced,goldfinchMoved,
    tapOn,waterLevel,washLevel,washed,draining,
    topLight,deskLight,lightTable,cabinetLight,pullLight,safelights,wallStage,open}
}
function persistWorld(){updateGameState('world',worldState())}
function applyWorldState(){
  const s=initialWorld,number=(key,fallback)=>Number.isFinite(s[key])?s[key]:fallback,
    bool=(key,fallback)=>typeof s[key]==='boolean'?s[key]:fallback
  muted=bool('muted',muted)
  coffeeLevel=clamp(number('coffeeLevel',coffeeLevel),0,1)
  machineCoffeeLevel=clamp(number('machineCoffeeLevel',machineCoffeeLevel),0,1)
  coffeePouredAt=number('coffeePouredAt',Date.now());refillTime=Math.max(0,number('refillTime',refillTime))
  custardCreams=clamp(number('custardCreams',custardCreams),0,1)
  aloeLifted=bool('aloeLifted',false);keyCollected=bool('keyCollected',false)
  drawerUnlocked=bool('drawerUnlocked',false);filmsPlaced=bool('filmsPlaced',false);hikingPlaced=bool('hikingPlaced',false);goldfinchMoved=bool('goldfinchMoved',false)
  tapOn=bool('tapOn',tapOn);waterLevel=clamp(number('waterLevel',waterLevel),0,1)
  washLevel=clamp(number('washLevel',washLevel),0,1);washed=bool('washed',washed);draining=bool('draining',draining)
  topLight=bool('topLight',topLight);deskLight=bool('deskLight',deskLight);lightTable=bool('lightTable',lightTable)
  cabinetLight=bool('cabinetLight',cabinetLight);pullLight=bool('pullLight',pullLight);open=bool('open',open)
  safelights=bool('safelights',true)
  wallStage=pc.mounted?INSERTED:clamp(number('wallStage',SEALED),SEALED,FOUND)
  rainLevel=wallStage>=DRY?0:1
  if(Array.isArray(s.storage))storageState.forEach((state,i)=>{
    state.open=!!s.storage[i];state.level=state.open?1:0;storageA[i*4]=state.level
  })
  if(!drawerUnlocked){storageState[LOCKED_DRAWER].open=false;storageState[LOCKED_DRAWER].level=0;storageA[LOCKED_DRAWER*4]=0}
  aloeLevel=+aloeLifted;goldfinchLevel=+goldfinchMoved
  if(note.lampAutomatic)deskLight=false
  lightLevel=+topLight;deskLightLevel=+deskLight;cabinetLightLevel=+cabinetLight;pullLightLevel=+pullLight
  angle=open?1.57:0;tapLevel=+tapOn;coffeeStreamLevel=refillTime>0?1:0
  if(tapOn)startWater()
}
function coffeeIsCold(){
  return (Date.now()-coffeePouredAt)/1000>=COFFEE_COLD_SECONDS
}
function drinkCoffee(){
  if(sipping)return
  if(coffeeLevel<=.05){notify('The mug is empty. Refill it at the coffee machine.');return}
  const cold=coffeeIsCold()
  coffeeLevel=Math.max(0,coffeeLevel-.34)
  playClip('slurp',.45,.8,.22)
  sipping=true
  setTimeout(()=>{sipping=false},800)
  notify(cold?'The coffee is cold. You drink it anyway.':coffeeLevel>0?'You drink the coffee. It is strong and bitter.':'The mug is empty. Refill it at the coffee machine.')
  dirty=true;persistWorld()
}
function refillCoffee(){
  if(refillTime>0)return
  if(coffeeLevel>=.99){notify('The mug is already full.');return}
  if(machineCoffeeLevel<=.05){notify('The coffee machine is empty.');return}
  refillTime=1.6;coffeePouredAt=Date.now();notify('Refilling the mug…');dirty=true;persistWorld()
}
function eatCustardCreams(){
  if(custardCreams<.5)return
  custardCreams=0
  playClip('eating',0,2.351,.65)
  dirty=true;persistWorld()
}
function interact(){
  const target=interaction()
  if(!target)return
  const id=target.id
  if(id.startsWith('storage')){
    const i=+id.slice(7),s=storageState[i]
    if(i===LOCKED_DRAWER&&!drawerUnlocked){
      if(!keyCollected){
        playClip('lamp-switch',1.91,.12,.25,effectsGain,0)
        notify('The drawer is locked. A small brass keyhole sits below the handle.')
      }else{
        drawerUnlocked=true;s.open=true
        playClip('lamp-switch',.405,.16,.35,effectsGain,0)
        notify('The brass key fits. You unlock the drawer below the map.')
      }
    }else{
      s.open=!s.open
      notify((s.open?'Opened':'Closed')+' the '+storage[i].label+'.')
    }
  }else if(id==='safe'){
    safelights=!safelights
  }else if(id==='beam'){
    readInscription()
  }else if(id==='stone'){
    wallStage=EXPOSED
    notify('There’s a sandwich bag tucked behind the stone.')
  }else if(id==='bag'){
    wallStage=FOUND
    playClip('photo-pickup',0,.4,.44)
    notify('A floppy disk. Someone’s written “Samps” on the label.')
  }else if(id==='disk'){
    wallStage=INSERTED;pc.insertDisk()
    notify('The disk clicks into place.')
  }else if(id==='tap'){
    setTap(!tapOn)
  }else if(id==='basin'){
    if(waterLevel>=.55){
      washed=true;washLevel=1;setTap(false);draining=true
      playClip('washing-hands',17.85,1.82,3,sinkGain)
      notify('Face washed. The tap is off and the basin is draining.')
    }else setTap(!tapOn)
  }else if(id==='phone'){
    phoneHeld=!phoneHeld
    keys.clear()
    const dead=pc.chapter>=3
    setPhoneTone(phoneHeld&&!dead)
    if(phoneHeld&&dead)note.checkLine()
    notify(phoneHeld?(dead?'The line is dead.':'You hear a dial tone.'):
      note.needsEntry?'You replace the handset. Better note the time.':'You replace the handset.')
  }else if(id==='kirk'){
    note.readMap();note.examine(pc.time,3,true)
  }else if(id==='note'){
    note.examine(pc.time,target.item)
  }else if(id==='photo'){
    photoHeld=!photoHeld
    if(photoHeld){
      playClip('photo-pickup',0,.4,.55)
      if(document.pointerLockElement!==canvas&&canvas.requestPointerLock){
        try{
          const request=canvas.requestPointerLock()
          if(request?.catch)request.catch(()=>{})
        }catch{}
      }
    }
    notify(photoHeld?'You pick up the photograph of Abi with the goldfinch.':'You put the photograph back.')
  }else if(id==='aloe'){
    aloeLifted=!aloeLifted
    notify(aloeLifted?'A small brass key was hidden beneath the aloe vera pot.':'You flip the aloe vera pot back upright.')
  }else if(id==='drawerKey'){
    keyCollected=true;aloeLifted=false
    playClip('photo-pickup',0,.4,.55)
    notify('You take the small brass key from beneath the pot.')
  }else if(id==='films'){
    filmsPlaced=true
    playClip('photo-pickup',0,.4,.55)
    notify('You place the film positives on the light table.')
  }else if(id==='hikingFilms'){
    hikingPlaced=true
    playClip('photo-pickup',0,.4,.55)
    notify('You unclip the hiking positives and place them under the loupe.')
  }else if(id==='goldfinch'){
    goldfinchMoved=true
    playClip('photo-pickup',0,.4,.55)
    notify('A keepsake from the bird sanctuary gift shop')
  }else if(id==='binoculars'){
    binocularView=!binocularView
    if(binocularView){
      // Every raise starts on the flock; subsequent dragging pans freely.
      lookYaw=-.12
      lookPitch=.19-(pc.close?-.021:-.296)
    }
    notify(binocularView?'You raise the binoculars toward the lake.':'You lower the binoculars.')
  }else if(id==='custardCreams')eatCustardCreams()
  else if(id==='mug')drinkCoffee()
  else if(id==='machine')refillCoffee()
  else if(id==='lamp'){
    if(note.lampAutomatic){notify(note.transmitting?'The lamp is transmitting.':'Listening for a reply.');return}
    if(canTransmit()&&note.transmit())lastAutoLamp=null
    else deskLight=!deskLight
  }
  else if(id==='cabinetLamp')cabinetLight=!cabinetLight
  else if(id==='loupe')useLoupe(true,target.index,target.hiking)
  else if(id==='lightTable')lightTable=!lightTable
  else if(id==='pullLight'){pullLight=!pullLight;notify(pullLight?'The pull light clicks on.':'The pull light clicks off.')}
  else if(id==='light')topLight=!topLight
  else if(id==='computer'){
    if(desk)zoom()
    else{
      desk=true;keys.clear();document.body.classList.add('desk');lookYaw=lookPitch=0
      pc.enter();help()
    }
  }else if(id==='door')open=!open
  // Start at the recorded transients without an attack ramp, so toggles click immediately.
  const lampOn={lamp:deskLight,cabinetLamp:cabinetLight,lightTable,pullLight,light:topLight,safe:safelights}[id]
  if(lampOn!==undefined&&!(id==='lamp'&&note.lampAutomatic))playClip('lamp-switch',lampOn?.405:1.91,.24,.42,effectsGain,0)
  dirty=true;persistWorld()
}
function computerShortcut(){if(interaction()?.id==='computer')zoom()}
function resumeMessage(){
  const saved=readGameState(),chapter=pc.chapter,findings=saved.evidence?.findings||{},telephone=saved.evidence?.telephone||{}
  if(note.complete)return 'The reply has been received. The station is yours to explore.'
  if(chapter>=6){
    if(note.transmitting)return 'The desk lamp is transmitting KIRKS HEAD. Watch the left-hand fells for an answer.'
    if(note.transmitted||note.replying)return 'KIRKS HEAD has been sent. Watch the left-hand fells for the green reply.'
    if(!note.morseReady)return 'Fieldbook → Morse Code may explain how the desk lamp can call across the lake.'
    return 'With the cabin lights off, the desk lamp is ready to transmit KIRKS HEAD.'
  }
  if(chapter===5){
    if(note.grahamAnnotated)return 'Graham’s annotation is ready. Pin his printout to the corkboard.'
    if(note.grahamReady)return 'Graham’s printout is in the tray. Kirk Head on the survey chart may show where to annotate it.'
    if(note.grahamPrintStatus==='Printing…')return 'Graham’s printout is on its way. The survey chart marks Kirk Head at grid 1106.'
    return 'Graham Sampson’s “A distant boom” entry is waiting in Fieldbook.'
  }
  if(chapter===4){
    if(pc.mounted)return 'Samps is available on the computer. Graham’s Fieldbook and recordings may explain the boom.'
    return 'The crossbeam and the outside wall may reveal more now that the decoded message is pinned.'
  }
  if(chapter===3){
    if(findings.transcribed)return 'The decoded message is ready to pin to the corkboard.'
    if(findings.lookup)return 'Watch the upper red lamp through the binoculars. Its Morse message is waiting to be transcribed.'
    if(telephone.stage==='pinned')return 'Watch the upper red lamp through the binoculars. Its Morse message is already transmitting.'
    if(['written','revealed'].includes(telephone.stage))return 'The notepad may still hold an earlier message. Reveal it and pin what you find.'
    return 'The wall phone is waiting. Check the line, then record the Pip OS time on the notepad.'
  }
  if(chapter===2){
    if(findings.dark)return 'The village lights are out. OST document 342.A on Connect may explain what happens next.'
    if(findings.report)return 'The report is pinned. Watch the village lights and check Connect for OST document 342.A.'
    if(note.printStatus==='In output tray')return 'The blackout report is in the output tray. Annotate it and pin it to the corkboard.'
    if(note.printStatus==='Printing…')return 'The blackout report is printing. Collect it from the output tray when it finishes.'
    return 'Connect’s FOS Research Archive may explain the Audius warning. Its Files contain a blackout report.'
  }
  if(saved.story?.startedAt)return 'The Audius warning is due soon. Watch the computer, or explore the room while you wait.'
  return 'Return to the computer. Your emails and the Audius seismometers are waiting.'
}
function hintProgress(){
  const saved=readGameState(),world=saved.world||{},computer=saved.computer||{}
  return JSON.stringify([resumeMessage(),saved.story,saved.evidence,pc.chapter,pc.mounted,computer.page,computer.mailRead,
    world.wallStage,world.aloeLifted,world.keyCollected,world.drawerUnlocked,world.filmsPlaced,world.hikingPlaced,world.goldfinchMoved])
}
function clearHint(){
  hintButton.hidden=true;hintPanel.hidden=true
  hintButton.ariaExpanded='false';hintButton.ariaLabel='Show a clue';hintButton.title='Show a clue'
}
function resetHint(){
  lastProgressAt=Date.now();clearHint()
}
function updateHint(t){
  if(t-lastHintCheck<1000)return
  lastHintCheck=t
  const progress=hintProgress()
  if(progress!==lastHintProgress){lastHintProgress=progress;resetHint()}
  if(!welcome.hidden||endingPending||note.active||!loupe.hidden||document.hidden||note.complete){clearHint();return}
  if(Date.now()-lastProgressAt<HINT_DELAY){clearHint();return}
  hintButton.hidden=false
}
hintButton.onclick=()=>{
  const open=hintPanel.hidden
  hintPanel.textContent=resumeMessage()
  hintPanel.hidden=!open
  hintButton.ariaExpanded=String(open)
  hintButton.ariaLabel=open?'Hide clue':'Show a clue';hintButton.title=hintButton.ariaLabel
}
function begin(){
  updateGameState('welcome',{begun:true})
  pc.startWarning()
  welcome.hidden=true;keys.clear();drag=null;help();dirty=true
  lastHintProgress=hintProgress();resetHint()
}
$('#begin').onclick=begin
function help(){
  document.body.classList.toggle('leaned',desk&&pc.close)
  if(phoneHeld){footer.innerHTML='<div class="keys"><kbd>E</kbd> Put the phone back</div>';return}
  if(photoHeld){footer.innerHTML='<div class="keys"><kbd>E</kbd> Put down photograph</div>';return}
  footer.innerHTML=desk?`<div class="keys">${pc.close?'Mouse: Pip OS':'Click for mouse look'}</div><div class="keys" id="zoom"><kbd>E</kbd> ${pc.close?'Lean back':'Lean in'}</div><div class="keys" id="stand"><kbd>X</kbd> Stand up</div>`:walkHelp
  if(desk){
    $('#zoom').onclick=computerShortcut
    $('#stand').onclick=stand
  }
}
function zoom(){pc.zoom();if(pc.close)releaseMouse();help();dirty=true}
function stand(){
  if(photoHeld||phoneHeld)return
  pc.enter()
  binocularView=false
  desk=false;document.body.classList.remove('desk','leaned')
  help();dirty=true;canvas.style.cursor=''
  if(document.pointerLockElement!==canvas&&canvas.requestPointerLock){
    try{
      const request=canvas.requestPointerLock()
      if(request?.catch)request.catch(()=>{})
    }catch{}
  }
}
function allowed(x,y){
  if(y< -3.06)return x> -4.1&&x<4.18-.18*y&&y> -11
  if(y< -2.09)return angle>1.28&&x>.71&&x<1.405
  if(Math.abs(x)>3.05||y>1.11)return false
  if(angle>.2&&x>.24&&x<.71&&y< -1.35)return false
  return ![[-.87,.09,.31,1.22],[-3.5,-2.55,-1.5,.8],
    [2.64,3.5,-2.46,-.05],[2.86,3.5,-.02,1.30]].some(([l,r,b,t])=>x>l&&x<r&&y>b&&y<t)
}
function move(dt){
  if(!welcome.hidden||endingPending||photoHeld||phoneHeld)return
  const key=k=>+keys.has(k)
  const u=key('KeyW')+key('ArrowUp')-key('KeyS')-key('ArrowDown'),v=key('KeyD')-key('KeyA')
  const turn=key('ArrowRight')-key('ArrowLeft')
  if(turn){camera.yaw+=turn*dt*1.8;dirty=true}
  if(!u&&!v)return
  const p=camera.pos,a=camera.yaw,s=dt*(p[1]<-3?2.45:1.76)/Math.hypot(u,v)
  let x=p[0]+s*(Math.sin(a)*u+Math.cos(a)*v),y=p[1]+s*(Math.cos(a)*u-Math.sin(a)*v)
  const blocked= !allowed(p[0],y)&&Math.abs(y-p[1])>2*Math.abs(x-p[0])
  if(!blocked&&allowed(x,p[1]))p[0]=x
  if(allowed(p[0],y))p[1]=y
  const target=1.59+(p[1]<-3.5?ground(...p)+.06:0)
  p[2]+=(target-p[2])*Math.min(1,dt*10)
  dirty=true
}
let last=0,sit=linked?0:1,lean=0,lookYaw=0,lookPitch=0,lastDraw=0,lastInside=null,lastWorldSave=0
let visionZoom=1
function setVisionZoom(zoom,event){
  if(!welcome.hidden||endingPending||note.active)return
  if(!loupe.hidden){if(magnified!==(zoom===2))magnify(zoom===2,event);return}
  if(binocularView||visionZoom===zoom)return
  visionZoom=zoom
  dirty=true
}
// Chromium and Firefox expose trackpad pinch as Ctrl+wheel; Safari uses GestureEvent.
window.addEventListener('wheel',e=>{
  if(!e.ctrlKey)return
  e.preventDefault()
  if(e.deltaY)setVisionZoom(e.deltaY<0?2:1,e)
},{passive:false})
for(const type of ['gesturestart','gesturechange','gestureend']){
  window.addEventListener(type,e=>{
    e.preventDefault()
    if(type==='gesturechange'&&Math.abs(e.scale-1)>.01)setVisionZoom(e.scale>1?2:1,e)
  },{passive:false})
}
function viewpoint(){
  if(!sit)return {...camera,fov:camera.fov/visionZoom}
  const mix=(a,b,t)=>a+(b-a)*t
  const t=sit*sit*(3-2*sit),u=lean*lean*(3-2*lean),look=1-u
  const aspect=canvas.width/canvas.height
  const seat=[-.39,mix(.808,1.15,u),mix(1.374,1.25,u)]
  return {
    pos:seat.map((v,i)=>mix(camera.pos[i],v,t)),
    yaw:mix(Math.atan2(Math.sin(camera.yaw),Math.cos(camera.yaw)),lookYaw*look,t),
    pitch:mix(camera.pitch,mix(-.296,-.021,u)+lookPitch*look,t),
    fov:mix(camera.fov,mix(Math.max(.489,.727/aspect),Math.max(.385,.516/aspect),u),t)*mix(1/visionZoom,.45,opticLevel)
  }
}
let thunderIn=55+Math.random()*65
function frame(t){
  const dt=Math.min(.09,(t-last)/1000);last=t
  if(wallStage===SEALED&&!muted&&!document.hidden&&(thunderIn-=dt)<=0){
    thunder=playClip('thunder',0,23,lastInside?.16:.33)
    thunderIn=95+Math.random()*165
  }
  const aim=viewpoint()
  const dark=pc.chapter>=4&&lightsOut()
  inscription=clamp(inscription+(dark?.85:-4)*dt,0,1)
  if(wallStage===SEALED){
    const reading=dark&&!desk&&!sit&&!phoneHeld&&!photoHeld&&!note.active&&loupe.hidden&&facingInscription(aim)
    readingTime=reading?readingTime+dt:0
    if(readingTime>=1.2)readInscription()
  }else rainLevel=Math.max(0,rainLevel-dt*.65)
  note.update(dt,!document.hidden&&binocularView&&opticLevel===1&&Math.hypot(aim.yaw-.15,aim.pitch-.17)<.085,pc.chapter,loupe.hidden&&!photoHeld&&!phoneHeld&&!endingPending)
  if(note.lampAutomatic){
    deskLight=!!note.lampFlash
    if(lastAutoLamp!==null&&lastAutoLamp!==deskLight)playClip('lamp-switch',deskLight?.405:1.91,.12,.25,effectsGain,0)
    lastAutoLamp=deskLight
  }else lastAutoLamp=null
  if(note.complete&&!pc.endingDismissed)showEnding()
  updateHint(t)
  if(t-lastWorldSave>1000){persistWorld();lastWorldSave=t}
  if(note.active)note.tick(dt,keys.has('Space'))
  else if(!desk&&!sit&&loupe.hidden)move(dt)
  const seated=+desk,close=+(desk&&pc.close)
  if(sit!==seated||lean!==close){
    sit+=clamp(seated-sit,-dt*2,dt*2)
    lean+=clamp(close-lean,-dt*3,dt*3)
    dirty=true
  }
  const target=open?1.57:0
  if(angle!==target){angle+=clamp(target-angle,-dt*2.5,dt*2.5);dirty=true}
  const lightTarget=+topLight
  if(lightLevel!==lightTarget){lightLevel+=clamp(lightTarget-lightLevel,-dt*4,dt*4);dirty=true}
  const deskLightTarget=+deskLight,deskLightSpeed=note.lampAutomatic?18:4
  if(deskLightLevel!==deskLightTarget){deskLightLevel+=clamp(deskLightTarget-deskLightLevel,-dt*deskLightSpeed,dt*deskLightSpeed);dirty=true}
  const cabinetLightTarget=+cabinetLight
  if(cabinetLightLevel!==cabinetLightTarget){cabinetLightLevel+=clamp(cabinetLightTarget-cabinetLightLevel,-dt*4,dt*4);dirty=true}
  const pullLightTarget=+pullLight
  if(pullLightLevel!==pullLightTarget){pullLightLevel+=clamp(pullLightTarget-pullLightLevel,-dt*5,dt*5);dirty=true}
  const photoTarget=+photoHeld
  if(photoLevel!==photoTarget){photoLevel+=clamp(photoTarget-photoLevel,-dt*5,dt*5);dirty=true}
  const aloeTarget=+aloeLifted
  if(aloeLevel!==aloeTarget){aloeLevel+=clamp(aloeTarget-aloeLevel,-dt*1.7,dt*1.7);dirty=true}
  const goldfinchTarget=+goldfinchMoved
  if(goldfinchLevel!==goldfinchTarget){goldfinchLevel+=clamp(goldfinchTarget-goldfinchLevel,-dt*2.8,dt*2.8);dirty=true}
  const phoneTarget=+phoneHeld
  if(phoneLevel!==phoneTarget){phoneLevel+=clamp(phoneTarget-phoneLevel,-dt*5,dt*5);dirty=true}
  const opticTarget=+binocularView
  if(opticLevel!==opticTarget){opticLevel+=clamp(opticTarget-opticLevel,-dt*4,dt*4);dirty=true}
  const tapTarget=+tapOn
  if(tapLevel!==tapTarget){tapLevel+=clamp(tapTarget-tapLevel,-dt*5,dt*5);dirty=true}
  if(tapOn&&waterLevel<1){waterLevel=Math.min(1,waterLevel+dt*.22);dirty=true}
  if(draining){
    waterLevel=Math.max(0,waterLevel-dt*.75);dirty=true
    if(waterLevel===0)draining=false
  }
  if(washLevel>0){washLevel=Math.max(0,washLevel-dt*.55);dirty=true}
  if(refillTime>0){
    const step=Math.min(dt,refillTime),amount=Math.min(step*.75,1-coffeeLevel)
    coffeeLevel+=amount;machineCoffeeLevel=Math.max(0,machineCoffeeLevel-amount*.4)
    refillTime=Math.max(0,refillTime-dt);dirty=true
    if(refillTime===0)notify('The mug is full.')
  }
  const coffeeStreamTarget=refillTime>0?1:0
  if(coffeeStreamLevel!==coffeeStreamTarget){coffeeStreamLevel+=clamp(coffeeStreamTarget-coffeeStreamLevel,-dt*6,dt*6);dirty=true}
  for(let i=0;i<storageState.length;i++){
    const s=storageState[i],goal=+s.open
    if(s.level!==goal){s.level+=clamp(goal-s.level,-dt*3,dt*3);dirty=true}
    storageA[i*4]=s.level
  }
  const inside=camera.pos[1]>-2.7
  if(inside!==lastInside){lastInside=inside;tuneAmbient()}
  if(!document.hidden&&(dirty||t-lastDraw>=32)){
    document.body.classList.toggle('inside',inside)
    const storyTarget=interaction()
    if(storyTarget?.id==='kirk')note.readMap()
    const label=storyTarget?storyTarget.label:'';action.hidden=!label
    if(label)action.innerHTML='<kbd>E</kbd>'+label
    const view=viewpoint()
    tuneSink(view.pos)
    scene.draw(view,angle,desk,lightLevel,{wallStage,rainLevel,inscription,safelights:+safelights,deskLight:deskLightLevel,cabinetLight:cabinetLightLevel,pullLight:pullLightLevel,lightTable:+lightTable,aloeLift:aloeLevel,keyCollected:+keyCollected,filmsPlaced:+filmsPlaced,hikingPlaced:+hikingPlaced,goldfinchMoved:goldfinchLevel,photoHeld:photoLevel,phoneHeld:phoneLevel,optic:opticLevel,tap:tapLevel,water:waterLevel,wash:washLevel,coffee:coffeeLevel,machineCoffee:machineCoffeeLevel,coffeeStream:coffeeStreamLevel,custardCreams,storageA,storageB})
    dirty=false;lastDraw=t
  }
  requestAnimationFrame(frame)
}
async function start(){
  if(!gl||!window.DecompressionStream)throw Error('Please use a current browser with WebGL 2 enabled.')
  resize()
   note=await evidenceBoard({
     play:playClip,notify,
     refresh(){scene.refreshPaper();pc.refreshFiles();dirty=true},
     rustle:()=>playClip('photo-pickup',0,.4,.55),
     open(){
       keys.clear();drag=null;releaseMouse()
     },
     close(){
       scene.refreshPaper();keys.clear();help();dirty=true
       if(document.pointerLockElement!==canvas){
         try{canvas.requestPointerLock?.()?.catch?.(()=>{})}catch{}
       }
     }
   })
   pc=await computer(changed=>{if(changed)scene.refresh();dirty=true},computerWarning,note,()=>{
     if(phoneHeld){setPhoneTone(false);note.checkLine()}
     notify('The computer reports a lost connection.')
   })
   note.prepareSignal(pc.morse)
   scene=await world(gl,pc.screen,note)
   applyWorldState()
   pc.start()
   if(desk){document.body.classList.add('desk');pc.enter()}
   pc.mute(muted)
   if(note.complete&&!pc.endingDismissed)showEnding(true)
   help()
  onresize=resize
  window.onkeydown=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(endingPending)return
    if(!welcome.hidden)return
    if(note.active){
      if(e.code==='Space'){e.preventDefault();keys.add('Space')}
      return
    }
    if(e.repeat)return
    if(!loupe.hidden){
      if(e.code==='KeyE'||e.code==='Escape')useLoupe(false)
      else if(e.code==='ArrowLeft')showSlide(slide-1)
      else if(e.code==='ArrowRight')showSlide(slide+1)
      else if(e.code==='KeyZ')magnify(!magnified)
      return
    }
    if(phoneHeld){
      if(e.code==='KeyE')interact()
      return
    }
    if(photoHeld&&e.code!=='KeyE')return
    if(desk){
      if(e.code==='KeyX')stand()
      else if(e.code==='KeyE')interact()
      else if(e.code==='Backspace'){if(interaction()?.id==='computer')pc.back()}
    }else if(e.code==='KeyE')interact()
    else keys.add(e.code)
  }
  window.onkeyup=e=>keys.delete(e.code)
  window.onblur=()=>{keys.clear();drag=null}
  addEventListener('pagehide',persistWorld)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persistWorld()})
  document.onpointerlockchange=()=>{keys.clear();drag=null;dirty=true}
  document.onmousemove=e=>{
    if(endingPending)return
    if(document.pointerLockElement!==canvas||(!canMouseLook()&&!photoHeld))return
    if(desk){
      lookYaw=clamp(lookYaw+e.movementX*.005,-1.45,1.45)
      lookPitch=clamp(lookPitch-e.movementY*.005,-.75,.65)
    }else{
      camera.yaw+=e.movementX*.005
      camera.pitch=clamp(camera.pitch-e.movementY*.005,-1.36,1.36)
    }
    if(drag&&Math.hypot(e.movementX,e.movementY)>3)drag.moved=true
    dirty=true
  }
  canvas.onpointerdown=e=>{
    if(!welcome.hidden||endingPending||e.button!==0)return
    if(canMouseLook()&&canvas.requestPointerLock){
      if(document.pointerLockElement!==canvas){
        drag=null
        try{
          const request=canvas.requestPointerLock()
          if(request?.catch)request.catch(()=>{})
        }catch{}
        return
      }
      drag={x:e.clientX,y:e.clientY,moved:false}
      return
    }
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,moved:false}
  }
  canvas.onpointermove=e=>{
    if(document.pointerLockElement===canvas)return
    if(desk&&!drag){
      if(pc.close&&!photoHeld){
        const point=scene.pick(e),hit=point?pc.hover(point):pc.hover(null)
        canvas.style.cursor=hit?'pointer':'default';return
      }
      canvas.style.cursor=photoHeld?(heldPhotoHit(e)?'pointer':'default'):(interaction()?'pointer':'default');return
    }
    if(!drag)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<3)return
    if(desk&&(!pc.close||photoHeld)){
      lookYaw=clamp(lookYaw+dx*.005,-1.45,1.45)
      lookPitch=clamp(lookPitch-dy*.005,-.75,.65)
    }else if(!desk){
      camera.yaw+=dx*.005;camera.pitch=clamp(camera.pitch-dy*.005,-1.36,1.36)
    }
    drag={x:e.clientX,y:e.clientY,moved:true};dirty=true
  }
  canvas.onpointerup=e=>{
    if(drag&&!drag.moved){
      if(photoHeld){
        const hit=document.pointerLockElement===canvas?interaction()?.id==='photo':heldPhotoHit(e)
        if(hit){interact();if(desk)help()}
      }else if(desk){
        const target=interaction(),point=target?.id==='computer'&&pc.close?scene.pick(e):null
        if(point)pc.hit(point,true);else interact()
        help()
      }else interact()
    }
    drag=null
  }
  canvas.onpointercancel=()=>drag=null
  canvas.onpointerleave=()=>{if(desk&&pc.close)pc.hover(null)}
  action.onclick=interact
  $('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
   $('#audio').onclick=()=>{
     muted=!muted;pc.mute(muted);warning.muted=muted;tuneAmbient();persistWorld()
    $('#waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14')
     $('#audio').ariaLabel=muted?'Unmute audio':'Mute audio'
   }
   $('#waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14')
   $('#audio').ariaLabel=muted?'Unmute audio':'Mute audio'
   addEventListener('pointerdown',playAmbient,{passive:true})
  addEventListener('keydown',playAmbient)
  tuneAmbient(true);playAmbient()
  if(!linked&&!endingPending){
    if(hasBegun){
      $('#welcome-intro').textContent=resumeMessage()
      $('#begin').textContent='Continue'
    }
    welcome.hidden=false
    $('#begin').focus()
  }
  if(linked)pc.startWarning()
  lastHintProgress=hintProgress();resetHint()
  requestAnimationFrame(frame)
}
start().catch(e=>{footer.textContent=e.message;console.error(e)})
