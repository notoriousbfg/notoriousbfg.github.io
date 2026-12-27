import {readGameState,updateGameState} from './state.js'
import {image} from './render.js'

const BLACKOUT_DELAY=2400

export async function evidenceBoard({open,close,rustle,play,notify,refresh}){
  const [cover,blank,writing,printed,marked,signal,grahamPrinted,grahamMarked]=await Promise.all(['notebook.png','phone-paper.png','phone-writing.png','blackout-print.png','blackout-marked.png','signal-note.png','graham-print.png','graham-marked.png'].map(name=>image(name+'?v=2')))
  const dialog=document.querySelector('#note'),paper=document.querySelector('#paper')
  const hint=document.querySelector('#hint'),take=document.querySelector('#takeNote'),put=document.querySelector('#closeNote')
  const pad=paper.cloneNode(),graphite=paper.cloneNode(),mask=paper.cloneNode(),layer=paper.cloneNode()
  const ctx=paper.getContext('2d'),shade=graphite.getContext('2d'),brush=mask.getContext('2d'),ink=layer.getContext('2d')
  const saved=readGameState(),progress=saved.evidence?.findings||{},graham=saved.evidence?.graham||{}
  const state=saved.evidence?.telephone||{stage:'unchecked'}
  // Preserve old rubbings, but introduce them only when Peter checks the dead line.
  if(saved.story?.chapter<3&&state.stage!=='unchecked'){
    progress.previousStage=state.stage
    state.stage='unchecked'
  }
  if(state.stage==='carried')state.stage='revealed'
  const save=story=>updateGameState('evidence',{telephone:state,findings:progress,graham},story)
  const report=document.createElement('canvas'),grahamReport=document.createElement('canvas')
  report.width=1024;report.height=1448;grahamReport.width=1024;grahamReport.height=1448
  const drawReport=()=>report.getContext('2d').drawImage(progress.marked?marked:printed,0,0)
  const drawGrahamReport=()=>grahamReport.getContext('2d').drawImage(graham.marked?grahamMarked:grahamPrinted,0,0)
  drawReport();drawGrahamReport()
  const preview=document.querySelector('#preview'),caption=document.querySelector('#decoded')
  let item=1,review=false,busy=false
  const pinned=i=>[progress.report,state.stage==='pinned',progress.signal,graham.pinned][i]
  const inTray=()=>progress.ready&&!progress.report
  const grahamInTray=()=>graham.ready&&!graham.pinned
  const message='LIGHTS OUT',outgoingMessage='KIRKS HEAD',incomingMessage='MEET'
  let transmission='',ends=[],watch=progress.watch||0
  let outgoing={flashes:[],letters:[],duration:0},incoming={flashes:[],letters:[],duration:0}
  function sequence(text,morse){
    const flashes=[],letters=[]
    let cursor=.45
    for(const char of text){
      if(char===' '){cursor+=4*.19;continue}
      let end=cursor
      for(const [index,symbol] of [...morse[char]].entries()){
        if(index)cursor+=.19
        const duration=(symbol==='.'?1:3)*.19
        flashes.push({start:cursor,end:cursor+duration})
        cursor+=duration;end=cursor
      }
      letters.push({char,end});cursor+=3*.19
    }
    return {flashes,letters,duration:cursor}
  }
  const flashAt=(sequence,time)=>sequence.flashes.some(flash=>time>=flash.start&&time<flash.end)?1:0
  const letterCount=(sequence,time)=>sequence.letters.filter(letter=>letter.end<=time).length
  function prepareSignal(morse){
    for(const c of message){
      if(c===' '){transmission+='0000';continue}
      transmission+=[...morse[c]].map(s=>s==='.'?'1':'111').join('0')+'000'
      ends.push(transmission.length-2)
    }
    transmission+='0000'
    outgoing=sequence(outgoingMessage,morse);incoming=sequence(incomingMessage,morse)
  }
  const decoded=()=>ends.length>0&&watch>=ends.at(-1)
  function pin(){
    let story
    if(item===0){
      progress.report=true;progress.boomAt=Date.now()+4000
    }else if(item===1)state.stage='pinned'
    else if(item===2){progress.signal=true;delete progress.writeAt}
    else if(item===3){
      if(!graham.marked)return
      graham.pinned=true;story={chapter:6}
    }
    paint();save(story);refresh()
    notify(item===0?'You pin the report to the corkboard.':item===3?'You pin Graham’s printout to the corkboard.':'You pin the note to the corkboard.')
  }
  const cells=new Set(state.cells||[])
  let last=null,sweep=0

  // A fixed graphite grain keeps the same rubbing on the pad and the pinboard.
  let seed=416
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(let i=0;i<3400;i++){
    const x=18+random()*375,y=309+random()*298
    shade.strokeStyle=`rgba(44,42,42,${.08+random()*.32})`
    shade.lineWidth=.5+random()*2
    shade.beginPath();shade.moveTo(x,y);shade.lineTo(x+35+random()*58,y-13-random()*16);shade.stroke()
  }
  shade.globalCompositeOperation='destination-out'
  shade.drawImage(writing,0,130,512,330,0,265,512,330)
  function paint(){
    ctx.drawImage(blank,0,0)
    if(state.time){
      ctx.drawImage(writing,0,0,230,48,52,148,230,48)
      let x=279
      for(const digit of state.time){
        const col=digit===':'?10:Number(digit)
        ctx.drawImage(writing,col*28,54,28,48,x,143,28,48)
        x+=digit===':'?18:25
      }
      // Just enough relief to catch the eye before pencil is applied.
      ctx.globalAlpha=.14
      ctx.drawImage(writing,0,130,512,330,0,266,512,330)
      ctx.globalAlpha=1
      ink.clearRect(0,0,512,768)
      ink.drawImage(graphite,0,0)
      ink.globalCompositeOperation='destination-in'
      ink.drawImage(mask,0,0)
      ink.globalCompositeOperation='source-over'
      ctx.drawImage(layer,0,0)
    }
    const page=state.stage==='pinned'?(progress.transcribed&&!progress.signal?signal:blank):
      state.stage==='unchecked'||!state.time?cover:paper
    pad.getContext('2d').drawImage(page,0,0)
  }
  function stamp(id){
    const x=(id%32)*16+8,y=Math.floor(id/32)*16+8
    const edge=brush.createRadialGradient(x,y,22,x,y,46)
    edge.addColorStop(0,'black');edge.addColorStop(1,'transparent')
    brush.fillStyle=edge;brush.fillRect(x-46,y-46,92,92)
  }
  if((progress.previousStage||state.stage)==='written')cells.forEach(stamp)
  else if(state.time)brush.fillRect(0,0,512,768)
  paint()

  function controls(){
    const rubbing=item===1&&state.stage==='written',printout=item===0||item===3
    dialog.classList.toggle('loose',review||printout)
    dialog.classList.toggle('report',printout)
    dialog.ariaLabel=['Planned seismometer blackout','Telephone note','Decoded message','Graham Sampson’s fieldbook note'][item]
    paper.style.display=item===1?'block':'none'
    preview.hidden=item===1
    const source=item===2?signal:item===3?(graham.marked?grahamMarked:grahamPrinted):(progress.marked?marked:printed)
    if(item!==1)preview.src=source.src
    dialog.classList.toggle('rubbing',rubbing)
    hint.textContent=rubbing?'Faint impressions. Drag the pencil over the paper or hold Space.':''
    take.hidden=review||rubbing||(item===3&&!graham.marked)
    put.querySelector('span').textContent=review?'Pin back on the board':'Put down'
    put.querySelector('kbd').textContent=review?'E':'Esc'
  }
  function rub(x,y){
    if(item!==1||state.stage!=='written')return
    const [ax,ay]=last||[x,y],steps=Math.max(1,Math.ceil(Math.hypot(x-ax,y-ay)/9))
    last=[x,y]
    const before=cells.size
    for(let i=1;i<=steps;i++){
      const u=ax+(x-ax)*i/steps,v=ay+(y-ay)*i/steps
      if(u<0||u>=512||v<250||v>668)continue
      const id=Math.floor(v/16)*32+Math.floor(u/16)
      if(!cells.has(id)){cells.add(id);stamp(id)}
    }
    if(before===cells.size)return
    // Require passes over all three lines, but don't demand pixel-perfect tracing.
    const complete=[326,416,506].every(y=>{
      const row=brush.getImageData(70,y,276,1).data
      let covered=0
      for(let i=3;i<row.length;i+=4)if(row[i]>96)covered++
      return covered>200
    })
    if(complete){
      state.stage='revealed';delete state.cells
      brush.fillStyle='black';brush.fillRect(0,0,512,768)
      controls()
    }else state.cells=[...cells]
    paint();save()
  }
  function pencil(e){
    const rect=paper.getBoundingClientRect()
    rub((e.clientX-rect.left)*512/rect.width,(e.clientY-rect.top)*768/rect.height)
  }
  paper.onpointerdown=e=>{
    if(e.button!==0||state.stage!=='written')return
    paper.setPointerCapture(e.pointerId);last=null;pencil(e)
  }
  paper.onpointermove=e=>{if(paper.hasPointerCapture(e.pointerId))pencil(e)}
  paper.onlostpointercapture=()=>{last=null}
  function finish(commit=false){
    if(busy||dialog.hidden)return
    if(commit&&!take.hidden)pin()
    else if(item===2&&progress.transcribed&&!progress.signal){
      progress.pinDeclined=true;delete progress.writeAt;save()
    }
    dialog.hidden=true;last=null;rustle();close()
  }
  take.onclick=()=>finish(true)
  put.onclick=()=>finish()
  dialog.onkeydown=e=>{
    if(e.code==='Escape'||e.code==='KeyE')e.stopPropagation()
    if(e.code==='Space'&&state.stage==='written')e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape'||e.code==='KeyE')finish(e.code==='KeyE')
  }
  return {
    pad,paper,report,grahamReport,signal,prepareSignal,
    get dark(){return !!progress.dark},
    get secondsSinceBoom(){
      // The pending blackout also records when the boom sounded in older saves.
      if(progress.darkAt)return Math.max(0,(Date.now()-progress.darkAt+BLACKOUT_DELAY)/1000)
      return progress.dark?Infinity:-1
    },
    get signalPinned(){return !!progress.signal},
    get visible(){
      const visible=[0,1,2].map(i=>+!!(pinned(i)&&(dialog.hidden||!(review&&item===i))))
      visible.push(+!!(inTray()&&(dialog.hidden||item!==0||review)))
      return visible
    },
    get grahamVisible(){
      return [+!!(grahamInTray()&&(dialog.hidden||item!==3||review)),
        +!!(graham.pinned&&(dialog.hidden||!(review&&item===3)))]
    },
    get printStatus(){
      return progress.report?'Pinned to corkboard':progress.ready?'In output tray':progress.readyAt?'Printing…':''
    },
    get grahamPrintStatus(){
      return graham.pinned?'Pinned to corkboard':graham.ready?'In output tray':graham.readyAt?'Printing…':''
    },
    get grahamReady(){return !!graham.ready},
    get grahamAnnotated(){return !!graham.marked},
    get grahamPinned(){return !!graham.pinned},
    get mapSeen(){return !!graham.mapSeen},
    get morseReady(){return !!progress.morseReady},
    get transmitting(){return !!progress.transmitAt&&!progress.transmitted},
    get transmitted(){return !!progress.transmitted},
    get replying(){return !!progress.replyAt&&!progress.complete},
    get lampAutomatic(){return this.transmitting||this.replying},
    get complete(){return !!progress.complete},
    get outgoingCount(){
      if(progress.transmitted)return outgoing.letters.length
      if(!progress.transmitAt)return 0
      return letterCount(outgoing,(Date.now()-progress.transmitAt)/1000)
    },
    get replyText(){
      if(progress.complete)return incomingMessage
      if(!progress.replyAt||Date.now()<progress.replyAt)return ''
      const count=letterCount(incoming,(Date.now()-progress.replyAt)/1000)
      let i=0
      return incomingMessage.replace(/[A-Z]/g,c=>i++<count?c:'_')
    },
    print(){
      if(progress.readyAt)return
      progress.readyAt=Date.now()+29352;save()
      play('printer',0,29.352,.68);notify('The printer starts up.')
    },
    printGraham(){
      if(graham.readyAt||graham.ready||graham.pinned)return
      graham.readyAt=Date.now()+29352;save()
      play('printer',0,29.352,.68);notify('The printer starts up.')
    },
    readMap(){
      if(!graham.ready||graham.mapSeen||graham.marked)return
      graham.mapSeen=true;save();refresh();notify('Kirk Head. Grid reference 1106.')
    },
    transmit(){
      if(!progress.morseReady||!outgoing.duration||progress.transmitAt||progress.transmitted)return false
      progress.transmitAt=Date.now();progress.outgoingCount=0
      save();refresh();notify('The desk lamp begins transmitting.')
      return true
    },
    lookup(chapter=1){
      if(chapter>=6){if(!progress.morseReady){progress.morseReady=true;save()}}
      else if(!progress.lookup){progress.lookup=true;save()}
    },
    update(dt,watching,chapter=1,promptAvailable=true){
      const now=Date.now()
      if(progress.readyAt&&!progress.ready&&now>=progress.readyAt){
        progress.ready=true;save();refresh();notify('The printout is in the tray.')
      }
      if(graham.readyAt&&!graham.ready&&now>=graham.readyAt){
        graham.ready=true;save();refresh();notify('Graham’s printout is in the tray.')
      }
      if(progress.boomAt&&now>=progress.boomAt){
        delete progress.boomAt
        progress.darkAt=now+BLACKOUT_DELAY
        save();play('boom',0,17,.36,undefined,0)
        notify('A boom rolls across the lake.')
      }
      if(progress.darkAt&&!progress.dark&&now>=progress.darkAt){
        progress.dark=true;save();refresh();notify('The village lights go out.')
      }
      this.flash=-1;this.lampFlash=0;this.replyFlash=0;caption.hidden=true
      if(chapter>=6){
        if(progress.transmitAt&&!progress.transmitted){
          const elapsed=(now-progress.transmitAt)/1000
          this.lampFlash=flashAt(outgoing,elapsed)
          const count=letterCount(outgoing,elapsed)
          if(count!==(progress.outgoingCount||0)){progress.outgoingCount=count;save();refresh()}
          if(elapsed>=outgoing.duration){
            progress.transmitted=true;progress.outgoingCount=outgoing.letters.length
            delete progress.transmitAt;progress.replyAt=now+2000
            this.lampFlash=0;save();refresh();notify('KIRKS HEAD has been transmitted.')
          }
        }
        if(progress.replyAt&&!progress.complete){
          const elapsed=(now-progress.replyAt)/1000
          if(elapsed>=0){
            this.replyFlash=flashAt(incoming,elapsed)
            const text=this.replyText
            if(text){caption.textContent=text;caption.style.color='#7dffa8';caption.hidden=false}
            if(elapsed>=incoming.duration){
              progress.complete=true;progress.completeAt=now
              delete progress.replyAt;this.replyFlash=0;caption.hidden=true
              save({complete:true});refresh();notify('A green light replies: MEET.')
            }
          }
        }
        return
      }
      if(!progress.dark||!pinned(1))return
      const reading=watching&&progress.lookup&&!progress.signal
      caption.hidden=!reading;caption.style.color='#fff8ea'
      let unit=performance.now()/190
      if(reading){
        if(!decoded()){
          watch+=dt/.19
          if(Math.floor(watch)!==Math.floor(progress.watch||0)||decoded()){progress.watch=watch;save()}
        }
        unit=watch
        const count=ends.filter(end=>end<=watch).length
        let i=0
        const text=message.replace(/[A-Z]/g,c=>i++<count?c:'_')
        if(caption.textContent!==text)caption.textContent=text
      }
      if(decoded()&&!progress.signal&&promptAvailable){
        if(!progress.transcribed&&!progress.writeAt&&!this.active){
          progress.writeAt=now+2000;save()
          play('pencil-writing',4,2,1.25);notify('Pencil scratches on paper.')
        }
        if(progress.writeAt&&now>=progress.writeAt&&!this.active){
          progress.transcribed=true;delete progress.writeAt;save();refresh()
          this.examine('',2);return
        }
        if(progress.transcribed&&!progress.pinDeclined&&!this.active){
          this.examine('',2);return
        }
      }
      this.flash=Number(transmission[Math.floor(decoded()?performance.now()/190:unit)%transmission.length])
    },
    get needsEntry(){return state.stage==='checked'},
    get active(){return busy||!dialog.hidden},
    checkLine(){
      if(state.stage==='unchecked'){
        state.stage=progress.previousStage==='written'?'written':state.time?'revealed':'checked'
        delete progress.previousStage
        paint();save();refresh()
      }
    },
    target(view,point,chapter){
      const [x,y,z]=view.pos,[dx,dy,dz]=point.map((v,i)=>v-view.pos[i])
      const g=(.928-z)/dz
      if(grahamInTray()&&g>0&&g<1.65&&Math.abs(x+g*dx-2.24)<.11&&Math.abs(y+g*dy-1.553)<.15)
        return {id:'note',item:3,label:'Examine Graham’s printout'}
      const a=(.924-z)/dz
      if(inTray()&&a>0&&a<1.65&&Math.abs(x+a*dx-2.24)<.11&&Math.abs(y+a*dy-1.553)<.15)
        return {id:'note',item:0,label:progress.marked?'Examine printout':'Annotate printout'}
      const t=(-2.32-y)/dy
      if(chapter>=3&&t>0&&t<1.35&&y> -2.09&&Math.abs(x+t*dx-.225)<.087&&Math.abs(z+t*dz-1.45)<.13){
        if(decoded()&&!progress.signal)return {id:'note',item:2,label:progress.transcribed?'Examine decoded message':'Write down the message'}
        if(state.stage==='checked')return {id:'note',label:'Write down the time'}
        if(['written','revealed'].includes(state.stage))return {id:'note',label:'Examine the notepad'}
      }
      const b=(-3.314-x)/dx
      if(b>0&&b<1.85){
        const u=y+b*dy,v=z+b*dz
        for(const [i,center,width,height] of [[0,-.68,.105,.297],[1,-.38,.08,.24],[2,-.11,.08,.24],[3,.16,.105,.297]]){
          if(pinned(i)&&Math.abs(u-center)<width&&v<2.14&&v>2.14-height)
            return {id:'note',item:i,label:i===0?'Examine pinned report':i===3?'Examine pinned printout':'Examine pinned note'}
        }
      }
    },
    async examine(time,index=1,fromMap=false){
      item=index;review=!!pinned(item)
      open();busy=true
      const annotate=!review&&((item===0&&!progress.marked)||(item===2&&!progress.transcribed)||(item===3&&fromMap&&graham.mapSeen&&!graham.marked))
      if(annotate){
        const seconds=item===2?2:4.5
        notify('Pencil scratches on paper.')
        play('pencil-writing',4,seconds,1.25)
        await new Promise(resolve=>setTimeout(resolve,seconds*1000))
        if(item===0){progress.marked=true;drawReport()}
        else if(item===2)progress.transcribed=true
        else{graham.marked=true;drawGrahamReport()}
        save();paint();refresh()
      }
      if(item===1&&state.stage==='checked'){
        play('pencil-writing',.6,2.2,1)
        state.time=time;state.stage='written';save();paint()
      }
      busy=false;rustle();controls();dialog.hidden=false;dialog.focus()
    },
    tick(dt,held){
      if(!held||state.stage!=='written')return
      sweep=(sweep+dt*2.5)%6
      const row=Math.floor(sweep),f=sweep-row
      rub(36+400*(row%2?1-f:f),316+row*44)
    }
  }
}
