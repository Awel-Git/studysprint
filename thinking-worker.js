/* Local Qwen3 reasoning engine; no API keys or chat sent to a remote provider. */
let pipe=null,loading=null;
const post=(kind,data={})=>self.postMessage({kind,...data});
const status=(phase,detail)=>post("status",{phase,detail});
async function initialize(){
  if(pipe)return pipe;
  if(loading)return loading;
  loading=(async()=>{
    status("loading","Loading the AI runtime…");
    const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
    env.allowLocalModels=false;env.useBrowserCache=true; if(env.backends?.onnx?.wasm){env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;}
    const gpu=typeof navigator!=="undefined"&&navigator.gpu;
    const progress=p=>{if(p.status==="progress"){const pct=Math.round(p.progress||0);status("loading","Downloading model weights: "+pct+"% of "+(p.file||"current file")+". Keep this tab open.");}else if(p.status==="initiate")status("loading","Preparing "+p.file+"…");};
    const model="onnx-community/Qwen3-0.6B-ONNX";
    if(gpu){try{const adapter=await gpu.requestAdapter();if(adapter){const dtype=adapter.features.has("shader-f16")?"q4f16":"q4";pipe=await pipeline("text-generation",model,{device:"webgpu",dtype,progress_callback:progress});}}catch{pipe=null;}}
    if(!pipe){status("loading","Loading CPU-compatible model (may take a while)…");pipe=await pipeline("text-generation","onnx-community/SmolLM2-360M-Instruct-ONNX",{device:"wasm",dtype:"q4",progress_callback:progress});}
    post("ready");return pipe;
  })();
  try{return await loading;}finally{loading=null;}
}
self.onmessage=async e=>{
  const {kind,id,facts,history,question}=e.data;if(kind!=="ask")return;
  try{
    const model=await initialize();
    status("thinking","Reasoning through your question…");
    const system="You are StudySprint, a helpful, concise study coach for school students. Read the latest question carefully; respond directly. Explain a concept if asked, or give realistic study advice with breaks and rest. Use the provided real plan facts, do not invent tasks, dates, scores, syllabus scope or completion. Never claim a plan was changed: you cannot change it. If asked to change the plan, explain the exact quick command to make the change: for example ‘set daily study time to 3 hours’, ‘Electricity is hard’, or ‘rebalance my plan’. If unsure, ask one specific clarifying question or clearly say you are uncertain. Use simple plain text. Never output hidden reasoning; provide the final answer only. Keep response under 180 words.";
    const recent=(history||[]).slice(-6).map(({role,content})=>role.toUpperCase()+": "+String(content).slice(0,800)).join("\n");
    const messages=[{role:"system",content:system},{role:"user",content:"My saved study context:\n"+JSON.stringify(facts)+"\nRecent conversation:\n"+recent+"\nLATEST QUESTION: "+question+"\nThink carefully, then answer the latest question."}];
    const result=await model(messages,{max_new_tokens:256,do_sample:false,return_full_text:false});
    let answer=result?.[0]?.generated_text;
    if(Array.isArray(answer))answer=answer[answer.length-1]?.content;
    answer=String(answer||"");
    // The model may spend its token budget in thinking mode. Retry without the thinking prefix to ensure a final answer.
    let final=answer.replace(/<think>[\s\S]*?<\/think>/gi,"").replace(/^[\s\S]*?<\/think>/i,"").replace(/<think>[\s\S]*$/i,"").trim();
    if(final.length<5){
      const retry=await model([{...messages[0]},{role:"user",content:messages[1].content+"\n/no_think"}],{max_new_tokens:220,do_sample:false,return_full_text:false});
      final=retry?.[0]?.generated_text;if(Array.isArray(final))final=final[final.length-1]?.content;final=String(final||"").replace(/<think>[\s\S]*?<\/think>/gi,"").replace(/^[\s\S]*?<\/think>/i,"").trim();
    }
    if(final.length<5||final.includes("<think>"))throw Error("The model did not produce a final answer. Try a shorter question.");
    post("answer",{id,answer:final});
  }catch(err){post("error",{id,detail:"Local AI could not complete the request. Check your connection for the first download, available memory, or try another browser."});}
};

