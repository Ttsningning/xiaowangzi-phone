/* 本机电话、独立电台与定时陪伴。媒体只在明确操作后开启。 */
DEFAULTS.calls={records:[],selected:'',autoIncoming:false,receipts:false,followup:false,dueAt:0};
DEFAULTS.radio={worldview:'',entries:[],hosts:[],episodes:[],hostId:'',topic:'',trash:[]};
DEFAULTS.focus={active:null,history:[],charId:'',task:'一起读书',minutes:25,interval:5,voice:true};
Object.assign(DEFAULTS.settings,{sttBase:'',sttKey:'',sttModel:'whisper-1'});
for(const [id,name,icon] of [['calls','通话','ui/voice.webp'],['radio','八卦电台','deco/i-planet.webp'],['focus','陪伴','i-story.png']]){
 if(!APPS.some(a=>a.id===id))APPS.push({id,name});PACKS.prince.icons[id]='themes/prince/'+icon;
}
SVG.calls='<svg viewBox="0 0 24 24"><path d="M6 3H3c0 10 8 18 18 18v-3l-5-3-3 2c-3-1-5-3-6-6l2-3z"/></svg>';
SVG.radio='<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="3"/><path d="M5 8 18 2M6 11h12"/><circle cx="8" cy="16" r="2"/><path d="M14 15h4M14 18h4"/></svg>';
SVG.focus='<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 5v8l4 2"/></svg>';
const life={callId:'',callBusy:false,callEpoch:0,radioBusy:false,focusBusy:false,focusEpoch:0,recognition:null,recorder:null,micStream:null,camera:null,cameraEpoch:0,listening:false,tick:null,initialized:false};
const LIFE_MOODS={calm:'安静听你说',happy:'眉眼带笑',thoughtful:'认真想了想',soft:'放轻声音'};
const lifeClamp=(n,a,b)=>Math.min(b,Math.max(a,Number(n)||a));
function lifeButton(a,t,extra=''){return `<button class="btn" data-life="${a}" ${extra}>${esc(t)}</button>`}
function lifeOptions(list,selected){return list.map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.name)}</option>`).join('')}
function lifeEnsure(){
 for(const k of ['calls','radio','focus'])S[k]||=structuredClone(DEFAULTS[k]);
 for(const k of ['records'])if(!Array.isArray(S.calls[k]))S.calls[k]=[];
 for(const k of ['entries','hosts','episodes','trash'])if(!Array.isArray(S.radio[k]))S.radio[k]=[];
 if(!Array.isArray(S.focus.history))S.focus.history=[];
 return S;
}
function lifeError(e){toast(e?.message||String(e),5000)}
function lifeBody(id){return $('#life-'+id)}
function lifeReady(c){if(!c)throw Error('先选择一位角色');if(!ownAPI(c)&&!apiReady())throw Error('先配置主体接口或所选角色的专属接口')}
function lifeContext(c){const T=threadOf(c.id);return charCtx(c)+'\n'+worldInfo('',T.msgs.slice(-6).map(m=>m.content).join('\n'))+(typeof ksMemoryPrompt==='function'?ksMemoryPrompt(T):'')+(typeof visitorChatRules==='function'?visitorChatRules(T,'online'):'')+'\n你与用户通过设备远程联系，各在自己的位置；不要描写触碰用户、替用户做事或把电话当成线下见面。不用固定甜腻模板，按角色的性格、称呼和关系说话，不替用户发言。'}
function lifeDuration(ms){const s=Math.max(0,Math.floor(ms/1000));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}

// One owner at a time; late TTS responses cannot resume sound after cancel/hangup.
const lifeTTSCache=new Map();
function lifeCacheAudio(key,value){lifeTTSCache.delete(key);lifeTTSCache.set(key,value);while(lifeTTSCache.size>8)lifeTTSCache.delete(lifeTTSCache.keys().next().value);return value}
const lifeSound={epoch:0,audio:null,url:'',settle:null,owner:''};
function lifeStopAudio(){lifeSound.epoch++;lifeSound.audio?.pause();lifeSound.audio=null;if(lifeSound.url)URL.revokeObjectURL(lifeSound.url);lifeSound.url='';try{window.speechSynthesis?.cancel()}catch{}lifeSound.settle?.();lifeSound.settle=null;lifeSound.owner='';$('#app-calls')?.classList.remove('life-speaking')}
async function lifeSpeak(text,c,owner,valid=()=>true){
 lifeStopAudio();const token=lifeSound.epoch;lifeSound.owner=owner;
 try{
  const s=S.settings,keyAudio=JSON.stringify([s.ttsMode,s.ttsBase,s.baseUrl,s.apiKey,s.ttsModel,s.ttsKey,s.mmHost,s.mmModel,s.mmKey,s.mmSpeed,c?.voice,s.ttsVoice,s.mmVoice,text]);let src='';
  if(s.ttsMode==='minimax')src=lifeTTSCache.get(keyAudio)||lifeCacheAudio(keyAudio,await mmSpeak(text,c?.voice));
  else if(s.ttsMode==='api'){
   if(s.apiFormat==='vertex'&&!s.ttsBase)throw Error('请先单独填写语音接口');
   const base=(s.ttsBase||s.baseUrl||'').replace(/\/+$/,''),key=s.ttsKey||s.apiKey;if(!base||!key)throw Error('先配置语音接口');
   const cachedAudio=lifeTTSCache.get(keyAudio);const r=cachedAudio?null:await fetch(base+'/audio/speech',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model:s.ttsModel||'tts-1',input:text,voice:c?.voice||s.ttsVoice||'alloy'})});
   if(r&&!r.ok)throw Error('语音接口报错 '+r.status);const blob=cachedAudio||lifeCacheAudio(keyAudio,await r.blob());if(token!==lifeSound.epoch||!valid())return;src=URL.createObjectURL(blob);lifeSound.url=src;
  }
  if(token!==lifeSound.epoch||!valid())return;
  if(owner==='call')$('#app-calls')?.classList.add('life-speaking');
  await new Promise((resolve,reject)=>{
   lifeSound.settle=resolve;
   if(src){const a=lifeSound.audio=new Audio(src);a.onended=resolve;a.onerror=()=>reject(Error('音频无法播放'));a.play().catch(reject)}
   else{
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return reject(Error('当前浏览器没有系统朗读，可在设置中选择语音接口'));
    const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=.96;const vs=speechSynthesis.getVoices(),v=c?.voice?vs.find(v=>v.name.includes(c.voice)):vs.find(v=>/zh|CN/i.test(v.lang));if(v)u.voice=v;u.onend=resolve;u.onerror=()=>resolve();speechSynthesis.speak(u);
   }
  });
 }catch(e){if(token===lifeSound.epoch)lifeError(Error('朗读未开始，可点播放重试：'+e.message))}
 finally{if(token===lifeSound.epoch)lifeStopAudio()}
}

function lifeCall(){return S.calls?.records.find(r=>r.id===life.callId&&['ringing','active'].includes(r.status))}
function lifeCallMemory(r){const T=S.threads.find(t=>t.id===r.tid);if(!T||r.remembered)return;r.remembered=true;const lines=r.turns.slice(-12).map(m=>`${m.role==='user'?S.user.name:r.name}：${m.text}`).join('\n');pushMsg(T,'online','event',`${r.kind==='video'?'视频':'语音'}通话${r.status==='ended'?'结束':r.status==='missed'?'未接听':r.status==='declined'?'已婉拒':'未接通'}${r.startedAt?'，时长 '+lifeDuration(r.endedAt-r.startedAt):''}。${lines?'\n【通话中实际说过的话】\n'+lines:''}`);if(chatOpen(T))renderChat()}
async function lifeStartCall(cid,kind='voice',incoming=false){
 lifeEnsure();if(lifeCall())throw Error('先结束当前通话');const c=charById(cid);if(!c)throw Error('角色已不存在');
 if(!incoming&&!['busy','resting','offline'].includes(c.contactState))lifeReady(c);
 const T=threadOf(cid),r={id:uid(),cid,tid:T.id,name:c.name,kind:kind==='video'?'video':'voice',direction:incoming?'in':'out',status:'ringing',at:Date.now(),startedAt:0,endedAt:0,turns:[],draft:'',muted:false,mood:'calm',quiet:false,handsfree:false};
 S.calls.records.unshift(r);life.callId=r.id;life.callBusy=false;life.callEpoch++;await save('calls');openApp('calls');
 if(!incoming&&['busy','resting','offline'].includes(c.contactState)){await lifeEndCall('unavailable');toast('对方当前'+{busy:'在忙',resting:'休息中',offline:'不在线'}[c.contactState]+'，可以稍后回拨');return}
 if(!incoming)await lifeAcceptCall();
 return r;
}
async function lifeAcceptCall(){const r=lifeCall();if(!r||r.status!=='ringing')return;lifeReady(charById(r.cid));r.status='active';r.startedAt=Date.now();await save('calls');lifeRenderCalls();await lifeCallSend('',true)}
async function lifeEndCall(status='ended'){
 const r=lifeCall();if(!r)return;life.callEpoch++;life.callBusy=false;lifeStopMic();lifeStopCamera();lifeStopAudio();r.status=status;r.endedAt=Date.now();lifeCallMemory(r);life.callId='';await save('calls');lifeRenderCalls();if(status==='ended'&&S.calls.followup&&r.turns.length)lifeAfterCall(r).catch(lifeError);
}
async function lifeAfterCall(r){
 const state=S.calls,T=S.threads.find(t=>t.id===r.tid),c=charById(r.cid);if(!T||!c)return;const reset=T.resetAt,turns=r.turns.slice(-10).map(m=>(m.role==='user'?S.user.name:r.name)+'：'+m.text).join('\n');
 const text=clean(await callAPI([{role:'system',content:lifeContext(c)+'\n刚刚的远程通话已经结束。依据实际通话内容发一条自然的收尾手机消息，最多60字，不新增约定，不假装仍在通话或面对面。'},{role:'user',content:turns}],{char:c,stream:false,max_tokens:200})).slice(0,300);
 if(state!==S.calls||!state.records.includes(r)||!S.threads.includes(T)||T.resetAt!==reset||lifeCall()||!text)return;
 pushMsg(T,'online','assistant',text,{who:c.id});if(chatOpen(T))renderChat();else showBanner(T,T.msgs.at(-1),1);
}
async function lifeCallSend(input,opening=false){
 const r=lifeCall();if(!r||r.status!=='active'||life.callBusy)return;
 const c=charById(r.cid);lifeReady(c);const text=String(input??r.draft??'').trim().slice(0,5000);if(!opening&&!text)return;
 lifeStopMic();lifeStopAudio();const epoch=++life.callEpoch,state=S.calls;
 life.callBusy=true;lifeRenderCalls();
 const messages=[{role:'system',content:lifeContext(c)+`\n【当前：远程${r.kind==='video'?'角色视频':'语音'}通话】${opening?'电话刚刚接通，先按你的性格打招呼。':'接着这次通话自然回应。'}${r.quiet?'用户选择安静陪伴，简短回应即可，不追问、不催促。':''}只输出 JSON {"speech":"实际说出的话，1至3句","mood":"calm/happy/thoughtful/soft"}。字幕和朗读都将使用 speech；不能编造摄像头里没收到的画面。`},...r.turns.slice(-16).map(m=>({role:m.role,content:m.text})),{role:'user',content:text||'我接听了。'}];
 try{
  const raw=clean(await callAPI(messages,{char:c,stream:false,max_tokens:500}));let j;try{j=parseJSON(raw)}catch{j={speech:raw,mood:'calm'}}
  const speech=String(j.speech||'').trim().slice(0,1800);if(!speech)throw Error('这次没有返回通话内容，输入已保留');
  if(state!==S.calls||lifeCall()!==r||epoch!==life.callEpoch)return;
  if(text)r.turns.push({role:'user',text,at:Date.now()});r.turns.push({role:'assistant',text:speech,at:Date.now()});r.draft='';r.mood=LIFE_MOODS[j.mood]?j.mood:'calm';await save('calls');lifeRenderCalls();
  if(!r.muted&&!document.hidden)await lifeSpeak(speech,c,'call',()=>lifeCall()===r&&epoch===life.callEpoch&&!r.muted&&!document.hidden);
 }catch(e){if(state===S.calls&&lifeCall()===r&&epoch===life.callEpoch)lifeError(e)}
 finally{if(lifeCall()===r&&epoch===life.callEpoch){life.callBusy=false;lifeRenderCalls();if(r.handsfree&&!document.hidden&&STACK.at(-1)==='calls')lifeMicrophone().catch(lifeError)}}
}
function lifeStopMic(){const rec=life.recognition;life.recognition=null;try{rec?.abort()}catch{}const recorder=life.recorder;life.recorder=null;if(recorder){recorder.onstop=null;try{if(recorder.state!=='inactive')recorder.stop()}catch{}}life.micStream?.getTracks().forEach(t=>t.stop());life.micStream=null;life.listening=false;}
async function lifeMicrophone(){
 const r=lifeCall();if(!r||r.status!=='active'||STACK.at(-1)!=='calls'||document.hidden)return;
 if(life.recorder){life.recorder.stop();return}if(life.listening){lifeStopMic();lifeRenderCalls();return}
 lifeStopAudio();life.callEpoch++;life.callBusy=false;life.listening=true;lifeRenderCalls();
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(Recognition&&!S.settings.sttBase){
  const rec=life.recognition=new Recognition();rec.lang='zh-CN';rec.interimResults=false;rec.continuous=false;
  rec.onresult=e=>{if(life.recognition!==rec||lifeCall()!==r)return;r.draft=Array.from(e.results).map(x=>x[0].transcript).join('');lifeStopMic();save('calls');lifeRenderCalls();if(r.handsfree&&!document.hidden&&STACK.at(-1)==='calls')lifeCallSend(r.draft).catch(lifeError)};
  rec.onerror=e=>{if(life.recognition===rec){lifeStopMic();lifeRenderCalls();lifeError(Error('麦克风识别未完成：'+e.error+'。可以打字或配置语音识别接口。'))}};
  rec.onend=()=>{if(life.recognition===rec){life.recognition=null;life.listening=false;lifeRenderCalls()}};try{rec.start()}catch(e){lifeStopMic();lifeRenderCalls();throw e}return;
 }
 if(!S.settings.sttBase||!S.settings.sttKey){lifeStopMic();lifeRenderCalls();throw Error('此浏览器需在通话设置中填写语音识别接口，或使用打字输入')}
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){lifeStopMic();lifeRenderCalls();throw Error('当前浏览器不支持录音，请使用 HTTPS 与支持录音的浏览器')}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(lifeCall()!==r||!life.listening||STACK.at(-1)!=='calls'||document.hidden){stream.getTracks().forEach(t=>t.stop());return}life.micStream=stream;
  const recorder=life.recorder=new MediaRecorder(stream),chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onstop=async()=>{
   if(life.recorder!==recorder)return;life.recorder=null;life.micStream?.getTracks().forEach(t=>t.stop());life.micStream=null;life.listening=false;lifeRenderCalls();
   if(lifeCall()!==r||!chunks.length)return;const epoch=life.callEpoch,fd=new FormData(),mime=recorder.mimeType||'audio/webm';fd.append('file',new Blob(chunks,{type:mime}),'speech.'+(mime.includes('mp4')?'mp4':'webm'));fd.append('model',S.settings.sttModel||'whisper-1');
   try{const resp=await fetch(S.settings.sttBase.replace(/\/+$/,'')+'/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+S.settings.sttKey},body:fd});if(!resp.ok)throw Error('语音识别接口报错 '+resp.status);const j=await resp.json();if(lifeCall()===r&&epoch===life.callEpoch){r.draft=String(j.text||'');await save('calls');lifeRenderCalls();if(r.handsfree&&!document.hidden&&STACK.at(-1)==='calls')await lifeCallSend(r.draft)}}catch(e){lifeError(e)}
  };recorder.start();setTimeout(()=>{if(life.recorder===recorder&&recorder.state==='recording')recorder.stop()},60000);
 }catch(e){lifeStopMic();lifeRenderCalls();throw e}
}
function lifeStopCamera(){life.cameraEpoch++;life.camera?.getTracks().forEach(t=>t.stop());life.camera=null;const v=$('#lifeCamera');if(v)v.srcObject=null}
async function lifeCameraToggle(){
 const r=lifeCall();if(!r||r.status!=='active')return;if(life.camera){lifeStopCamera();lifeRenderCalls();return}
 if(!navigator.mediaDevices?.getUserMedia)throw Error('当前环境无法开启摄像头，请使用支持摄像头的 HTTPS 浏览器');
 const epoch=++life.cameraEpoch,stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640}},audio:false});
 if(epoch!==life.cameraEpoch||lifeCall()!==r||document.hidden){stream.getTracks().forEach(t=>t.stop());return}life.camera=stream;lifeRenderCalls();
}
async function lifeSendFrame(){
 const r=lifeCall(),v=$('#lifeCamera');if(!r||r.status!=='active'||!life.camera||life.callBusy)return;if(!v?.videoWidth)throw Error('摄像头画面还没准备好');
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*v.videoHeight/v.videoWidth);canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);
 const epoch=life.callEpoch;life.callBusy=true;lifeRenderCalls();
 try{const desc=await caption(canvas.toDataURL('image/jpeg',.75));if(lifeCall()!==r||epoch!==life.callEpoch)return;life.callBusy=false;await lifeCallSend('【我主动分享的当前摄像头画面】'+desc+'\n请只依据这次画面回应，不要假设画面外的内容。')}
 finally{if(lifeCall()===r&&epoch===life.callEpoch){life.callBusy=false;lifeRenderCalls()}}
}
function lifeRenderCalls(){
 lifeEnsure();const b=lifeBody('calls');if(!b)return;const r=lifeCall(),c=charById(r?.cid);
 if(r){
  const active=r.status==='active',portrait=c?.callPortrait||c?.avatar||'';
  b.innerHTML=`<div class="life-call-stage ${r.kind==='video'?'video':''}" data-mood="${esc(r.mood)}">${portrait?`<img class="life-call-portrait" src="${esc(portrait)}" alt="${esc(r.name)}的角色形象">`:`<div class="life-avatar">${esc(r.name.slice(0,1))}</div>`}<div class="life-call-caption"><small>${r.kind==='video'?'角色视频 · 画像与表情状态':'语音通话'} · 远程联系</small><h2>${esc(r.name)}</h2><p id="lifeCallClock">${active?lifeDuration(Date.now()-r.startedAt):'来电中，等待你接听'}</p><span>${esc(LIFE_MOODS[r.mood]||'')} ${life.callBusy?'· 正在回应':''}</span></div></div>
  ${active?`<div class="life-call-actions">${lifeButton('call-mute',r.muted?'开启声音':'静音')}${lifeButton('interrupt','打断声音')}${lifeButton('handsfree',r.handsfree?'关闭连续语音':'连续语音')}${lifeButton('call-quiet',r.quiet?'恢复聊天':'安静陪伴')}${lifeButton('camera',life.camera?'关闭摄像头':'开启我的摄像头')}${life.camera?lifeButton('frame','发送当前画面',life.callBusy?'disabled':''):''}${lifeButton('call-end','挂断','class="life-danger"')}</div>${life.camera?'<video id="lifeCamera" autoplay playsinline muted aria-label="我的摄像头预览"></video><p class="hint">仅点击「发送当前画面」时上传一张画面至识图接口；不持续上传。</p>':''}
  <div class="life-transcript">${r.turns.map((m,i)=>`<article class="${m.role==='user'?'mine':''}"><small>${esc(m.role==='user'?S.user.name:r.name)}</small><p>${esc(m.text)}</p>${m.role==='assistant'?lifeButton('call-replay','听这句',`data-index="${i}"`):''}</article>`).join('')}</div>
  <label>想对 TA 说什么<textarea id="lifeCallInput" placeholder="打字，或点麦克风转成文字后确认发送">${esc(r.draft)}</textarea></label><div class="life-actions">${lifeButton('mic',life.listening?'停止麦克风':'麦克风')}${lifeButton('call-send',life.callBusy?'正在回应…':'发送',life.callBusy?'disabled':'')}</div><p class="hint">浏览器语音识别可能使用浏览器厂商的在线服务；配置识别接口后使用该接口。语音识别后先显示文字，确认发送才交给角色；开启「连续语音」后识别结果自动发送，TA 说完再听你说。通话可随时退回主页，再从「通话」继续。</p>`:
  `<div class="life-actions">${lifeButton('call-accept','接听')}${lifeButton('call-decline','婉拒')}</div><p class="hint">接听后才调用 AI 与语音接口；未接听不会生成回复。</p>`}`;
  if(life.camera&&$('#lifeCamera')){$('#lifeCamera').srcObject=life.camera;$('#lifeCamera').play()?.catch(()=>{})}return;
 }
 const chosen=charById(S.calls.selected)||S.chars[0];
 b.innerHTML=`<div class="life-hero"><img src="themes/prince/ui/voice.webp" alt=""><div><small>把想念接到耳边</small><h2>电话簿</h2><p>现实与万界好友都可以远程联系</p></div></div><div class="life-card"><label>打给谁<select id="lifeCallChar">${lifeOptions(S.chars,chosen?.id)}</select></label><div class="life-actions">${lifeButton('dial-voice','语音通话')}${lifeButton('dial-video','角色视频')}${lifeButton('portrait','设置视频形象')}${lifeButton('availability','联系状态')}</div><p class="hint">角色视频使用头像或你设置的画像，带说话与神态状态。通话不会改变双方所在世界。</p></div>
 <div class="life-card"><h3>通话偏好</h3><label class="life-check"><input id="lifeIncoming" type="checkbox" ${S.calls.autoIncoming?'checked':''}>允许偶尔来电（网页打开且非免打扰时段）</label><label class="life-check"><input id="lifeReceipts" type="checkbox" ${S.calls.receipts?'checked':''}>显示消息已送达／已读</label><label class="life-check"><input id="lifeFollowup" type="checkbox" ${S.calls.followup?'checked':''}>挂断后由 TA 发一条收尾消息（额外一次生成）</label>${lifeButton('call-settings','保存偏好')}${lifeButton('stt-settings','语音识别接口')}<p class="hint">声音沿用设置里的系统朗读、MiniMax 或语音接口。忙碌／休息／离线由你设置，不让 AI 随意编造。</p></div><h3>通话记录</h3>${S.calls.records.map(x=>`<article class="life-card"><b>${esc(x.name)}</b><small>${esc(fmtTime(x.at))} · ${x.kind==='video'?'视频':'语音'} · ${{ended:'已结束',missed:'未接来电',declined:'已婉拒',unavailable:'未接通',interrupted:'已中断'}[x.status]||'记录'} ${x.startedAt?lifeDuration((x.endedAt||Date.now())-x.startedAt):''}</small><div class="life-actions">${lifeButton('call-record','查看记录',`data-id="${esc(x.id)}"`)}${charById(x.cid)?lifeButton('callback','回拨',`data-id="${esc(x.id)}"`):''}</div></article>`).join('')||'<div class="life-empty">还没有通话，从一句「喂，听得到吗」开始。</div>'}`;
}

function lifeRadioPrompt(host,topic){
 const R=S.radio,entries=R.entries.filter(e=>e.enabled!==false&&(e.constant||!e.keys?.length||e.keys.some(k=>(topic+' '+host.name+' '+host.persona).includes(k))));
 return `你是虚构八卦电台主播「${host.name}」。\n【主播设定】${host.persona}\n【电台独立世界观】${R.worldview||'未填写；不擅自借用用户私人设定'}\n【电台独立世界书】\n${entries.map(e=>e.title+'：'+e.text).join('\n').slice(0,14000)}\n只使用以上虚构世界信息，不能读取或编造用户的私人聊天、角色记忆和现实新闻。不确定的八卦明确说是传闻，不自动定为世界事实。写适合朗读的节目正文，符合主播口吻。`;
}
async function lifeRadioHost(id='',ai=false){
 const state=S.radio,old=state.hosts.find(h=>h.id===id);let data=old||{name:'',persona:'',voice:'',avatar:''};
 if(ai){if(life.radioBusy)return;life.radioBusy=true;lifeRenderRadio();try{
  const j=parseJSON(await callAPI([{role:'system',content:'为虚构电台设计一位成年主播，只输出 JSON {"name":"名字","persona":"性格、口吻、擅长栏目，150字以内"}。不要借用用户聊天人物。'},{role:'user',content:'电台世界观：'+state.worldview}],{max_tokens:700,stream:false}));if(S.radio!==state)return;data={name:String(j.name||'新主播').slice(0,60),persona:String(j.persona||'').slice(0,3000),voice:'',avatar:''};
 }finally{life.radioBusy=false;lifeRenderRadio()}}
 const r=await formSheet(old?'编辑主播':'新主播 · 确认后加入',[{k:'name',t:'text',l:'主播名字'},{k:'persona',t:'textarea',l:'人设与说话方式'},{k:'voice',t:'text',l:'音色 ID（可留空）'},{k:'avatar',t:'image',l:'主播头像',max:600,png:true}],data);
 if(!r||S.radio!==state)return;if(!r.name?.trim())throw Error('给主播起个名字吧');
 if(old)Object.assign(old,{name:r.name.trim().slice(0,60),persona:r.persona.slice(0,5000),voice:r.voice.slice(0,200),avatar:r.avatar||''});else{const h={id:uid(),name:r.name.trim().slice(0,60),persona:r.persona.slice(0,5000),voice:r.voice.slice(0,200),avatar:r.avatar||''};state.hosts.push(h);state.hostId=h.id}await save('radio');lifeRenderRadio();
}
async function lifeRadioEpisode(id='',ai=false){
 const state=S.radio,old=state.episodes.find(e=>e.id===id),host=state.hosts.find(h=>h.id===(old?.hostId||state.hostId));if(!host)throw Error('先创建并选择一位主播');
 let draft=old||{title:state.topic||'今晚的星际闲谈',text:''};
 if(ai){if(life.radioBusy)return;life.radioBusy=true;lifeRenderRadio();try{
  const raw=await callAPI([{role:'system',content:lifeRadioPrompt(host,state.topic)},{role:'user',content:'本期主题：'+(state.topic||'虚构世界的日常趣闻')+'。生成一篇300至600字的完整节目，不输出JSON。'}],{stream:false,max_tokens:1800});if(S.radio!==state)return;draft={title:state.topic||'今晚的星际闲谈',text:clean(raw)};
 }finally{life.radioBusy=false;lifeRenderRadio()}}
 const r=await formSheet(ai?'节目草稿 · 可改写后保存':old?'编辑节目':'帮主播写节目',[{k:'title',t:'text',l:'节目标题'},{k:'text',t:'textarea',l:'主播实际朗读的正文'}],draft);
 if(!r||S.radio!==state)return;if(!r.title?.trim()||!r.text?.trim())throw Error('标题和正文都写一点吧');
 const data={title:r.title.trim().slice(0,150),text:r.text.trim().slice(0,30000)};if(old){Object.assign(old,data);if(lifeSound.owner==='radio')lifeStopAudio()}else state.episodes.unshift({id:uid(),hostId:host.id,hostName:host.name,voice:host.voice,at:Date.now(),source:ai?'ai':'manual',...data});await save('radio');lifeRenderRadio();
}
async function lifeRadioWorld(){const state=S.radio,r=await formSheet('电台独立世界观',[{k:'worldview',t:'textarea',l:'世界背景、社会规则、八卦范围'}],state);if(r&&S.radio===state){state.worldview=r.worldview.slice(0,30000);await save('radio');lifeRenderRadio()}}
async function lifeRadioEntry(id=''){const state=S.radio,old=state.entries.find(e=>e.id===id),r=await formSheet(old?'编辑世界书条目':'新增电台世界书条目',[{k:'title',t:'text',l:'条目名'},{k:'keys',t:'text',l:'关键词（逗号分隔；留空则常驻）'},{k:'text',t:'textarea',l:'条目内容'}],old?{...old,keys:old.keys.join('，')}:{title:'',keys:'',text:''});if(!r||S.radio!==state)return;if(!r.title.trim()||!r.text.trim())throw Error('请填写条目名与内容');const data={title:r.title.trim().slice(0,100),keys:r.keys.split(/[,，]/).map(k=>k.trim()).filter(Boolean).slice(0,30),text:r.text.trim().slice(0,15000),enabled:old?.enabled!==false};if(old)Object.assign(old,data);else state.entries.push({id:uid(),...data});await save('radio');lifeRenderRadio()}
function lifeRenderRadio(){
 lifeEnsure();const b=lifeBody('radio');if(!b)return;const R=S.radio,host=R.hosts.find(h=>h.id===R.hostId)||R.hosts[0];if(host)R.hostId=host.id;
 b.innerHTML=`<div class="life-hero"><img src="themes/prince/deco/i-planet.webp" alt=""><div><small>把星际小道消息调到这一频</small><h2>八卦电台</h2><p>自己的主播，自己的世界</p></div></div><div class="life-card"><label>正在收听的主播<select id="lifeRadioHost">${lifeOptions(R.hosts,R.hostId)}</select></label>${host?`<div class="life-host">${host.avatar?`<img src="${esc(host.avatar)}" alt="主播头像">`:''}<p>${esc(host.persona)}</p></div>`:''}<div class="life-actions">${lifeButton('host-new','自己捏主播')}${lifeButton('host-ai',life.radioBusy?'正在构思…':'AI 刷新新主播',life.radioBusy?'disabled':'')}${host?lifeButton('host-edit','编辑主播'):''}</div><label>本期主题<input id="lifeRadioTopic" value="${esc(R.topic)}" placeholder="想听什么八卦？"></label><div class="life-actions">${lifeButton('episode-new','帮主播写节目')}${lifeButton('episode-ai',life.radioBusy?'正在写…':'AI 写本期节目',life.radioBusy?'disabled':'')}${lifeButton('audio-stop','停止朗读')}</div></div>
 <details class="life-card"><summary>电台世界观与独立世界书</summary><p class="life-copy">${esc(R.worldview||'还没设定世界观')}</p>${lifeButton('radio-world','填写世界观')}${lifeButton('entry-new','新增世界书条目')}${R.entries.map(e=>`<article><b>${esc(e.title)}</b><small>${e.enabled===false?'已停用':e.keys.length?'关键词：'+esc(e.keys.join('、')):'常驻条目'}</small><div class="life-actions">${lifeButton('entry-edit','编辑',`data-id="${esc(e.id)}"`)}${lifeButton('entry-toggle',e.enabled===false?'启用':'停用',`data-id="${esc(e.id)}"`)}</div></article>`).join('')}<p class="hint">只用于电台生成，不会写进聊天世界书；节目也不会自动成为世界事实。</p></details>
 <h3>节目单</h3>${R.episodes.map(e=>`<article class="life-card"><small>${esc(e.hostName)} · ${esc(fmtTime(e.at))} · ${e.source==='ai'?'AI 草稿已确认':'亲手编写'}</small><h3>${esc(e.title)}</h3><p class="life-copy">${esc(e.text)}</p><div class="life-actions">${lifeButton('episode-play','听这一期',`data-id="${esc(e.id)}"`)}${lifeButton('episode-edit','改写',`data-id="${esc(e.id)}"`)}${lifeButton('episode-trash','收进回收站',`data-id="${esc(e.id)}"`)}</div></article>`).join('')||'<div class="life-empty">主播已经就位，等你写下第一期节目。</div>'}${R.trash.length?`<details class="life-card"><summary>节目回收站 · ${R.trash.length}</summary>${R.trash.map(e=>`<p>${esc(e.title)} ${lifeButton('episode-restore','恢复',`data-id="${esc(e.id)}"`)}</p>`).join('')}</details>`:''}`;
}

function lifeFocusRemaining(a=S.focus.active,now=Date.now()){return !a?0:a.status==='paused'?a.remaining:Math.max(0,a.endAt-now)}
async function lifeFocusStart(data){
 lifeEnsure();if(S.focus.active)throw Error('先结束当前陪伴');if(lifeCall())throw Error('先结束通话，再开始陪伴');const c=charById(data.charId);lifeReady(c);
 const minutes=lifeClamp(data.minutes,1,240),interval=lifeClamp(data.interval,2,60),task=String(data.task||'安静陪伴').trim().slice(0,150);Object.assign(S.focus,{charId:c.id,task,minutes,interval,voice:!!data.voice});
 const now=Date.now();S.focus.active={id:uid(),cid:c.id,name:c.name,task,minutes,interval,voice:!!data.voice,status:'running',startedAt:now,endAt:now+minutes*60000,remaining:minutes*60000,nextAt:now+interval*60000,messages:[],draft:''};life.focusEpoch++;await save('focus');lifeRenderFocus();await lifeFocusSay('开始');
}
async function lifeFocusSay(reason='定时陪伴'){
 const state=S.focus,a=state.active;if(!a||a.status!=='running'||life.focusBusy||lifeCall())return;const c=charById(a.cid);if(!c)throw Error('这位陪伴角色已被删除，请结束本次陪伴');lifeReady(c);
 const epoch=life.focusEpoch;life.focusBusy=true;a.nextAt=Date.now()+a.interval*60000;await save('focus');lifeRenderFocus();
 try{
  const text=clean(await callAPI([{role:'system',content:lifeContext(c)+`\n【远程定时陪伴】用户选择「${a.task}」，本次计划 ${a.minutes} 分钟，程序测得剩余 ${Math.ceil(lifeFocusRemaining(a)/60000)} 分钟。你不知道用户实际完成了多少，不能假装看见用户动作。不 OOC，不催促、不责备、不追问，不替用户决定行动。只说一两句符合你性格的陪伴话，80字以内；不要输出JSON或动作旁白。`},...a.messages.slice(-6).map(m=>({role:m.role,content:m.text})),{role:'user',content:reason}],{char:c,max_tokens:220,stream:false})).slice(0,400);
  if(state!==S.focus||a!==state.active||epoch!==life.focusEpoch||a.status!=='running'||!text)return;
  if(reason!=='开始'&&reason!=='定时陪伴')a.messages.push({role:'user',text:reason,at:Date.now()});a.messages.push({role:'assistant',text,at:Date.now()});a.draft='';await save('focus');lifeRenderFocus();
  if(a.voice&&!document.hidden)await lifeSpeak(text,c,'focus',()=>state===S.focus&&state.active===a&&a.status==='running'&&epoch===life.focusEpoch&&!document.hidden);
 }catch(e){if(epoch===life.focusEpoch)lifeError(e)}finally{if(epoch===life.focusEpoch){life.focusBusy=false;if(state===S.focus)lifeRenderFocus()}}
}
async function lifeFocusPause(){const a=S.focus.active;if(!a)return;life.focusEpoch++;life.focusBusy=false;if(lifeSound.owner==='focus')lifeStopAudio();if(a.status==='running'){a.remaining=lifeFocusRemaining(a);a.status='paused'}else{a.status='running';a.endAt=Date.now()+a.remaining;a.nextAt=Date.now()+a.interval*60000}await save('focus');lifeRenderFocus()}
async function lifeFocusFinish(completed=false){const state=S.focus,a=state.active;if(!a)return;life.focusEpoch++;life.focusBusy=false;if(lifeSound.owner==='focus')lifeStopAudio();const r={...a,status:completed?'completed':'stopped',endedAt:Date.now(),elapsed:Math.max(0,a.minutes*60000-lifeFocusRemaining(a))};state.history.unshift(r);state.active=null;const T=S.threads.find(t=>!isGroup(t)&&t.members[0]===a.cid);if(T){const said=a.messages.slice(-8).map(m=>(m.role==='user'?S.user.name:a.name)+'：'+m.text).join('\n');pushMsg(T,'online','event','远程陪伴'+(completed?'已到时间':'已结束')+'：'+a.task+'，计时 '+lifeDuration(r.elapsed)+'。这不代表用户已经完成任务。'+(said?'\n【本次陪伴实际说过的话】\n'+said:''));if(chatOpen(T))renderChat()}await save('focus');lifeRenderFocus();if(completed)toast('这段陪伴到时间啦，辛苦了。',5000)}
function lifeRenderFocus(){
 lifeEnsure();const b=lifeBody('focus');if(!b)return;const F=S.focus,a=F.active;
 b.innerHTML=`<div class="life-hero"><img src="themes/prince/i-story.png" alt=""><div><small>你忙你的，我陪着你</small><h2>陪伴</h2><p>一小段专属于你们的时间</p></div></div>${a?`<div class="life-card life-focus-stage"><small>${esc(a.name)} 陪你 · ${esc(a.task)}</small><div id="lifeFocusClock" role="timer">${lifeDuration(lifeFocusRemaining(a))}</div><p>${a.status==='paused'?'已暂停':'正在陪伴 · '+(life.focusBusy?'TA 正在说话':'每 '+a.interval+' 分钟一句')}</p><div class="life-actions">${lifeButton('focus-pause',a.status==='paused'?'继续':'暂停')}${lifeButton('focus-end','结束陪伴')}${lifeButton('audio-stop','安静一下')}</div></div><div class="life-transcript">${a.messages.map((m,i)=>`<article><small>${esc(m.role==='user'?S.user.name:a.name)}</small><p>${esc(m.text)}</p>${m.role==='assistant'?lifeButton('focus-replay','听这句',`data-index="${i}"`):''}</article>`).join('')}</div><label>想轻轻叫 TA 一声<textarea id="lifeFocusDraft">${esc(a.draft)}</textarea></label>${lifeButton('focus-say',life.focusBusy?'正在回应…':'和 TA 说一句',life.focusBusy||a.status!=='running'?'disabled':'')}`:
 `<div class="life-card"><label>让谁陪你<select id="lifeFocusChar">${lifeOptions(S.chars,F.charId)}</select></label><label>陪我做什么<input id="lifeFocusTask" list="lifeTasks" value="${esc(F.task)}"><datalist id="lifeTasks"><option value="一起读书"><option value="认真工作"><option value="写作业"><option value="做家务"><option value="画画"><option value="睡前安静待着"></datalist></label><div class="life-fields"><label>陪伴分钟<input id="lifeFocusMinutes" type="number" min="1" max="240" value="${F.minutes}"></label><label>几分钟说一句<input id="lifeFocusInterval" type="number" min="2" max="60" value="${F.interval}"></label></div><label class="life-check"><input id="lifeFocusVoice" type="checkbox" ${F.voice?'checked':''}>听 TA 说话（沿用角色音色）</label>${lifeButton('focus-start','开始这段陪伴')}</div>`}<p class="hint">定时话语会调用所选角色接口；页面隐藏时不生成、不补发积压话语。倒计时按实际时间计算，关闭页面后仍保留进度。</p><details class="life-card"><summary>陪伴记录 · ${F.history.length}</summary>${F.history.map(x=>`<article><b>${esc(x.name)} · ${esc(x.task)}</b><small>${esc(fmtTime(x.startedAt))} · ${x.status==='completed'?'已完成':'已结束'} · ${lifeDuration(x.elapsed)}</small><p class="life-copy">${esc(x.messages.map(m=>(m.role==='user'?S.user.name:x.name)+'：'+m.text).join('\n'))}</p></article>`).join('')||'<p>还没有记录，慢慢来。</p>'}</details>`;
}

function lifeTick(now=Date.now()){
 if(!S.calls||!S.focus)return;
 const r=lifeCall();if(r?.status==='ringing'&&now-r.at>=45000)lifeEndCall('missed').catch(lifeError);
 if(r?.status==='active'&&$('#lifeCallClock'))$('#lifeCallClock').textContent=lifeDuration(now-r.startedAt);
 const a=S.focus.active;if(a){const remaining=lifeFocusRemaining(a,now);if($('#lifeFocusClock'))$('#lifeFocusClock').textContent=lifeDuration(remaining);if(a.status==='running'&&remaining<=0)lifeFocusFinish(true).catch(lifeError);else if(a.status==='running'&&now>=a.nextAt&&!document.hidden&&!life.focusBusy&&!lifeCall()){a.nextAt=now+a.interval*60000;lifeFocusSay().catch(lifeError)}}
 if(!S.calls.autoIncoming||r||a||document.hidden||!$('#lock').classList.contains('hide')||inQuiet(now)||editing()||busy||!apiReady())return;
 if(!S.calls.dueAt){S.calls.dueAt=now+120*60000;save('calls');return}if(now<S.calls.dueAt)return;
 S.calls.dueAt=now+120*60000;save('calls');const cs=S.chars.filter(c=>!['busy','resting','offline'].includes(c.contactState)&&S.threads.some(T=>!isGroup(T)&&T.members[0]===c.id&&T.msgs.some(m=>m.role==='user')));if(cs.length)lifeStartCall(cs[Math.floor(Math.random()*cs.length)].id,'voice',true).catch(lifeError);
}
function lifeReceipts(){
 $$('#chatList .life-receipt').forEach(e=>e.remove());const T=curT(),c=!isGroup(T)&&charById(T.members[0]),labels={busy:'在忙',resting:'休息中',offline:'暂时离线'};if(c){const active=lifeCall();if(active?.cid===c.id)$('#chatSub').textContent=active.status==='active'?'通话中':'正在响铃';else if(labels[c.contactState])$('#chatSub').textContent=labels[c.contactState]}if(!S.calls?.receipts)return;
 for(const el of $$('#chatList [data-i]')){const i=+el.dataset.i,m=T.msgs[i];if(m?.role!=='user'||m.mode!=='online')continue;const s=document.createElement('small');s.className='life-receipt';s.textContent=T.msgs.slice(i+1).some(x=>x.role==='assistant'&&x.mode==='online')?'已读':'已送达';el.append(s)}
}
const lifeOriginalRenderChat=renderChat;renderChat=function(...args){const result=lifeOriginalRenderChat(...args);lifeReceipts();return result};RENDER.chat=renderChat;
// Presence is also displayed by the call lobby; never infer availability from model prose.
function lifeCallContact(){const r=lifeCall();return r?charById(r.cid):charById($('#lifeCallChar')?.value||S.calls.selected)||S.chars[0]}
async function lifeAction(a,el){
 lifeEnsure();const c=lifeCallContact(),r=lifeCall(),R=S.radio;
 if(a==='dial-voice'||a==='dial-video'){S.calls.selected=c?.id||'';return lifeStartCall(c?.id,a==='dial-video'?'video':'voice')}
 if(a==='call-accept')return lifeAcceptCall();if(a==='call-decline')return lifeEndCall('declined');if(a==='call-end')return lifeEndCall();
 if(a==='call-send'){if(r){r.draft=$('#lifeCallInput')?.value||r.draft;await save('calls');return lifeCallSend(r.draft)}}
 if(a==='call-mute'&&r){r.muted=!r.muted;if(r.muted)lifeStopAudio();await save('calls');lifeRenderCalls()}
 if(a==='handsfree'&&r){r.handsfree=!r.handsfree;if(!r.handsfree)lifeStopMic();await save('calls');lifeRenderCalls();if(r.handsfree&&!life.callBusy)return lifeMicrophone()}
 if(a==='interrupt'){if(r)r.handsfree=false;lifeStopAudio();lifeStopMic();life.callEpoch++;life.callBusy=false;lifeRenderCalls()}
 if(a==='call-quiet'&&r){r.quiet=!r.quiet;await save('calls');lifeRenderCalls()}
 if(a==='call-replay'&&r){const m=r.turns[+el.dataset.index];if(m?.role==='assistant')return lifeSpeak(m.text,c,'call',()=>lifeCall()===r)}
 if(a==='camera')return lifeCameraToggle();if(a==='frame')return lifeSendFrame();if(a==='mic')return lifeMicrophone();
 if(a==='portrait'&&c){const file=await pickFile('image/*');if(file){c.callPortrait=await fileToImg(file,1000,'image/png');await saveChars();toast('角色视频形象已保存')}}
 if(a==='availability'&&c){const opts=[['available','可以联系'],['busy','在忙'],['resting','休息中'],['offline','暂时离线']],i=await actionSheet(opts.map(x=>({label:x[1]})),c.name+'的联系状态');if(i>=0){c.contactState=opts[i][0];await saveChars();toast('联系状态已保存')}}
 if(a==='call-settings'){S.calls.autoIncoming=$('#lifeIncoming').checked;S.calls.receipts=$('#lifeReceipts').checked;S.calls.followup=$('#lifeFollowup').checked;S.calls.dueAt=Date.now()+120*60000;await save('calls');lifeRenderCalls()}
 if(a==='stt-settings'){const st=S.settings,x=await formSheet('语音识别接口',[{k:'sttBase',t:'text',l:'OpenAI 兼容接口地址（以 /v1 结尾）'},{k:'sttKey',t:'password',l:'识别接口密钥（只留在本设备）'},{k:'sttModel',t:'text',l:'模型'}],st);if(x){if(x.sttBase&&!/^https:\/\//.test(x.sttBase))throw Error('语音识别接口需要 HTTPS');for(const k of ['sttBase','sttKey','sttModel'])st[k]=x[k]||'';await save('settings');toast('语音识别设置已保存')}}
 if(a==='callback'){const old=S.calls.records.find(x=>x.id===el.dataset.id);if(old)return lifeStartCall(old.cid,old.kind)}
 if(a==='call-record'){const old=S.calls.records.find(x=>x.id===el.dataset.id);if(old)await editor(old.turns.map(m=>(m.role==='user'?S.user.name:old.name)+'：'+m.text).join('\n')||'本次未建立通话','通话记录（编辑此预览不改写记录）')}
 if(a==='audio-stop')lifeStopAudio();if(a==='host-new')return lifeRadioHost();if(a==='host-ai')return lifeRadioHost('',true);if(a==='host-edit')return lifeRadioHost(R.hostId);
 if(a==='episode-new')return lifeRadioEpisode();if(a==='episode-ai')return lifeRadioEpisode('',true);if(a==='episode-edit')return lifeRadioEpisode(el.dataset.id);
 if(a==='radio-world')return lifeRadioWorld();if(a==='entry-new')return lifeRadioEntry();if(a==='entry-edit')return lifeRadioEntry(el.dataset.id);
 if(a==='entry-toggle'){const e=R.entries.find(x=>x.id===el.dataset.id);if(e){e.enabled=e.enabled===false;await save('radio');lifeRenderRadio()}}
 if(a==='episode-play'){const e=R.episodes.find(x=>x.id===el.dataset.id);if(e)return lifeSpeak(e.text,{voice:e.voice},'radio',()=>S.radio===R&&R.episodes.includes(e))}
 if(a==='episode-trash'){const e=R.episodes.find(x=>x.id===el.dataset.id);if(e){R.trash.unshift(e);R.episodes=R.episodes.filter(x=>x!==e);if(lifeSound.owner==='radio')lifeStopAudio();await save('radio');lifeRenderRadio()}}
 if(a==='episode-restore'){const e=R.trash.find(x=>x.id===el.dataset.id);if(e){R.episodes.unshift(e);R.trash=R.trash.filter(x=>x!==e);await save('radio');lifeRenderRadio()}}
 if(a==='focus-start')return lifeFocusStart({charId:$('#lifeFocusChar').value,task:$('#lifeFocusTask').value,minutes:$('#lifeFocusMinutes').value,interval:$('#lifeFocusInterval').value,voice:$('#lifeFocusVoice').checked});
 if(a==='focus-pause')return lifeFocusPause();if(a==='focus-end')return lifeFocusFinish();
 if(a==='focus-say'){const active=S.focus.active;if(active){active.draft=$('#lifeFocusDraft')?.value||active.draft;await save('focus');return lifeFocusSay(active.draft.trim()||'我想听你说一句话')}}
 if(a==='focus-replay'){const active=S.focus.active,m=active?.messages[+el.dataset.index];if(m?.role==='assistant')return lifeSpeak(m.text,charById(active.cid),'focus',()=>S.focus.active===active)}
}
function lifeSuspendCapture(){const r=lifeCall();if(r?.handsfree){r.handsfree=false;save('calls')}lifeStopMic();lifeStopCamera()}
const lifeOpenApp=openApp;openApp=function(id){if(id!=='calls')lifeSuspendCapture();return lifeOpenApp(id)};
const lifePopApp=popApp;popApp=function(){if(STACK.at(-1)==='calls')lifeSuspendCapture();return lifePopApp()};
const lifeCloseApps=closeApps;closeApps=function(){lifeSuspendCapture();return lifeCloseApps()};
function lifeShutdown(){lifeTTSCache.clear();life.callEpoch++;life.focusEpoch++;life.callBusy=life.focusBusy=false;lifeStopMic();lifeStopCamera();lifeStopAudio();}
const lifeBackup=buildBackup;buildBackup=function(...args){const d=lifeBackup(...args);d.settings.sttKey='';for(const r of d.calls?.records||[])if(['active','ringing'].includes(r.status)){r.status='interrupted';r.endedAt=Date.now()}return d};
const lifeRestore=applyBackup;applyBackup=async function(data){lifeShutdown();const key=S.settings.sttKey,d=structuredClone(data);if(d.settings)d.settings.sttKey=key;await lifeRestore(d);lifeEnsure();life.callId='';for(const r of S.calls.records)if(['active','ringing'].includes(r.status)){r.status='interrupted';r.endedAt=Date.now()}await save('calls');lifeInit();};
function lifeInit(){
 lifeEnsure();if(!S.home.socialLifeV1){for(const app of ['calls','radio','focus'])if(!S.home.pages.flat().some(x=>x.app===app))S.home.pages.at(-1).push({id:uid(),type:'app',app});S.home.socialLifeV1=true;save('home')}if(life.initialized)return;life.initialized=true;
 for(const [id,name,render] of [['calls','通话',lifeRenderCalls],['radio','八卦电台',lifeRenderRadio],['focus','陪伴',lifeRenderFocus]]){
  const app=document.createElement('section');app.id='app-'+id;app.className='app life-app';app.innerHTML=`<header><button class="hbtn" data-back>‹ 返回</button><div class="title">${name}</div><span></span></header><div class="body pad" id="life-${id}"></div>`;$('#phone').append(app);RENDER[id]=render;
 }
 for(const r of S.calls.records)if(['ringing','active'].includes(r.status)){r.status='interrupted';r.endedAt=Date.now();lifeCallMemory(r)}save('calls');
 const actions=document.createElement('span');actions.className='life-chat-actions';actions.innerHTML='<button class="hbtn" data-life-call="voice" aria-label="语音通话">☎</button><button class="hbtn" data-life-call="video" aria-label="角色视频通话">▣</button>';$('#chatMore').before(actions);
 document.addEventListener('click',async e=>{const call=e.target.closest('[data-life-call]');if(call){const T=curT();if(isGroup(T))return toast('请打开一位好友的私聊再通话');try{await lifeStartCall(T.members[0],call.dataset.lifeCall)}catch(err){lifeError(err)}return}const el=e.target.closest('[data-life]');if(el&&!el.disabled)try{await lifeAction(el.dataset.life,el)}catch(err){lifeError(err)}});
 document.addEventListener('input',e=>{const el=e.target,r=lifeCall();if(el.id==='lifeCallInput'&&r){r.draft=el.value;save('calls')}if(el.id==='lifeRadioTopic'){S.radio.topic=el.value.slice(0,500);save('radio')}if(el.id==='lifeFocusDraft'&&S.focus.active){S.focus.active.draft=el.value;save('focus')}});
 document.addEventListener('change',e=>{if(e.target.id==='lifeRadioHost'){S.radio.hostId=e.target.value;save('radio');lifeRenderRadio()}if(e.target.id==='lifeCallChar'){S.calls.selected=e.target.value;save('calls')}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){lifeSuspendCapture();lifeStopAudio()}else lifeTick()});
 window.addEventListener('pagehide',()=>{lifeShutdown();const r=lifeCall();if(r){r.status='interrupted';r.endedAt=Date.now();lifeCallMemory(r);save('calls')}save('focus')});
 life.tick=setInterval(lifeTick,1000);lifeTick();
}
