(() => {
"use strict";
const SUITS = ["♠","♥","♦","♣"], RANKS = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
const NAMES = ["أنت","الخصم 1","شريكك","الخصم 2"];
const $ = id => document.getElementById(id);
let state, pending = null, stopTimer = null, botTimer = null, toastTimer = null;

function makeDeck(){
  const d=[];
  for(let pack=0;pack<2;pack++) for(const s of SUITS) for(const r of RANKS) d.push({rank:r,suit:s,id:`${pack}-${s}-${r}-${Math.random()}`});
  for(let i=0;i<4;i++) d.push({rank:"🃏",suit:"",id:`joker-${i}-${Math.random()}`});
  return shuffle(d);
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function newState(){
  const deck=makeDeck(), hands=[[],[],[],[]], piles=[[],[],[],[]];
  for(let n=0;n<9;n++) for(let p=0;p<4;p++) hands[p].push(deck.pop());
  const field=Array.from({length:4},()=>deck.pop());
  return {deck,hands,piles,field,turn:0,lastTaker:null,turnNo:0,gameOver:false,stop:null,stopUntil:0};
}
function points(c){return c.rank==="🃏"?50:(["10","J","Q","K","A"].includes(c.rank)?10:0);}
function score(p){return state.piles[p].reduce((n,c)=>n+points(c),0);}
function teamScore(team){return team===0?score(0)+score(2):score(1)+score(3);}
function top(p){return state.piles[p].length?state.piles[p][state.piles[p].length-1]:null;}
function same(a,b){return a.rank===b.rank;}
function isRed(c){return c.suit==="♥"||c.suit==="♦";}
function cardHTML(c, extra=""){
  const rank=c.rank==="🃏"?"★":c.rank, suit=c.rank==="🃏"?"✦":c.suit;
  const corner=c.rank==="🃏"?"★":`${rank}\n${suit}`;
  const cls=c.rank==="🃏"?"joker":(isRed(c)?"red":"black");
  return `<div class="playing-card ${cls} ${extra}" data-corner="${corner.replace(/"/g,"&quot;")}" aria-label="${rank} ${suit}"><span>${c.rank==="🃏"?"🃏":suit}</span><b style="position:absolute;bottom:23px;font-size:14px">${c.rank==="🃏"?"جوكر":rank}</b></div>`;
}
function render(){
  if(!state)return;
  $("youScore").textContent=teamScore(0); $("oppScore").textContent=teamScore(1);
  $("teamYou").classList.toggle("active-team",state.turn===0);
  $("teamOpp").classList.toggle("active-team",state.turn!==0);
  $("deckCount").textContent=`${state.deck.length} ورقة`;
  $("fieldCount").textContent=`${state.field.length} أوراق`;
  $("deckStack").style.opacity=state.deck.length?1:.35;
  $("fieldCards").innerHTML=state.field.length?state.field.map((c,i)=>`<div data-field="${i}">${cardHTML(c,"field-card")}</div>`).join(""):`<div class="empty-field">الميدان فارغ</div>`;
  $("fieldCards").querySelectorAll("[data-field]").forEach(el=>el.addEventListener("click",()=>showToast("اختر ورقة من يدك أولاً.")));
  for(let p=0;p<4;p++){
    $(`count${p}`).textContent=`${state.hands[p].length} أوراق`;
    $(`pile${p}`).textContent=state.piles[p].length;
    $(`pileTop${p}`).textContent=top(p)?String(top(p).rank==="🃏"?"جوكر":top(p).rank+top(p).suit):"—";
    $(`seat${p}`).classList.toggle("is-turn",state.turn===p);
    if(p!==0){
      const back=$(`back${p}`); back.innerHTML="";
      const n=Math.min(state.hands[p].length,8);
      for(let i=0;i<n;i++){const d=document.createElement("div");d.className="back-card";back.appendChild(d);}
    }
  }
  const hand=$("playerHand"); hand.innerHTML="";
  state.hands[0].forEach((c,i)=>{
    const wrap=document.createElement("div");wrap.className="hand-card";wrap.innerHTML=cardHTML(c);
    wrap.addEventListener("click",()=>selectCard(i));hand.appendChild(wrap);
  });
  $("handHint").textContent=state.turn===0?"اضغط على ورقة لعرض حركاتها المتاحة":"انتظر دورك…";
  $("stopBtn").disabled=!canStop();
  $("stopTimer").textContent=state.stop?`${Math.max(0,Math.ceil((state.stop.until-Date.now())/1000))} ثوانٍ`:"خطف الأكلة";
  if(state.turn===0 && !state.gameOver) $("roundStatus").textContent="دورك";
  else if(!state.gameOver) $("roundStatus").textContent=`دور ${NAMES[state.turn]}`;
}
function showToast(msg){
  $("toast").textContent=msg;$("toast").classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2200);
}
function setMessage(msg){$("message").textContent=msg;}
function drawFor(p){while(state.deck.length&&state.hands[p].length<9)state.hands[p].push(state.deck.pop());}
function legalSteals(card,p=0){
  if(card.rank==="🃏") return [0,1,2,3].filter(q=>q!==p&&state.piles[q].length);
  return [0,1,2,3].filter(q=>q!==p&&top(q)&&top(q).rank===card.rank);
}
function legalField(card){
  if(card.rank==="🃏") return state.field.map((_,i)=>i);
  return state.field.map((c,i)=>same(c,card)?i:-1).filter(i=>i>=0);
}
function selectCard(index){
  if(state.turn!==0||state.gameOver||pending)return;
  const card=state.hands[0][index], fields=legalField(card), steals=legalSteals(card);
  const choices=[];
  if(fields.length) choices.push({kind:"eat",label:`أكل من الميدان (${fields.length})`,desc:card.rank==="🃏"?"اختر ورقة واحدة ليأكلها الجوكر":"ضم الأوراق المطابقة إلى كومتك",fields});
  if(steals.length) choices.push({kind:"steal",label:`سرقة كومة (${steals.length})`,desc:"خذ كومة اللاعب الذي تطابق ورقته الظاهرة",steals});
  if(!choices.length) choices.push({kind:"drop",label:"رمي الورقة في الميدان",desc:"لا توجد ورقة مطابقة ولا كومة قابلة للسرقة"});
  if(choices.length===1 && choices[0].kind!=="eat" || (choices.length===1&&card.rank!=="🃏")){executeMove(index,choices[0]);return;}
  pending={index,card,choices};
  $("actionTitle").textContent=card.rank==="🃏"?"استخدام الجوكر":"اختر حركة الورقة";
  $("actionDesc").textContent="يمكنك اختيار الأكلة أو سرقة كومة مطابقة.";
  const list=$("choiceList");list.innerHTML="";
  choices.forEach(ch=>{
    const b=document.createElement("button");b.className="choice-btn";
    b.innerHTML=`<span>${ch.label}<small>${ch.desc}</small></span><b>←</b>`;
    b.addEventListener("click",()=>{
      if(ch.kind==="eat" && (card.rank==="🃏"||ch.fields.length>1)){showTargetPicker(ch);return;}
      if(ch.kind==="steal" && ch.steals.length>1){showStealPicker(ch);return;}
      closeAction();executeMove(index,ch,{fieldIndex:ch.fields?.[0],stealPlayer:ch.steals?.[0]});
    });list.appendChild(b);
  });
  $("actionModal").classList.remove("hidden");
}
function showTargetPicker(choice){
  const list=$("choiceList");list.innerHTML="";
  $("actionTitle").textContent="اختر ورقة من الميدان";
  $("actionDesc").textContent="سيأكل الجوكر الورقة التي تختارها.";
  choice.fields.forEach(i=>{
    const c=state.field[i],b=document.createElement("button");b.className="choice-btn";
    b.innerHTML=`<span>${c.rank}${c.suit}<small>أكل هذه الورقة</small></span><b>←</b>`;
    b.addEventListener("click",()=>{const idx=pending.index;closeAction();executeMove(idx,choice,{fieldIndex:i});});list.appendChild(b);
  });
}
function showStealPicker(choice){
  const list=$("choiceList");list.innerHTML="";
  $("actionTitle").textContent="أي كومة تريد سرقتها؟";
  $("actionDesc").textContent="ستنتقل الكومة كاملة إلى رصيدك.";
  choice.steals.forEach(p=>{
    const b=document.createElement("button");b.className="choice-btn";
    b.innerHTML=`<span>${NAMES[p]} — ${state.piles[p].length} ورقة<small>الورقة الظاهرة: ${top(p).rank}${top(p).suit||""}</small></span><b>←</b>`;
    b.addEventListener("click",()=>{const idx=pending.index;closeAction();executeMove(idx,choice,{stealPlayer:p});});list.appendChild(b);
  });
}
function closeAction(){pending=null;$("actionModal").classList.add("hidden");}
function executeMove(index,choice,opts={}){
  if(state.turn!==0||state.gameOver)return;
  const card=state.hands[0].splice(index,1)[0];
  let captured=[];
  if(choice.kind==="eat"){
    const i=opts.fieldIndex;
    if(i===undefined){state.hands[0].splice(index,0,card);return;}
    captured=[card,state.field.splice(i,1)[0]];
    if(card.rank!=="🃏"){
      for(let j=state.field.length-1;j>=0;j--)if(state.field[j].rank===card.rank)captured.push(...state.field.splice(j,1));
    }
    state.piles[0].push(...captured);state.lastTaker=0;
    setMessage(`أكلت ${captured.length-1} ورقة. كومتك تكبر!`);
    botCounterAttempt(card.rank);
  }else if(choice.kind==="steal"){
    const p=opts.stealPlayer;
    if(p===undefined){state.hands[0].splice(index,0,card);return;}
    captured=state.piles[p].splice(0);
    state.piles[0].push(...captured,card);state.lastTaker=0;
    setMessage(`سرقت كومة ${NAMES[p]} وأضفت الورقة إليها!`);showToast("تمت سرقة الكومة");
  }else{
    state.field.push(card);setMessage("رميت الورقة في الميدان.");
  }
  render();
  if(choice.kind==="eat" || choice.kind==="steal") animateCapture(0);
  setTimeout(()=>nextTurn(),550);
}
function botCounterAttempt(rank){
  // رد آلي محدود: لا يحدث إلا إذا كان لدى خصم ورقة مطابقة، وباحتمال منخفض.
  for(const p of [1,2,3]){
    const idx=state.hands[p].findIndex(c=>c.rank===rank||c.rank==="🃏");
    if(idx>=0&&Math.random()<.12){
      const stolen=state.hands[p].splice(idx,1)[0];
      const moved=state.piles[0].splice(0);
      state.piles[p].push(...moved,stolen);state.lastTaker=p;
      setMessage(`${NAMES[p]} خطف الأكلة!`);
      showToast(`${NAMES[p]} خطف كومتك`);
      break;
    }
  }
}
function canStop(){
  if(!state?.stop||Date.now()>state.stop.until||state.turn!==0)return false;
  return state.hands[0].some(c=>c.rank===state.stop.rank||c.rank==="🃏");
}
function stopCapture(){
  if(!canStop())return;
  const s=state.stop,idx=state.hands[0].findIndex(c=>c.rank===s.rank||c.rank==="🃏");
  const counter=state.hands[0].splice(idx,1)[0];
  const stolen=state.piles[s.player].splice(0);
  state.piles[0].push(...stolen,counter);state.lastTaker=0;state.stop=null;
  state.turn=s.player; // استكمال الدور بعد اللاعب الذي نفّذ الأكلة
  clearInterval(stopTimer);setMessage("وقّفت الأكلة وخطفت الكومة إلى رصيدك!");showToast("وقّف ناجحة!");
  render();setTimeout(()=>nextTurn(),500);
}
function nextTurn(){
  if(state.gameOver)return;
  state.stop=null;clearInterval(stopTimer);
  state.turn=(state.turn+1)%4;state.turnNo++;
  if(state.turn===0){drawFor(0);render();setMessage("دورك. اختر ورقة من يدك.");checkEnd();return;}
  botPlay();
}
function botPlay(){
  const p=state.turn;drawFor(p);
  if(!state.hands[p].length){advanceBot();return;}
  let best=null;
  state.hands[p].forEach((c,i)=>{
    const f=legalField(c),s=legalSteals(c,p);
    const val=(s.length?9:0)+(f.length*3)+(c.rank==="🃏"?-1:0);
    if(!best||val>best.val)best={i,c,f,s,val};
  });
  const {i,c,f,s}=best;
  let move;
  if(s.length && (s.length>0) && (f.length===0||Math.random()<.42)){
    const target=s.sort((a,b)=>state.piles[b].length-state.piles[a].length)[0];
    const pile=state.piles[target].splice(0);
    state.piles[p].push(...pile,c);state.lastTaker=p;
    setMessage(`${NAMES[p]} سرق كومة ${NAMES[target]}!`);
  }else if(f.length){
    let chosen=f[0];
    if(c.rank==="🃏")chosen=f[Math.floor(Math.random()*f.length)];
    const captured=[c,state.field.splice(chosen,1)[0]];
    if(c.rank!=="🃏")for(let j=state.field.length-1;j>=0;j--)if(state.field[j].rank===c.rank)captured.push(...state.field.splice(j,1));
    state.piles[p].push(...captured);state.lastTaker=p;
    setMessage(`${NAMES[p]} أكل ${captured.length-1} ورقة.`);
    if(p!==2 && Math.random()<.5 && state.hands[0].some(x=>x.rank===c.rank||x.rank==="🃏")){
      state.stop={player:p,rank:c.rank,until:Date.now()+5000};
      state.turn=0;render();setMessage(`${NAMES[p]} أكل! لديك 5 ثوانٍ لتقول «وقّف!» إذا تملك ورقة مطابقة أو جوكر.`);
      let remaining=5;
      clearInterval(stopTimer);stopTimer=setInterval(()=>{
        remaining--; $("stopTimer").textContent=`${remaining} ثوانٍ`; $("stopBtn").disabled=!canStop();
        if(remaining<=0){clearInterval(stopTimer);state.stop=null;state.turn=(p+1)%4;render();if(state.turn===0){drawFor(0);setMessage("انتهت مهلة الوقف. دورك.");checkEnd();}else botPlay();}
      },1000);
      return;
    }
  }else{
    state.field.push(c);setMessage(`${NAMES[p]} وضع ورقة في الميدان.`);
  }
  render();
  if(state.lastTaker===p) animateCapture(p);
  setTimeout(()=>advanceBot(),500);
}
function advanceBot(){
  if(state.gameOver)return;
  state.turn=(state.turn+1)%4;
  if(state.turn===0){drawFor(0);render();setMessage("دورك. اختر ورقة من يدك.");checkEnd();}
  else botPlay();
}
function checkEnd(){
  if(state.deck.length===0&&state.hands.every(h=>h.length===0)){
    if(state.lastTaker!==null)state.piles[state.lastTaker].push(...state.field);
    state.field=[];state.gameOver=true;render();showEnd();
  }
}
function showEnd(){
  const a=teamScore(0),b=teamScore(1);
  $("finalYou").textContent=a;$("finalOpp").textContent=b;
  $("winnerTitle").textContent=a>b?"فوز فريقك!":b>a?"فاز الخصم":"تعادل!";
  $("endModal").classList.remove("hidden");
}
function animateCapture(player=0){
  const target=$(`pile${player}`)?.parentElement;
  if(target){
    target.animate(
      [{transform:"scale(1)",boxShadow:"0 0 0 rgba(240,210,140,0)"},
       {transform:"scale(1.12)",boxShadow:"0 0 22px rgba(240,210,140,.55)"},
       {transform:"scale(1)",boxShadow:"0 0 0 rgba(240,210,140,0)"}],
      {duration:520,easing:"ease-out"}
    );
  }
}
function start(){
  clearTimeout(botTimer);clearInterval(stopTimer);closeAction();
  state=newState();$("endModal").classList.add("hidden");$("roundStatus").textContent="الجولة الأولى";
  setMessage("بدأت الجولة. دورك الآن — اختر ورقة من يدك.");render();
}
$("newGameBtn").addEventListener("click",start);$("playAgainBtn").addEventListener("click",start);
$("stopBtn").addEventListener("click",stopCapture);
$("rulesBtn").addEventListener("click",()=>$("rulesModal").classList.remove("hidden"));
$("closeRules").addEventListener("click",()=>$("rulesModal").classList.add("hidden"));
$("gotItBtn").addEventListener("click",()=>$("rulesModal").classList.add("hidden"));
$("closeAction").addEventListener("click",closeAction);
start();
})();