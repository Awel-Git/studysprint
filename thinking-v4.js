/* StudySprint reasoning coach. AI inference runs in an isolated browser worker. */
(() => {
  const oldReply=reply,oldCoach=coach,oldRender=render;
  const MODE_KEY="sprint-thinking-enabled-v1"; let stateRef=s;
  let enabled=false,worker=null,request=null,seq=0,phase="off",detail="",lastQuestion="";
  try{enabled=localStorage.getItem(MODE_KEY)==="1";}catch{}
  if(enabled)phase="idle";
  const statusText=()=>({off:"Thinking AI is off",idle:"Thinking AI ready to load",loading:"Preparing thinking AI…",ready:"Thinking AI ready",thinking:"Thinking about your message…",error:"Thinking AI unavailable"})[phase]||"Thinking AI";
  const validState=owner=>owner===s;
  const cleanAnswer=t=>String(t||"").replace(/<think>[\s\S]*?<\/think>/gi,"").replace(/^[\s\S]*?<\/think>/i,"").replace(/<think>[\s\S]*$/i,"").trim().slice(0,8000);
  const panel=()=>'<div class="thinking-panel"><div class="row"><div><b>'+E(statusText())+'</b><div id="thinkingDetail" class="muted">'+E(detail||(enabled?"The AI uses your current study context; responses may be imperfect.":"Enable a local reasoning model. First use downloads a model (roughly 0.3–1 GB); later use is cached. Slower devices use a smaller model."))+'</div></div><button type="button" class="button '+(enabled?"outline":"")+'" data-thinking="'+(enabled?"off":"on")+'">'+(enabled?"Turn off":"Enable thinking AI")+'</button></div>'+(phase==="error"?'<button type="button" class="button outline" data-thinking="retry">Retry AI</button>':'')+'</div>';
  coach=function(){
    let html=oldCoach();
    html=html.replace('<div class="chat" id="chat">',panel()+'<div class="chat" id="chat" aria-live="polite">');
    html=html.replace(/<div class="note">This coach uses adaptive scheduling rules[^<]*<\/div>/,'<div class="note">Thinking AI answers study questions locally. Verified planner commands use your real saved schedule. Reasoning runs locally; a basic concept lookup may search Wikipedia using only the concept name. The model may make mistakes, so verify important answers with your textbook.</div>');
    if(request){html=html.replace('<button class="button">Send</button>','<button class="button" disabled>Thinking…</button>');html=html.replace('<input id="reply"','<input disabled id="reply"');html=html.replace(/<button data-reply=/g,'<button disabled data-reply=');html=html.replace('</div><div class="chips">','<div class="bubble bot thinking-bubble" role="status">Thinking… '+E(detail)+'</div></div><div class="chips">');}
    return html;
  };
  const draw=()=>{if(page==="coach")render();};
  const enabledSet=v=>{enabled=v;try{localStorage.setItem(MODE_KEY,v?"1":"0");}catch{}};
  function cancel(){
    worker?.terminate();worker=null;
    if(request){const x=request;request=null;clearTimeout(x.timer);x.reject(new Error("Cancelled"));}
    seq++;
  }
  function startWorker(){
    if(worker)return worker;
    worker=new Worker("thinking-worker-v4.js",{type:"module"});
    worker.onmessage=e=>{
      const m=e.data;
      if(m.kind==="status"){if(request||phase==="loading"){phase=m.phase;detail=m.detail||"";draw();}return;}
      if(m.kind==="ready"){phase="ready";detail="Model loaded. Ask me a study question.";draw();return;}
      if(!request||request.id!==m.id)return;
      const x=request;request=null;clearTimeout(x.timer);
      if(m.kind==="answer"){phase="ready";detail="Ready for your next question.";x.resolve(m.answer);}
      else{phase="error";detail=m.detail||"Could not generate an answer.";worker?.terminate();worker=null;x.reject(new Error(detail));}
    };
    worker.onerror=()=>{const x=request;request=null;if(x){clearTimeout(x.timer);x.reject(new Error("AI engine failed to start."));}worker?.terminate();worker=null;phase="error";detail="AI engine could not start. Try a modern browser or retry.";draw();};
    return worker;
  }
  function context(t){
    const m=metrics(),p=s.profile||s.setup||{},date=today();
    const chapterList=(s.chapters||[]).map(c=>({chapter:c.title,subject:c.subject,mastery:Math.round(c.progress),difficulty:c.diff}));
    const tasksFor=d=>(day(d)?.tasks||[]).filter(x=>!x.done).map(x=>({chapter:x.title,subject:x.subject,minutes:x.min,type:x.type}));
    const matched=chapterList.filter(c=>t.toLowerCase().includes(c.chapter.toLowerCase())||t.toLowerCase().includes(c.subject.toLowerCase()));
    const prioritized=[...chapterList].sort((a,b)=>b.difficulty*(100-b.mastery)-a.difficulty*(100-a.mastery));
    const facts={date,board:p.board||"not provided",subjects:p.subjects||[],dailyHours:p.hours||null,start:p.start||null,setupStep:s.profile?"complete":questions[s.step],taskProgress:m.done.length+"/"+m.t.length,streak:m.streak,todayTasks:tasksFor(date).slice(0,24),tomorrowTasks:tasksFor(add(date,1)).slice(0,24),relevantChapters:[...new Map([...matched,...prioritized.slice(0,8)].map(c=>[c.subject+c.chapter,c])).values()].slice(0,20)};
    // No account email, name or identity tokens are included. Everything stays in this browser.
    const history=s.chat.filter(x=>x.text&&!/^(Thinking AI unavailable|Could not generate|Thinking interrupted)/.test(x.text)).slice(-7).map(x=>({role:x.who==="bot"?"assistant":"user",content:String(x.text).slice(0,1000)}));
    return {facts,history};
  }
  function askModel(t){
    const id=++seq,ctx=context(t);
    phase="thinking";detail="Reading your question and study context.";draw();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{if(request?.id!==id)return;request=null;worker?.terminate();worker=null;phase="error";detail="AI took too long. Retry or use the quick planner.";reject(new Error(detail));},240000);
      request={id,resolve,reject,timer,owner:s};
      try{startWorker().postMessage({kind:"ask",id,facts:ctx.facts,history:ctx.history,question:t});draw();}
      catch(e){clearTimeout(timer);request=null;phase="error";detail="This browser could not start the AI.";reject(e);}
    });
  }
  // Only unambiguous onboarding values and explicit mutations use the verified planner.
  // Ordinary questions never trigger edits to the user's schedule.
  function direct(t){
    const q=t.trim(),l=q.toLowerCase();
    if(/^(hi|hello|hey|yo|thanks|thank you)[!. ]*$/.test(l))return true;
    if(!s.profile){
      const step=s.step;
      if(/\?|^(why|how|what|when|where|can you|could you|explain|tell me)\b/i.test(q))return false;
      if(step===0)return /^(?:my name is |call me |i am |i'm )?[\p{L}][\p{L} .'-]{0,49}$/u.test(q)&&! /\b(?:study|syllabus|chapter|help|exam|school|want|need|don't)\b/i.test(q);
      if(step===1)return /\b(?:cbse|icse|isc|igcse|ib|class|grade|year|semester|university|course|10th|tenth)\b/i.test(q);
      if(step===2)return saidSubjects(q).length>0||/^[\p{L} ,;]+$/u.test(q)&&q.length<100;
      if(step===3)return interpretHours(q)!==null;
      if(step===4)return parseStart(q)!==null;
      if(step===5)return /\d\s*%|\b(?:none|not started|all subjects|completed|from scratch|zero)\b/i.test(q);
      return false;
    }
    if(/^(what should i study (today|tomorrow)|show (my )?(today|tomorrow)'?s? (plan|tasks)|what is my (progress|streak)|rebalance my plan|reschedule my plan)[?.! ]*$/i.test(q))return true;
    if(/^(?:i (?:can|will) study|i (?:only )?have|(?:change|set|update|reduce|increase) (?:my )?(?:daily )?(?:study )?(?:time|hours))\b/i.test(q)&&interpretHours(q)!==null&&!q.includes("?")&&!/\b(?:today|tomorrow|this (?:morning|evening|week))\b/i.test(q))return true;
    const hasTarget=saidSubjects(q).length||s.chapters.some(c=>l.includes(c.title.toLowerCase()));
    if(hasTarget&&!q.includes("?")&&!/\b(?:should|would|why|how|what|when|which|if)\b/i.test(q)&&(/^(?:update|set|change)\b.*(?:%|percent)/i.test(q)||/^(?:i (?:have )?(?:completed|finished)|(?:my )?[\w -]+(?: is| at|:)?)\s+\d+\s*%[.!]?$/i.test(q)||/\b(?:is|feels|find)\s+(?:very )?(?:hard|difficult|easy)\b/i.test(q)))return true;
    return false;
  }
  function quickAnswer(t){
    const l=t.toLowerCase();
    if(s.profile&&/\b(?:my|i|ive|i.ve)\b/.test(l)&&/\b(?:progress|streak|completed tasks)\b/.test(l)&&!/%/.test(t))return conversationStatus();
    if(s.profile&&/\b(?:today|tomorrow)\b/.test(l)&&/\b(?:study|task|plan|schedule)\b/.test(l)){
      const dt=/tomorrow/.test(l)?add(today(),1):today();const subs=saidSubjects(t);const r=(day(dt)?.tasks||[]).filter(x=>!x.done&&(!subs.length||subs.includes(x.subject)));
      return r.length?"Your remaining tasks for "+label(dt)+":\n"+r.map(x=>"• "+x.title+" — "+mins(x.min)).join("\n")+"\nTotal: "+mins(r.reduce((n,x)=>n+x.min,0))+".":"No remaining matching tasks on "+label(dt)+".";
    }
    const matches=s.chapters.filter(c=>l.includes(c.title.toLowerCase())).sort((a,b)=>b.title.length-a.title.length);
    if(s.profile&&matches.length&&/\b(?:progress|difficulty|mastery|priority)\b/.test(l)){const c=matches[0];return c.title+": "+Math.round(c.progress)+"% mastery, difficulty "+c.diff+"/5.";}
    if(/\b(?:pomodoro|focus timer|break duration|focus session)\b/.test(l))return "The focus room automatically starts a 5-minute break after 25 minutes, or a 10-minute break after 50 minutes.";
    return null;
  }
  async function definitionAnswer(t){
    const m=t.trim().match(/^(?:(?:test question:\s*)?what (?:is|are)|define|explain)\s+([\p{L}\p{N}][\p{L}\p{N} -]{1,55})(?:\?|\.|$)/iu);
    if(!m)return null;
    const term=m[1].trim();if(/\b(my|me|you|your|password|account|today|tomorrow|plan|schedule|syllabus|name)\b/i.test(term))return null;
    try{
      const url="https://en.wikipedia.org/w/api.php?origin=*&action=query&generator=search&gsrnamespace=0&gsrlimit=1&gsrsearch="+encodeURIComponent(term)+"&prop=extracts|info&exintro=1&explaintext=1&exsentences=3&inprop=url&format=json";
      const response=await fetch(url,{signal:AbortSignal.timeout(6500)});if(!response.ok)return null;
      const data=await response.json();const entry=Object.values(data.query?.pages||{})[0];
      if(!entry?.extract||!entry.title.toLowerCase().includes(term.toLowerCase().split(" ")[0]))return null;
      return entry.extract.slice(0,1100)+"\n\nSource: Wikipedia — "+entry.title+". "+entry.fullurl+"\nCheck your textbook for exam-specific wording.";
    }catch{return null;}
  }
  reply=async raw=>{
    const t=String(raw||"").trim();if(!t||request)return;
    if(direct(t))return oldReply(t);
    const owner=s;
    s.chat.push({who:"me",text:t});save();lastQuestion=t;
    const quick=quickAnswer(t);
    if(quick){finish(quick);return;}
    const factual=await definitionAnswer(t);if(!validState(owner))return;if(factual){finish(factual);return;} if(!enabled){finish("Enable thinking AI above to answer this question using your study context. "+(!s.profile?"Your setup is still at this question: "+questions[s.step]:"Your study progress is unchanged."));return;}
    draw();
    try{
      const answer=cleanAnswer(await askModel(t));
      if(!validState(owner))return;
      if(answer.length<3)throw new Error("AI did not return a usable answer");
      finish(answer);
    }catch(e){
      if(!validState(owner))return;
      if(phase!=="off"){phase="error";detail=e?.message||"AI could not answer. Retry.";const factual=await definitionAnswer(t);if(!validState(owner))return;finish(factual||"Thinking AI couldn't finish this response. "+detail+" Your plan has not been changed. Use Retry AI to try again.");}
      else finish("Thinking interrupted. Your study plan is unchanged.");
    }
  };
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-thinking]");if(!b)return;
    if(b.dataset.thinking==="off"){enabledSet(false);phase="off";detail="";cancel();draw();return;}
    if(b.dataset.thinking==="on"){enabledSet(true);phase="idle";detail="The first question downloads the local model. After that, it is cached when your browser permits.";draw();return;}
    if(b.dataset.thinking==="retry"){phase="idle";detail="Ready to retry.";draw();if(lastQuestion){const t=lastQuestion;reply(t);}}
  });
  // Account swaps cancel any ongoing generation instead of writing to another user's chat.
  render=function(){if(stateRef!==s){stateRef=s;lastQuestion="";if(request){cancel();phase=enabled?"idle":"off";detail="";}}oldRender();};
  draw();
})();




