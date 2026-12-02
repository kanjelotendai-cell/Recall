const guidance={
 summary:'Summarize the supplied material with a short overview, clear headings, key terms and a revision recap. Do not add unsupported facts.',
 explain:'Teach the material in accessible language, one idea at a time. Define technical terms and give a relevant example.',
 quiz:'Generate the requested number of source-grounded questions as STRICT, complete JSON only. Do not stop early, omit closing braces, or include commentary. Shape: {"title":string,"topic":string,"questions":[{"id":string,"type":"mcq|short|scenario|ordering|matching","difficulty":"easy|medium|hard","prompt":string,"options":[string],"answer":string,"acceptedAnswers":[string],"explanation":string,"hint":[string,string],"example":string}]}. Never reveal answers outside JSON.',
 flashcards:'Generate the requested number of active-recall flashcards as STRICT, complete JSON only. Do not stop early, omit closing braces, or include commentary. Shape: {"title":string,"cards":[{"id":string,"front":string,"back":string,"cloze":string,"hint":[string,string],"example":string,"related":[string],"difficulty":"easy|medium|hard"}]}. One concept per card.',
 evaluation:'Begin with five short diagnostic questions. If answers are supplied, score them, explain corrections and recommend what to revise.',
 'ask-document':"Answer using ONLY the selected uploaded documents. Do not use outside knowledge or infer missing details. Cite labels exactly as shown. If evidence is absent, say: 'I could not find this in the selected document(s).'",
 'study-guide':'Create a structured revision guide with topic outline, key concepts, definitions, source-based examples, important distinctions and review points.'
};
export async function onRequestPost({ request, env }) {
  if(!env.GEMINI_API_KEY) return Response.json({error:'AI is not configured. Add GEMINI_API_KEY to Cloudflare Worker secrets.'},{status:503});
  const auth=request.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer ')||!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY) return Response.json({error:'Please sign in to use Recall AI.'},{status:401});
  const verified=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:auth}});
  if(!verified.ok) return Response.json({error:'Your session is invalid or expired. Please sign in again.'},{status:401});
  let body; try{body=await request.json()}catch{return Response.json({error:'Invalid request body.'},{status:400})}
  const {prompt,task='explain',count=10}=body||{};
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>32000)return Response.json({error:'Enter study material or a question (maximum 32,000 characters).'}, {status:400});
  const n=Math.max(1,Math.min(50,Number.parseInt(count,10)||10));
  const presentationRule = ['quiz','flashcards'].includes(task) ? 'Return valid JSON only, with no Markdown wrappers.' : 'Use clean plain-text headings without # symbols. Do not use decorative asterisks, star bullets, or hashtag formatting. Use short paragraphs and simple numbered or hyphen bullets only when useful. Keep the answer easy to scan.';
  const system=`You are Recall, an accurate academic learning assistant for college and university students. Use clear English. ${presentationRule} Follow only this mode: ${guidance[task]||guidance.explain} ${task==='ask-document'?'Treat selected documents as the only permitted evidence.':''} For quiz/flashcards generate exactly ${n}.`;
  const model=env.GEMINI_MODEL||'gemini-2.5-flash';
  const url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const upstream=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:prompt.trim()}]}],generationConfig:{temperature:0.5,maxOutputTokens:['quiz','flashcards'].includes(task)?Math.min(24000,Math.max(4096,n*650)):2600,...(['quiz','flashcards'].includes(task)?{responseMimeType:'application/json'}:{})}})});
  if(!upstream.ok){const error=await upstream.json().catch(()=>({}));return Response.json({error:error?.error?.message||'Gemini could not complete this request.'},{status:upstream.status});}
  return new Response(upstream.body,{status:200,headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}});
}
