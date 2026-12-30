const KEY='dystopian-game-state',VERSION=1
let sessionId,resetPending=false

// A deleted save must stay deleted through autosave, pagehide and late timers.
// A fresh save also gets a new ID so a suspended tab cannot overwrite it.
function invalidateSession(){
  if(resetPending)return
  resetPending=true
  requestAnimationFrame(()=>location.reload())
}

function currentSave(){
  const raw=localStorage.getItem(KEY)
  let state
  try{state=JSON.parse(raw)}catch{}
  if(state?.version!==VERSION)state=null
  const id=state?(state.saveId??'legacy'):null
  if(sessionId===undefined)sessionId=id
  else if(sessionId!==id)invalidateSession()
  return state
}

function checkSession(){
  try{currentSave()}catch{} // Storage may be disabled in private browsing.
}
globalThis.addEventListener?.('pageshow',checkSession)
globalThis.addEventListener?.('storage',event=>{
  if(event.key===KEY||event.key===null)checkSession()
})

export function readGameState(){
  try{
    const state=currentSave()
    if(state)return state
  }catch{}
  return {version:VERSION,world:{},computer:{}}
}

export const AUDIUS_DELAY=2*60*1000

// Older saves have no story block. The deadline survives closing the tab.
// Legacy Audius timestamps remain valid start times for existing saves.
export function restoreStory(saved={},now=Date.now()){
  const startedAt=Number.isFinite(saved?.startedAt)?saved.startedAt:
    Number.isFinite(saved?.audiusOpenedAt)?saved.audiusOpenedAt:null
  const chapter=Number.isInteger(saved?.chapter)&&saved.chapter>0?saved.chapter:1
  const due=startedAt!==null&&now>=startedAt+AUDIUS_DELAY
  return {...saved,chapter:due?Math.max(2,chapter):chapter,startedAt}
}

export function updateGameState(namespace,values,story){
  const state=readGameState()
  state[namespace]={...(state[namespace]||{}),...values}
  if(story)state.story={...state.story,...story}
  if(resetPending)return
  try{
    if(!sessionId)state.saveId=crypto.getRandomValues(new Uint32Array(4)).join('-')
    localStorage.setItem(KEY,JSON.stringify(state))
    sessionId=state.saveId??'legacy'
  }catch{}
  return state
}
