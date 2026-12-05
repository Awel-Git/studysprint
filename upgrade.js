/* StudySprint v2: breadth-first coverage and conversation-aware planner */
const V2=2;
const subAliases={Mathematics:["mathematics","maths","math"],Science:["science"],"Social Science":["social science","social studies","sst","ssc"],English:["english"],Sanskrit:["sanskrit"]};
function aliasPattern(x){return (subAliases[x]||[x]).map(a=>a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")}
function saidSubjects(t){let text=t.toLowerCase(), found=[];for(const sub in subAliases){if(new RegExp("\\b(?:"+aliasPattern(sub)+")\\b","i").test(text.replace(/social science|social studies/gi,sub==="Science"?"":"$&")))found.push(sub)}return found}
function interpretHours(t){let n=t.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i);if(n)return +n[1];let m=t.match(/\b(\d+)\s*(?:minutes?|mins?|m)\b/i);if(m)return +m[1]/60;if(/^\s*\d+(?:\.\d+)?\s*$/.test(t))return +t;return null}
function parseStart(t){let l=t.toLowerCase();if(/\btoday\b|right now|immediately/.test(l))return today();if(/\btomorrow\b/.test(l))return add(today(),1);let m=t.match(/\b\d{4}-\d{2}-\d{2}\b/);if(m&&!isNaN(parse(m[0]))&&key(parse(m[0]))===m[0])return m[0];return null}
function progressFor(t,sub){let a=aliasPattern(sub);let match=t.match(new RegExp("(?:"+a+")\\b[^,;.!%\\d]{0,30}(\\d{1,3})\\s*(?:%|percent)","i"))||t.match(new RegExp("(\\d{1,3})\\s*(?:%|percent)\\s*(?:of\\s+)?(?:"+a+")\\b","i"));if(match)return clamp(+match[1],0,100);let all=t.match(/(?:all subjects|everything|all of them)\s*(?:are|is|at|:)?\s*(\d+)\s*%/i);if(all)return clamp(+all[1],0,100);return null}
function makeCatalog(p,t=""){let cbse=/cbse/i.test(p.board)&&/\b(?:10|x|tenth)\b/i.test(p.board);return p.subjects.flatMap(sub=>{if(!cbse||!catalog[sub])return [];let progress=progressFor(t,sub)??0,hard=new RegExp("(?:"+aliasPattern(sub)+")[^,;.!]{0,25}\\b(hard|weak|difficult|struggle)","i").test(t);return catalog[sub].split("|").map(x=>{let [title,d]=x.split(":");return {id:id(),subject:sub,title,diff:clamp(+(d||2)+(hard?1:0),1,5),progress,topic:"",source:"CBSE Class 10 preset"}})})}
function generate(preserve=true){
 if(!s.profile)return;
 const dates=Array.from({length:30},(_,i)=>add(s.profile.start,i)),budget=Math.floor(s.profile.hours*60/15)*15,old=s.plan||[];
 const days=dates.map(date=>({date,tasks:preserve?(old.find(x=>x.date===date)?.tasks.filter(t=>t.done)||[]):[]}));
 const active=days.filter(d=>!preserve||d.date>=today()),gap=d=>Math.max(0,budget-d.tasks.reduce((a,t)=>a+t.min,0)),work=active.filter(d=>dates.indexOf(d.date)<25),review=active.filter(d=>dates.indexOf(d.date)>=25);
 const studyDays=work.length?work:active, revisionDays=work.length?review:[],units=Math.floor(studyDays.reduce((a,d)=>a+gap(d),0)/15);
 const ch=s.chapters.map(c=>({c,w:Math.max(.08,1-c.progress/100)*(1+c.diff*.4),u:0})).sort((a,b)=>b.w-a.w||a.c.title.localeCompare(b.c.title));
 const baseline=Math.min(units,ch.length);for(let i=0;i<baseline;i++)ch[i].u=1;
 let extra=Math.max(0,units-baseline);const sum=ch.reduce((a,x)=>a+x.w,0)||1;
 for(const x of ch){let n=Math.floor(extra*x.w/sum);x.u+=n}
 let rem=units-ch.reduce((a,x)=>a+x.u,0);for(let i=0;i<rem&&ch.length;i++)ch[i%ch.length].u++;
 // Allocate one session to every chapter before repeating a chapter. Rotate subjects and use <=45-minute blocks.
 const queues={};for(const x of ch){if(!x.u)continue;(queues[x.c.subject]??=[]).push({...x,left:x.u,round:0})}
 const subs=Object.keys(queues);let pointer=0;
 function nextTask(max){for(let tries=0;tries<subs.length;tries++){let sub=subs[pointer++%subs.length],queue=queues[sub];if(!queue.length)continue;let x=queue.shift(),c=x.c,n=Math.min(x.round===0?1:3,x.left,Math.floor(max/15));if(n<=0){queue.unshift(x);continue}x.left-=n;let t={id:id(),cid:c.id,subject:c.subject,title:c.title,min:n*15,done:false,delta:c.progress>=99.99?0:(100-c.progress)*n/x.u,type:c.progress>=99.99?"Spaced revision":x.round===0?(c.progress>40?"Review & diagnose":"Learn & recall"):"Practice & review"};x.round++;if(x.left)queue.push(x);return t}return null}
 for(const d of studyDays){let b=gap(d);while(b>=15){let task=nextTask(b);if(!task)break;d.tasks.push(task);b-=task.min}}
 // Revision is chapter-specific, not just generic subject labels.
 let revOrder=[...s.chapters].sort((a,b)=>b.diff-a.diff||a.progress-b.progress),ri=0;
 for(const d of revisionDays){let b=gap(d);while(b>=15&&revOrder.length){let c=revOrder[ri++%revOrder.length],m=Math.min(30,b);d.tasks.push({id:id(),cid:c.id,subject:c.subject,title:c.title,type:"Final revision & timed questions",min:m,delta:0,done:false});b-=m}}
 s.plan=days;s.unallocated=s.chapters.filter(c=>!days.some(d=>d.tasks.some(t=>t.cid===c.id))).length;s.planVersion=V2;save()
}
function conversationStatus(){if(!s.profile)return "I can help you create a plan, one step at a time.";let a=metrics(),active=day(today())?.tasks||[],r=active.filter(t=>!t.done);let subjects=[...new Set(s.chapters.map(c=>c.subject))];return "You've completed "+a.done.length+" of "+a.t.length+" scheduled tasks ("+a.p+"%). Today has "+r.length+" remaining task"+(r.length===1?"":"s")+". Your current streak is "+a.streak+" days. Subjects: "+subjects.join(", ")+". "}
function reply(raw){
 const t=String(raw).trim();if(!t)return;const l=t.toLowerCase();s.chat.push({who:"me",text:t});
 const finish2=(a)=>finish(a);
 if(/^(hi|hello|hey|yo|good (morning|evening|afternoon))[!. ]*$/.test(l))return finish2(s.profile?"Hey "+s.profile.name+"! How can I help today? Ask about your schedule, progress, a chapter or changing study hours.":"Hey! Nice to meet you. "+questions[s.step]);
 if(/^(thanks|thank you|ty|ok thanks|great|cool)[!. ]*$/.test(l))return finish2(s.profile?"You're welcome! Keep going at your pace. What else can I help with?":"You're welcome! "+questions[s.step]);
 if(/^(help|what can you do|how does this work)[?!. ]*$/.test(l))return finish2(s.profile?"I can report today's tasks, identify difficult chapters, check your progress, update study hours or mastery, and rebalance missed work. Try 'I can study 3 hours daily' or 'Electricity is hard'.":"I'll ask six questions about your board, subjects, time and progress, then build a 30-day schedule. "+questions[s.step]);
 if(!s.profile){
  let q=s.step,p=s.setup;
  if(q===0){if(t.length>70||/\bclass\s*\d+\b/i.test(t))return finish2("Let's start with your name or nickname. What should I call you?");p.name=t.replace(/^(?:my name is|i am|i'm|call me)\s+/i,"").trim().slice(0,50);s.step++;return finish2("Nice to meet you, "+p.name+"! "+questions[s.step])}
  if(q===1){if(!/\b(cbse|icse|isc|igcse|ib|state|class|grade|year|semester|university|college|course|school|10th|tenth)\b|\b\d{1,2}\b/i.test(t))return finish2("Could you tell me your board and class, for example CBSE Class 10?");p.board=t.replace(/^(?:i am in|i'm in|i study in)\s+/i,"");if(/\b10th\b/.test(p.board))p.board=p.board.replace(/10th/gi,"Class 10");s.step++;return finish2("Got it — "+p.board+". "+questions[s.step])}
  if(q===2){let list=saidSubjects(t);if(/\ball\b|five subjects/i.test(t)&&/cbse/i.test(p.board))list=Object.keys(catalog);if(!list.length){list=t.replace(/^(?:i (?:study|have|want to study)|my subjects are)\s+/i,"").split(/[,;]|\s+and\s+/i).map(norm).filter(Boolean)}if(!list.length||list.length>15||list.some(x=>x.length>80))return finish2("Please name your subjects, separated by commas. For example, Maths, Science, SST, English, Sanskrit.");p.subjects=[...new Set(list)];s.step++;return finish2("I'll plan for "+p.subjects.join(", ")+". "+questions[s.step])}
  if(q===3){let h=interpretHours(t);if(h===null||h<.5||h>12)return finish2("I need your daily available time, such as '4 hours' or '90 minutes'. Please choose between 30 minutes and 12 hours.");p.hours=h;s.step++;return finish2("Okay, I'll keep each day within "+mins(Math.floor(h*60))+". "+questions[s.step])}
  if(q===4){let d=parseStart(t);if(!d)return finish2("I can start today, tomorrow, or on a date like 2026-12-15. Which works for you?");p.start=d;s.step++;return finish2("Your sprint will run from "+label(d)+" to "+label(add(d,29))+". "+questions[s.step])}
  if(q===5){if(!/\d|none|not started|nothing|completed|done|hard|weak|difficult|scratch|all|zero/i.test(t))return finish2("Tell me your approximate mastery, like 'Science 90%, Maths 90%, SST 25%, English 0%'. If you've not started, type 'all subjects 0%'.");s.profile={...p};let existing=s.chapters.filter(c=>c.source!=="CBSE Class 10 preset");s.chapters=[...makeCatalog(p,t),...existing];generate(false);s.step=6;s.setup={};return finish2(s.chapters.length?"Your plan is ready, "+p.name+"! I've included "+s.chapters.length+" chapters across "+p.subjects.length+" subjects, with lighter sessions for subjects you already know and more practice for difficult ones. Open the 30-day plan, and edit exact chapter mastery in My syllabus.":"Your preferences are saved. Add the chapters for your board using My syllabus or Syllabus research, then rebalance.")}
 }
 // Understand chapter references and update individual or subject feedback.
 let matched=s.chapters.filter(c=>c.title.length>3&&l.includes(c.title.toLowerCase())).sort((a,b)=>b.title.length-a.title.length)[0], subjects=saidSubjects(t).filter(x=>s.profile.subjects.includes(x));
 if(/\b(progress|streak|how much|how many|status|completed so far)\b/.test(l)&&!/%|percent|update|set|change/.test(l))return finish2(conversationStatus())
 let h=interpretHours(t);if(h!==null&&/hour|hr|minute|min|study|available|daily|time/i.test(t)&&/change|only|can|want|have|set|increase|decrease|reduce|update|study/i.test(t)){if(h<.5||h>12)return finish2("Choose a realistic daily time between 30 minutes and 12 hours.");s.profile.hours=h;generate(true);return finish2("I've adjusted your daily budget to "+mins(h*60)+". Your completed sessions are preserved, and remaining chapters are redistributed.")}
 let pr=t.match(/(\d{1,3})\s*(?:%|percent)/i);
 if(pr&&(matched||subjects.length)){let ns=0;for(let c of s.chapters){if(matched?c.id===matched.id:subjects.includes(c.subject)){c.progress=clamp(matched?+pr[1]:progressFor(t,c.subject)??+pr[1],0,100);ns++}}generate(true);return finish2("Updated mastery for "+(matched?matched.title:subjects.join(", "))+" ("+ns+" chapter"+(ns===1?"":"s")+"). I've rebalanced your remaining work.")}
 if(/hard|difficult|weak|struggl|easy|too much|confident/i.test(t)&&(matched||subjects.length)){let hard=!/easy|confident/i.test(t),count=0;for(const c of s.chapters){if(matched?c.id===matched.id:subjects.includes(c.subject)){c.diff=clamp(c.diff+(hard?1:-1),1,5);count++}}generate(true);return finish2("Got it — "+(matched?matched.title:subjects.join(", "))+" feels "+(hard?"challenging":"more manageable")+". I've "+(hard?"increased":"reduced")+" its planning priority for "+count+" chapter"+(count===1?"":"s")+".")}
 if(/missed|behind|reschedule|rebalance|adapt|redistribut|regenerate|catch up/i.test(t)){generate(true);return finish2("No problem. I've moved unfinished work into the remaining sprint days without deleting completed tasks. Check the 30-day plan for the updated schedule.")}
 if(/tomorrow|today|what should i study|task|schedule|plan for/i.test(t)){let dt=/tomorrow/i.test(t)?add(today(),1):today(),d=day(dt),r=(d?.tasks||[]).filter(x=>!x.done);if(subjects.length)r=r.filter(x=>subjects.includes(x.subject));return finish2(r.length?"Here's what to study "+(dt===today()?"today":"tomorrow")+":\n"+r.map(x=>"• "+x.title+" — "+mins(x.min)+" ("+x.type+")").join("\n")+"\nTotal: "+mins(r.reduce((v,x)=>v+x.min,0))+".":"There are no remaining matching tasks for "+label(dt)+". Check the plan or choose a different day.")}
 if(/what.*hard|hardest|priority|weakest|which chapter/i.test(t)){let list=[...s.chapters].filter(c=>!subjects.length||subjects.includes(c.subject)).sort((a,b)=>(b.diff*(100-b.progress))-(a.diff*(100-a.progress))).slice(0,5);return finish2("Your highest priority chapters are:\n"+list.map(c=>"• "+c.title+" — "+Math.round(c.progress)+"% mastered, difficulty "+c.diff+"/5").join("\n"))}
 if(matched)return finish2(matched.title+" ("+matched.subject+") is rated "+matched.diff+"/5 difficulty and "+Math.round(matched.progress)+"% mastered. Tell me if you find it hard or give me its updated mastery percentage. For explanations, open Syllabus research.");
 if(/focus|pomodoro|timer|break/i.test(t))return finish2("Use the Focus room for 25 minutes followed by 5 minutes of rest, or 50 minutes followed by 10 minutes of rest. The break starts automatically after focus time.")
 if(/research|syllabus|chapter|concept/.test(l))return finish2("Use My syllabus to edit exact chapter difficulty and mastery. Syllabus research can look up concepts and official sources; add chapters you find there.")
 return finish2("I understand you're asking about "+t.slice(0,110)+". I can help with your study plan, chapter priorities, difficulty, daily time, progress and missed tasks. Can you tell me which subject or chapter, or what you'd like changed?")
}
let focusLength=25;
function reset(n=focusLength,m="focus"){clearInterval(interval);if(m==="focus")focusLength=n;length=n;mode=m;timer=n*60;running=false;render()}
function tick(){if(!running)return;timer=Math.max(0,Math.ceil((end-Date.now())/1000));clock();if(timer!==0)return;clearInterval(interval);if(mode==="focus"){s.logs.push({date:today(),min:length});s.activity[today()]=true;save();length=focusLength===50?10:5;mode="break";timer=length*60;end=Date.now()+timer*1000;running=true;interval=setInterval(tick,250);toast("Focus complete! Enjoy your "+length+" minute break.");render()}else{running=false;mode="focus";length=focusLength;timer=length*60;toast("Break complete. Ready for the next focus session!");render()}}
function focus(){return heading("Distraction-free study","Focus room","25 minutes + 5 minute break, or 50 minutes + 10 minute break.")+'<div class="split"><div class="card center"><div class="chips" style="justify-content:center"><button data-action="timer:25:focus">25 + 5</button><button data-action="timer:50:focus">50 + 10</button></div><div class="eyebrow">'+(mode==="focus"?"FOCUS SESSION":"REST BREAK")+'</div><div id="clock" class="timer">25:00</div><div class="focus-actions">'+button(running?"Pause":"Start","toggle")+button("Reset","reset","outline")+'</div><p class="muted" style="margin-top:20px">A '+(focusLength===50?10:5)+' minute break begins automatically after your focus session. After your break, start the next study session when ready.</p></div><div class="stack"><div class="card"><h3>Focus history</h3><p class="muted">'+s.logs.length+' sessions · '+mins(s.logs.reduce((v,x)=>v+x.min,0))+' focus time</p>'+s.logs.slice(-5).reverse().map(x=>'<div class="task"><div>'+label(x.date)+'</div><b>'+x.min+' min</b></div>').join("")+'</div>'+calendar()+'</div></div>'}
function migratePlan(){if(s.profile&&s.planVersion!==V2){generate(true);toast("Your schedule has been upgraded to include every chapter.")}}
migratePlan();render();

/* Optional planner mode: finish each remaining chapter on one date. */
(() => {
  const originalGenerate = generate;
  const originalPage = planPage;
  const weight = chapter => (1 + chapter.diff * 0.4) * Math.max(0.12, 1 - chapter.progress / 100);
  generate = function (preserve = true) {
    if (!s.profile || s.scheduleStyle !== "whole-chapter") return originalGenerate(preserve);
    const dailyMinutes = Math.floor(s.profile.hours * 60);
    const old = new Map(s.plan.map(day => [day.date, day]));
    const days = Array.from({length: 30}, (_, index) => {
      const date = add(s.profile.start, index);
      const tasks = preserve ? (old.get(date)?.tasks || []).filter(task => task.done) : [];
      return {date, tasks, buffer: Boolean(s.weeklyBuffer && index % 7 === 6)};
    });
    const slots = days.filter(day => !day.buffer && (!preserve || day.date >= today())).map(day => ({
      day, chapters: [], load: 0,
      minutes: Math.max(0, dailyMinutes - day.tasks.reduce((total, task) => total + task.min, 0))
    }));
    const chapters = s.chapters.filter(chapter => chapter.progress < 99.99)
      .sort((a,b) => weight(b) - weight(a));
    let missing = 0;
    for (const chapter of chapters) {
      const eligible = slots.filter(slot => (slot.chapters.length + 1) * 15 <= slot.minutes);
      const best = eligible.sort((a,b) => a.load / a.minutes - b.load / b.minutes)[0];
      if (!best) { missing++; continue; }
      best.chapters.push(chapter);
      best.load += weight(chapter);
    }
    for (const {day, chapters: group, load, minutes} of slots) {
      if (!group.length) continue;
      const extra = minutes - group.length * 15;
      const shares = group.map(chapter => extra * weight(chapter) / load);
      const lengths = shares.map(share => 15 + Math.floor(share));
      const order = group.map((_, i) => i).sort((a,b) => (shares[b] % 1) - (shares[a] % 1));
      const remainder = minutes - lengths.reduce((a,b) => a+b,0);
      for (const i of order.slice(0,remainder)) lengths[i]++;
      group.forEach((chapter, i) => day.tasks.push({
        id:id(), cid:chapter.id, subject:chapter.subject, title:chapter.title,
        type:"Finish chapter: learn, recall, practise and correct", min:lengths[i],
        delta:100-chapter.progress, done:false
      }));
    }
    s.plan = days;
    s.unallocated = missing;
    s.planVersion = V2;
    save();
  };
  planPage = function () {
    let html = originalPage();
    if (!s.profile) return html;
    const active = s.scheduleStyle === "whole-chapter";
    const control = '<button class="button outline" type="button" data-chapter-mode>' +
      (active ? 'Switch to spaced sessions' : 'Finish chapters in one day') + '</button>';
    const flex = active ? '<button type="button" class="button outline" data-flex-days>' + (s.weeklyBuffer ? 'Remove weekly free days' : 'Reserve weekly free days') + '</button>' : '';
    if (active && s.weeklyBuffer) {
      for (const day of s.plan.filter(d => d.buffer)) {
        const heading = '<summary><b>' + label(day.date);
        html = html.replace(heading, heading + ' <span class="pill">Free day</span>');
      }
    }
    return html.replace('<section class="week">', control + flex + '<section class="week">');
  };
  document.addEventListener("click", event => {
    if (event.target.closest("[data-flex-days]")) {
      s.weeklyBuffer = !s.weeklyBuffer;
      generate(true);
      render();
      return;
    }
    if (!event.target.closest("[data-chapter-mode]")) return;
    s.scheduleStyle = s.scheduleStyle === "whole-chapter" ? "spaced" : "whole-chapter";
    generate(true);
    render();
  });
})();
