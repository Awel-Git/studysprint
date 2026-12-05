/* StudySprint account and private cloud sync. */
(() => {
  const cfg={apiKey:"AIzaSyArvRxcPUYGN2wg7w2ZgISFXNTyA7SUdS4",authDomain:"studysprint-b9409.firebaseapp.com",projectId:"studysprint-b9409",storageBucket:"studysprint-b9409.firebasestorage.app",messagingSenderId:"632864162106",appId:"1:632864162106:web:8e1fa387f9bfdf3b689003"};
  const fresh=()=>({profile:null,chapters:[],plan:[],activity:{},logs:[],theme:"light",chat:[],step:0,setup:{},planVersion:2});
  const decode=raw=>{const v=JSON.parse(raw);if(!v||typeof v!=="object"||!Array.isArray(v.chapters)||!Array.isArray(v.plan)||!Array.isArray(v.logs)||!Array.isArray(v.chat)||!v.activity||!v.setup)throw Error("Invalid saved data");return {...fresh(),...v};};
  const guest=()=>{try{return decode(localStorage.getItem("sprint")||JSON.stringify(fresh()));}catch{return fresh();}};
  const guestHas=v=>!!(v.profile||v.chapters.length||v.logs.length||v.step||Object.keys(v.activity).length);
  let A,D,auth,db,user=null,ready=false,loading=false,pending=null,job=null,writing=null,revision=0,unsub=null,status="Connecting…",epoch=0;
  const originalSave=save,originalHeader=header;
  const btn=document.createElement("button");btn.id="accountButton";btn.className="button outline account-button";btn.type="button";btn.textContent="Connecting…";
  document.querySelector(".header-end").append(btn);
  const dlg=document.createElement("dialog");dlg.id="accountDialog";dlg.setAttribute("aria-label","Your StudySprint account");document.body.append(dlg);
  const privacy=document.querySelector("footer span");
  const syncUI=()=>{btn.textContent=user?"☁ "+status:ready?"Sign in":"Connecting…";btn.title=user?(user.email||"Account")+" · "+status:"Sign in to save across devices";btn.disabled=!ready||loading;privacy.textContent=user?"StudySprint · Private cloud account · "+status:"StudySprint · Guest progress stays in this browser";};
  const setStatus=v=>{status=v;syncUI();};
  header=function(){originalHeader();syncUI();};
  const lock=v=>{loading=v;document.querySelector(".shell").inert=v;syncUI();};
  const switchState=v=>{clearInterval(interval);running=false;focusLength=25;length=25;mode="focus";timer=1500;results=[];s=v;selected=today();month=parse(selected);if($("modal").open)close();go("home");};
  const ref=u=>D.doc(db,"users",u.uid);
  const flush=async()=>{
    clearTimeout(job);job=null;
    if(writing){await writing;if(pending)return flush();return;}
    if(!pending||!user||loading)return;
    const packet=pending,owner=user,ver=revision;pending=null;
    setStatus("Saving…");
    writing=D.setDoc(ref(owner),{state:packet,updatedAt:D.serverTimestamp()}).then(()=>{if(user?.uid===owner.uid&&revision===ver&&!pending)setStatus("Synced");}).catch(()=>{if(user?.uid===owner.uid){pending=pending||packet;setStatus("Not synced");throw Error("Cloud save failed");}}).finally(()=>writing=null);
    return writing;
  };
  save=function(){
    if(!user){if(!loading)originalSave();return;}
    if(loading)return;
    pending=JSON.stringify(s);revision++;
    setStatus("Saving…");clearTimeout(job);job=setTimeout(()=>flush().catch(()=>{}),500);
  };
  const errorText=e=>({"auth/popup-closed-by-user":"Sign-in was closed. Try again.","auth/popup-blocked":"Allow popups for this site and try again, or sign in with email.","auth/unauthorized-domain":"This site is not yet authorized for Google sign-in.","auth/email-already-in-use":"An account already exists. Sign in instead.","auth/invalid-credential":"Email or password is incorrect.","auth/weak-password":"Use at least 6 characters.","auth/network-request-failed":"Connection unavailable. Try again.","auth/too-many-requests":"Too many attempts. Please wait and try again.","auth/invalid-email":"Enter a valid email address."}[e?.code]||"Could not complete that action. Please try again.");
  const show=(html)=>{dlg.innerHTML='<div class="row card-head"><h2>Your account</h2><button class="plain" type="button" data-ac="close" aria-label="Close">✕</button></div>'+html+'<p id="accountError" role="status" class="note" hidden></p>';if(!dlg.open)dlg.showModal();};
  const err=t=>{const e=$("accountError");if(e){e.hidden=false;e.textContent=t;}else toast(t)};
  const account=()=>{
    if(!ready)return;
    if(user){show('<p>Signed in as <b>'+E(user.email||user.displayName||"Student")+'</b></p><p class="muted">Your schedule, streak, focus sessions, preferences and chat are saved privately to your account.</p><p>Cloud status: <b>'+E(status)+'</b></p><div class="account-actions"><button type="button" class="button outline" data-ac="retry">Sync now</button><button type="button" class="button" data-ac="out">Sign out</button></div>');return;}
    show('<p class="muted">Keep your study plan and progress on every device. Guest mode stays available.</p><button class="button account-google" type="button" data-ac="google">Continue with Google</button><div class="account-or">or use email</div><form id="accountForm"><div class="field"><label for="accountEmail">Email address</label><input id="accountEmail" name="email" type="email" autocomplete="email" required></div><div class="field"><label for="accountPassword">Password</label><input id="accountPassword" name="password" type="password" autocomplete="current-password" minlength="6" required></div><div class="account-actions"><button class="button" type="submit" value="in">Sign in</button><button class="button outline" type="submit" value="create">Create account</button></div><button class="plain" type="button" data-ac="forgot">Forgot password?</button></form>');
  };
  btn.addEventListener("click",account);
  const busy=async fn=>{const buttons=[...dlg.querySelectorAll("button")];buttons.forEach(b=>b.disabled=true);try{await fn();}catch(e){err(errorText(e));}finally{buttons.forEach(b=>b.disabled=false);}};
  dlg.addEventListener("click",e=>{const b=e.target.closest("[data-ac]");if(!b)return;const action=b.dataset.ac;if(action==="close"){dlg.close();return;}
    if(action==="google")busy(()=>A.signInWithPopup(auth,new A.GoogleAuthProvider()));
    if(action==="forgot")busy(async()=>{const email=$("accountEmail").value.trim();if(!email){err("Enter your email first.");return;}await A.sendPasswordResetEmail(auth,email);err("If an account exists, a password reset email will be sent.");});
    if(action==="retry")busy(async()=>{await flush();err(status==="Synced"?"Your progress is synced.":status);});
    if(action==="out")busy(async()=>{if(pending||writing)await flush();await A.signOut(auth);dlg.close();});
  });
  dlg.addEventListener("submit",e=>{if(e.target.id!=="accountForm")return;e.preventDefault();const f=new FormData(e.target),email=String(f.get("email")).trim(),password=String(f.get("password"));busy(()=>e.submitter?.value==="create"?A.createUserWithEmailAndPassword(auth,email,password):A.signInWithEmailAndPassword(auth,email,password));});
  dlg.addEventListener("cancel",e=>{if(loading)e.preventDefault();});
  async function chooseImport(local){
    if(!guestHas(local))return fresh();
    return new Promise(resolve=>{
      show('<p>Import your guest study progress from this browser into your new account?</p><p class="muted">Only import if this is your own progress. Otherwise, start with a blank account.</p><div class="account-actions"><button class="button" type="button" id="importGuest">Import my progress</button><button class="button outline" type="button" id="newGuest">Start fresh</button></div>');
      dlg.querySelector('[data-ac="close"]').hidden=true;
      $("importGuest").onclick=()=>{dlg.close();resolve(local);};
      $("newGuest").onclick=()=>{dlg.close();resolve(fresh());};
    });
  }
  async function loadAccount(u){
    const current=++epoch;unsub?.();unsub=null;clearTimeout(job);pending=null;user=u;lock(true);
    switchState(u?fresh():guest());
    if(!u){ready=true;lock(false);setStatus("Guest");if(dlg.open)dlg.close();return;}
    setStatus("Loading…");
    try{
      const snap=await D.getDoc(ref(u));if(current!==epoch)return;
      if(snap.exists()){switchState(decode(snap.data().state));if(dlg.open)dlg.close();}
      else{const v=await chooseImport(guest());if(current!==epoch)return;switchState(v);}
      ready=true;lock(false);setStatus("Synced");
      if(!snap.exists())save();
      migratePlan();render();
      unsub=D.onSnapshot(ref(u),doc=>{if(current!==epoch||loading||pending||writing||!doc.exists()||doc.metadata.hasPendingWrites)return;try{const next=decode(doc.data().state);if(JSON.stringify(next)!==JSON.stringify(s)){s=next;render();}setStatus("Synced");}catch{setStatus("Invalid cloud data");}},()=>setStatus("Not synced"));
    }catch{
      if(current!==epoch)return;
      ready=true;lock(false);setStatus("Load failed");document.querySelector(".shell").inert=true;
      show('<p>We could not load your private progress. Nothing has been overwritten.</p><div class="account-actions"><button type="button" class="button" id="retryLoad">Retry</button><button type="button" class="button outline" data-ac="out">Sign out</button></div>');dlg.querySelector('[data-ac="close"]').hidden=true;$("retryLoad").onclick=()=>loadAccount(u);
    }
  }
  dlg.addEventListener("cancel",e=>{if(status==="Load failed")e.preventDefault();});
  window.addEventListener("online",()=>{if(pending)flush().catch(()=>{});});
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&pending)flush().catch(()=>{});});
  (async()=>{try{const base="https://www.gstatic.com/firebasejs/11.10.0/";const [F,authSDK,dbSDK]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-firestore.js")]);A=authSDK;D=dbSDK;const app=F.initializeApp(cfg);auth=A.getAuth(app);db=D.getFirestore(app);A.onAuthStateChanged(auth,u=>loadAccount(u));}catch{ready=false;btn.disabled=false;btn.textContent="Account unavailable";btn.title="Could not connect. Reload to try again.";privacy.textContent="StudySprint · Guest progress stays in this browser";}})();
})();
