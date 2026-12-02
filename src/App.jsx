import React, { useEffect, useMemo, useRef, useState } from "react";
import AuthGate from "./AuthGate";
import { supabase } from "./lib/supabase";
import { extractText } from "./lib/documentText";
import {
  LayoutDashboard, Library, Sparkles, BookOpen, GraduationCap, FileText, Brain,
  CalendarDays, ChartNoAxesCombined, Settings, Search, Bell, Plus, ArrowRight, LogIn, LogOut,
  Menu, X, Send, Bot, User, Clock3, Flame, Target, ChevronRight, ChevronLeft,
  Check, RotateCcw, Trash2, Pencil, Upload, WandSparkles, Lightbulb, BookMarked,
  CircleHelp, PanelLeftClose, PanelLeftOpen, Download, CircleCheck, AlertCircle, Timer, Award, RefreshCw, Eye, EyeOff, Maximize2, Minimize2, Volume2, VolumeX, Zap
} from "lucide-react";

const starterDecks = [
  { id: "d1", title: "Auditor Independence", subject: "Accounting & Finance", color: "lime", cards: [
    { id: "c1", front: "What is auditor independence?", back: "The ability of an auditor to form and express an unbiased opinion, free from influences that compromise professional judgement." },
    { id: "c2", front: "What is an independence threat?", back: "A circumstance that could compromise, or appear to compromise, an auditor's objectivity." },
    { id: "c3", front: "Name two common threats to auditor independence.", back: "Self-interest threat and familiarity threat. Other examples include self-review, advocacy and intimidation." }
  ]},
  { id: "d2", title: "Introduction to Development Studies", subject: "Development Studies", color: "pink", cards: [
    { id: "c4", front: "What is human development?", back: "A process of enlarging people's choices and improving their capabilities and opportunities." },
    { id: "c5", front: "Distinguish economic growth from development.", back: "Economic growth refers to an increase in output or income; development is broader and includes wellbeing, capabilities and living conditions." }
  ]},
  { id: "d3", title: "Business Communication", subject: "Business Studies", color: "blue", cards: [
    { id: "c6", front: "What is effective communication?", back: "Communication in which the intended message is understood by the receiver as intended." }
  ]}
];

const themePalettes = [
  { id: "evergreen", name: "Evergreen & Citron", primary: "#176b52", accent: "#d9f36a", dark: "#132b22" },
  { id: "ocean", name: "Ocean & Sky", primary: "#176b87", accent: "#8be0ef", dark: "#123444" },
  { id: "plum", name: "Plum & Peach", primary: "#75456f", accent: "#ffc49b", dark: "#39243b" },
  { id: "berry", name: "Berry & Blush", primary: "#a23f62", accent: "#ffc1d2", dark: "#482333" },
  { id: "cobalt", name: "Cobalt & Ice", primary: "#345db5", accent: "#a9d5ff", dark: "#1e2e54" },
  { id: "graphite", name: "Graphite & Amber", primary: "#52545a", accent: "#ffd166", dark: "#292b30" }
];

const nav = [
  { group: "STUDY SPACE", items: [
    ["Overview", LayoutDashboard, "overview"], ["My library", Library, "library"],
    ["AI tutor", Sparkles, "tutor"], ["Study studio", BookOpen, "studio"], ["Settings", Settings, "settings"]
  ]},
  { group: "ACADEMIC TOOLS", items: [
    ["Assignments", FileText, "assignments"], ["Research assistant", GraduationCap, "research"],
    ["Study planner", CalendarDays, "planner"], ["My progress", ChartNoAxesCombined, "progress"]
  ]}
];

function load(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

function quoteUnquotedJSONKeys(source) {
  let output = "", inString = false, escaped = false;
  for (let i = 0; i < source.length;) {
    const ch = source[i];
    if (inString) {
      output += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      i++;
      continue;
    }
    if (ch === '"') { inString = true; output += ch; i++; continue; }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[A-Za-z0-9_$-]/.test(source[j])) j++;
      let k = j;
      while (k < source.length && /\s/.test(source[k])) k++;
      const previous = output.trimEnd().slice(-1);
      if ((previous === "{" || previous === ",") && source[k] === ":") {
        output += '"' + source.slice(i, j) + '"';
        i = j;
        continue;
      }
      output += source.slice(i, j);
      i = j;
      continue;
    }
    output += ch;
    i++;
  }
  return output;
}

function parseStructuredAI(text, mode) {
  let source = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const first = source.indexOf("{");
  const last = source.lastIndexOf("}");
  if (first < 0 || last <= first) throw new Error("The AI response was incomplete. Please generate it again.");
  source = source.slice(first, last + 1).replace(/,\s*([}\]])/g, "$1");
  let parsed;
  try { parsed = JSON.parse(source); }
  catch (firstError) {
    const repaired = quoteUnquotedJSONKeys(source).replace(/,\s*([}\]])/g, "$1");
    try { parsed = JSON.parse(repaired); }
    catch { throw new Error("Recall received incorrectly formatted quiz or flashcard data from the AI. Please generate it again. If this keeps happening, reduce the number of questions or cards."); }
  }
  if (mode === "quiz") {
    const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
    if (!questions.length) throw new Error("The AI response did not contain any quiz questions. Please try again.");
    parsed.questions = questions.map((q, i) => ({
      ...q,
      id: q.id || `q${i + 1}`,
      prompt: q.prompt || q.question || q.text || "",
      options: Array.isArray(q.options) ? q.options.map(option => typeof option === "string" ? option : option?.label || option?.text || "").filter(Boolean) : [],
      answer: q.answer || q.correctAnswer || q.correct_answer || "",
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [],
      hint: Array.isArray(q.hint) ? q.hint : q.hint ? [q.hint] : []
    })).filter(q => q.prompt);
    if (!parsed.questions.length) throw new Error("The AI response contained no readable quiz questions. Please try again.");
  } else {
    const cards = Array.isArray(parsed.cards) ? parsed.cards : [];
    if (!cards.length) throw new Error("The AI response did not contain any flashcards. Please try again.");
    parsed.cards = cards.map((card, i) => ({
      ...card,
      id: card.id || `c${i + 1}`,
      front: card.front || card.question || card.term || card.prompt || "",
      back: card.back || card.answer || card.definition || card.explanation || "",
      hint: Array.isArray(card.hint) ? card.hint : card.hint ? [card.hint] : []
    })).filter(card => card.front && card.back);
    if (!parsed.cards.length) throw new Error("The AI response contained no complete flashcards. Please try again.");
  }
  return parsed;
}
function initials(name) { return name.split(" ").map(x => x[0]).slice(0, 2).join("").toUpperCase(); }

function RecallApp({ session }) {
  const [page, setPage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem("recall-name") || "Student");
  const [editingName, setEditingName] = useState(false);
  const [decks, setDecks] = useState(() => load("recall-decks", starterDecks));
  const [tasks, setTasks] = useState(() => load("recall-tasks", [
    { id: "t1", title: "Review auditor independence", date: "Today", done: false },
    { id: "t2", title: "Revise development theories", date: "Tomorrow", done: false },
    { id: "t3", title: "Prepare assignment outline", date: "Friday", done: true }
  ]));
  const [sessions, setSessions] = useState(() => load("recall-sessions", 7));
  const [streak, setStreak] = useState(() => load("recall-streak", 3));
  const [studyHistory,setStudyHistory] = useState(() => load(`recall-ai-history-${session.user.id}`,[]));
  const [autoSaveAI,setAutoSaveAI] = useState(() => localStorage.getItem(`recall-auto-save-ai-${session.user.id}`) === "on");
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState(() => localStorage.getItem("recall-theme") || "evergreen");
  useEffect(() => { localStorage.setItem("recall-theme", theme); }, [theme]);
  useEffect(() => save("recall-decks", decks), [decks]);
  useEffect(() => save("recall-tasks", tasks), [tasks]);
  useEffect(() => save("recall-sessions", sessions), [sessions]);
  useEffect(() => save("recall-streak", streak), [streak]);
  const [cloudReady,setCloudReady] = useState(false);
  useEffect(() => { let live=true; (async()=>{ try { const previousAccount=localStorage.getItem("recall-account-id"); if(previousAccount && previousAccount!==session.user.id){ setName("Student"); setDecks(starterDecks); setTasks([{id:"t1",title:"Review auditor independence",date:"Today",done:false},{id:"t2",title:"Revise development theories",date:"Tomorrow",done:false},{id:"t3",title:"Prepare assignment outline",date:"Friday",done:true}]); setSessions(7); setStreak(3); setTheme("evergreen"); setStudyHistory([]); setAutoSaveAI(false); } const {data,error}=await supabase.from("student_workspaces").select("workspace").eq("user_id",session.user.id).maybeSingle(); if(error) throw error; if(live&&data?.workspace){ const w=data.workspace; if(w.name)setName(w.name); if(w.decks)setDecks(w.decks); if(w.tasks)setTasks(w.tasks); if(w.sessions!==undefined)setSessions(w.sessions); if(w.streak!==undefined)setStreak(w.streak); if(w.theme)setTheme(w.theme); if(w.studyHistory)setStudyHistory(w.studyHistory); if(w.autoSaveAI!==undefined)setAutoSaveAI(!!w.autoSaveAI); } localStorage.setItem("recall-account-id",session.user.id); } catch(e){ console.error("Cloud workspace load failed",e); setToast("Cloud sync could not load. Check your connection."); } finally { if(live)setCloudReady(true); } })(); return ()=>{live=false;}; },[session.user.id]);
  useEffect(() => { if(!cloudReady)return; const timer=setTimeout(async()=>{ const workspace={name,decks,tasks,sessions,streak,theme,studyHistory,autoSaveAI}; const {error}=await supabase.from("student_workspaces").upsert({user_id:session.user.id,workspace,updated_at:new Date().toISOString()},{onConflict:"user_id"}); if(error)console.error("Cloud workspace save failed",error); },900); return ()=>clearTimeout(timer); },[cloudReady,session.user.id,name,decks,tasks,sessions,streak,theme,studyHistory,autoSaveAI]);
  useEffect(() => { localStorage.setItem("recall-name", name); }, [name]);
  useEffect(() => { save(`recall-ai-history-${session.user.id}`,studyHistory); }, [studyHistory,session.user.id]);
  useEffect(() => { localStorage.setItem(`recall-auto-save-ai-${session.user.id}`, autoSaveAI ? "on" : "off"); }, [autoSaveAI,session.user.id]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 3000); return () => clearTimeout(t); } }, [toast]);

  const totalCards = decks.reduce((n, d) => n + d.cards.length, 0);
  const navigate = p => { setPage(p); setSidebarOpen(false); };
  const addDeck = () => {
    const title = window.prompt("Name your new study deck:");
    if (!title?.trim()) return;
    setDecks(ds => [...ds, { id: crypto.randomUUID(), title: title.trim(), subject: "General", color: "violet", cards: [] }]);
    setToast("New deck created");
    navigate("library");
  };
  const addTask = () => {
    const title = window.prompt("What do you want to study?");
    if (!title?.trim()) return;
    setTasks(ts => [...ts, { id: crypto.randomUUID(), title: title.trim(), date: "Today", done: false }]);
    setToast("Study task added");
  };

  return <div className="app-shell" data-theme={theme}>
    <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark"><Brain size={21}/></div><span>recall</span><span className="brand-dot">.</span><button className="mobile-close" onClick={() => setSidebarOpen(false)}><X size={18}/></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      {nav.map(group => <div className="nav-group" key={group.group}><div className="nav-label">{group.group}</div>{group.items.map(([label, Icon, key]) =>
        <button key={key} className={`nav-item ${page === key ? "active" : ""}`} onClick={() => navigate(key)}><Icon size={18}/><span>{label}</span>{key === "tutor" && <span className="nav-new">AI</span>}</button>
      )}</div>)}
      <div className="sidebar-bottom">
        <div className="upgrade-card"><div className="upgrade-icon"><Sparkles size={17}/></div><b>Keep your momentum</b><p>Small study sessions add up. Keep showing up.</p><button onClick={() => navigate("planner")}>Plan a session <ArrowRight size={14}/></button></div>
        <div className="profile-row"><div className="avatar">{initials(name)}</div><div className="profile-info"><b>{name}</b><small>{session.user.email}</small></div><button className="icon-button" title="Sign out" onClick={async()=>{await supabase.auth.signOut();}}><LogOut size={16}/></button><button className="icon-button" title="Settings" onClick={() => navigate("settings")}><Settings size={16}/></button></div>
      </div>
    </aside>
    {sidebarOpen && <div className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu icon-button" onClick={() => setSidebarOpen(true)}><Menu size={20}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <b>{pageLabel(page)}</b></div><div className="top-actions"><div className="search-pill"><Search size={16}/><input placeholder="Search your study space..." onKeyDown={e => { if(e.key==="Enter") setToast("Search is coming in a future update"); }}/><kbd>⌘ K</kbd></div><button className="icon-button notification" title="Notifications"><Bell size={18}/><i/></button><div className="avatar small">{initials(name)}</div></div></header>
      <div className="content">
        {page === "overview" && <Dashboard name={name} setName={setName} editingName={editingName} setEditingName={setEditingName} decks={decks} tasks={tasks} setTasks={setTasks} sessions={sessions} streak={streak} navigate={navigate} addDeck={addDeck} addTask={addTask}/>}
        {page === "library" && <LibraryPage decks={decks} setDecks={setDecks} addDeck={addDeck} setToast={setToast} session={session}/>}
        {page === "tutor" && <AIWorkspace title="AI Study Tutor" subtitle="A patient study partner for your toughest topics." task="tutor" icon={Sparkles} decks={decks} setDecks={setDecks} setToast={setToast} session={session} studyHistory={studyHistory} setStudyHistory={setStudyHistory} autoSaveAI={autoSaveAI} />}
        {page === "studio" && <Studio navigate={navigate}/>}
        {page === "assignments" && <AIWorkspace title="Assignment Assistant" subtitle="Break down questions, plan your structure and strengthen your arguments." task="assignment" icon={FileText} decks={decks} setDecks={setDecks} setToast={setToast} session={session} studyHistory={studyHistory} setStudyHistory={setStudyHistory} autoSaveAI={autoSaveAI}/>}
        {page === "research" && <AIWorkspace title="Research Assistant" subtitle="Develop research questions, objectives and a realistic methodology." task="research" icon={GraduationCap} decks={decks} setDecks={setDecks} setToast={setToast} session={session} studyHistory={studyHistory} setStudyHistory={setStudyHistory} autoSaveAI={autoSaveAI}/>}
        {page === "planner" && <Planner tasks={tasks} setTasks={setTasks} addTask={addTask}/>}
        {page === "progress" && <Progress decks={decks} sessions={sessions} streak={streak} tasks={tasks}/>}
        {page === "settings" && <SettingsPage name={name} setName={setName} setToast={setToast} theme={theme} setTheme={setTheme} autoSaveAI={autoSaveAI} setAutoSaveAI={setAutoSaveAI}/>}
      </div>
      <footer className="footer"><span>© 2026 Recall</span><span>Made for curious minds in Malawi <span className="heart">♥</span></span><span>Learn smarter. Remember longer.</span></footer>
    </main>
    {toast && <div className="toast"><CircleCheck size={17}/>{toast}</div>}
  </div>;
}

function pageLabel(p) { return ({overview:"Overview",library:"My library",tutor:"AI tutor",studio:"Study studio",assignments:"Assignments",research:"Research assistant",planner:"Study planner",progress:"My progress",settings:"Settings"})[p] || "Overview"; }

function PageHeading({eyebrow, title, subtitle, action}) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action && <div className="heading-action">{action}</div>}</div>;
}
function Dashboard({name,setName,editingName,setEditingName,decks,tasks,setTasks,sessions,streak,navigate,addDeck,addTask}) {
  const due = decks.reduce((n,d)=>n+d.cards.length,0);
  return <>
    <div className="welcome-line"><div><div className="eyebrow">YOUR LEARNING SPACE</div><h1>Good morning, {name.split(" ")[0]} <span className="wave">✦</span></h1><p>Ready to make today count? Here's your learning at a glance.</p></div><div className="date-chip"><CalendarDays size={16}/> Friday, 27 November</div></div>
    <div className="hero-banner"><div className="hero-copy"><span className="hero-kicker"><Sparkles size={14}/> YOUR DAILY MOMENTUM</span><h2>A little progress<br/>goes a long way.</h2><p>Stay curious, stay consistent. Your next breakthrough might be one study session away.</p><button className="button button-light" onClick={()=>navigate("tutor")}>Start learning <ArrowRight size={16}/></button></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="book-illustration"><BookOpen size={76}/><Sparkles className="book-spark" size={25}/></div><div className="floating-note note-one"><Flame size={15}/> {streak} day streak</div><div className="floating-note note-two"><Target size={15}/> Keep it up!</div></div></div>
    <div className="stats-grid">
      <Stat icon={Library} label="Study cards" value={due} detail="Across your decks" color="purple"/>
      <Stat icon={Flame} label="Study streak" value={`${streak} days`} detail="You're building a habit" color="orange"/>
      <Stat icon={Clock3} label="Study sessions" value={sessions} detail="Logged on this device" color="blue"/>
      <Stat icon={Target} label="Tasks completed" value={`${tasks.filter(t=>t.done).length}/${tasks.length}`} detail="Your study checklist" color="green"/>
    </div>
    <div className="section-row"><div><h2>Pick up where you left off</h2><p>Your recent study materials</p></div><button className="text-button" onClick={()=>navigate("library")}>View library <ArrowRight size={15}/></button></div>
    <div className="deck-grid">{decks.slice(0,3).map(d=><DeckCard key={d.id} deck={d} onClick={()=>navigate("library")}/>)}<button className="add-deck-card" onClick={addDeck}><span><Plus size={22}/></span><b>Create a new deck</b><small>Build your next revision set</small></button></div>
    <div className="bottom-grid"><div className="panel"><div className="panel-heading"><div><h3>Today's focus</h3><p>A few tasks to keep you moving</p></div><button className="text-button" onClick={()=>navigate("planner")}>See planner <ArrowRight size={14}/></button></div><div className="task-list">{tasks.slice(0,4).map(t=><label className={`task-row ${t.done?"completed":""}`} key={t.id}><input type="checkbox" checked={t.done} onChange={()=>setTasks(ts=>ts.map(x=>x.id===t.id?{...x,done:!x.done}:x))}/><span className="fake-check"><Check size={13}/></span><span className="task-title">{t.title}</span><small>{t.date}</small></label>)}</div><button className="add-task" onClick={addTask}><Plus size={15}/> Add a task</button></div>
      <div className="panel quote-panel"><div className="quote-icon"><Lightbulb size={19}/></div><div className="eyebrow">A THOUGHT TO KEEP</div><h3>Don't study to know everything. Study to understand something deeply.</h3><p>Consistency beats cramming. Give yourself room to learn.</p><div className="quote-bottom"><span>YOUR DAILY REMINDER</span><span>✦</span></div></div></div>
  </>;
}
function Stat({icon:Icon,label,value,detail,color}) { return <div className="stat-card"><div className={`stat-icon ${color}`}><Icon size={18}/></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>; }
function DeckCard({deck,onClick}) { return <button className="deck-card" onClick={onClick}><div className={`deck-symbol ${deck.color}`}><BookMarked size={20}/></div><div className="deck-meta"><span>{deck.subject}</span><span>{deck.cards.length} cards</span></div><h3>{deck.title}</h3><div className="deck-progress"><span/><small>{deck.cards.length ? "Ready to review" : "Add your first card"}</small></div><ChevronRight className="deck-arrow" size={17}/></button>; }

function LibraryPage({decks,setDecks,addDeck,setToast,session}) {
  const [query,setQuery]=useState(""); const [selected,setSelected]=useState(null); const [front,setFront]=useState(""); const [back,setBack]=useState(""); const [reviewIndex,setReviewIndex]=useState(0); const [flipped,setFlipped]=useState(false); const [previewSaved,setPreviewSaved]=useState(null);
  const filtered=decks.filter(d=>(d.title+" "+d.subject).toLowerCase().includes(query.toLowerCase()));
  const deck=decks.find(d=>d.id===selected);
  const createCard=()=>{if(!front.trim()||!back.trim())return;setDecks(ds=>ds.map(d=>d.id===selected?{...d,cards:[...d.cards,{id:crypto.randomUUID(),front,back}]}:d));setFront("");setBack("");setToast("Flashcard added");};
  if(deck) return <><PageHeading eyebrow="YOUR LIBRARY" title={deck.title} subtitle={`${deck.subject} · ${deck.cards.length} flashcards · ${(deck.documents||[]).length} saved files`} action={<><button className="button button-secondary" onClick={()=>{const title=prompt("Rename this course or deck",deck.title);if(title?.trim())setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,title:title.trim()}:d));}}><Pencil size={14}/> Rename</button><button className="button button-secondary" onClick={()=>setSelected(null)}><ChevronLeft size={16}/> All decks</button></>}/><div className="deck-edit-row"><label>Course / subject name<input value={deck.subject} onChange={e=>setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,subject:e.target.value}:d))}/></label><label>Deck name<input value={deck.title} onChange={e=>setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,title:e.target.value}:d))}/></label></div>{(deck.aiMaterials||[]).length>0&&<div className="panel saved-ai-materials"><h3>Saved AI study work</h3><p className="panel-sub">Generated work saved to this subject's Library.</p>{deck.aiMaterials.map(item=><details className="saved-ai-item" key={item.id}><summary><span><b>{item.modeLabel||item.mode}</b><small>{item.question||item.title||"Generated study material"} · {new Date(item.createdAt).toLocaleDateString()}</small></span><span className="muted">{item.subject||deck.subject}</span></summary><div className="saved-ai-content"><pre>{item.answer||JSON.stringify(item.activity,null,2)}</pre>{previewSaved===item.id&&item.activity&&<div className="saved-ai-interactive-preview">{item.mode==="quiz"?<InteractiveQuiz activity={{kind:"quiz",...item.activity}}/>:item.mode==="flashcards"?<InteractiveFlashcards activity={{kind:"flashcards",...item.activity}}/>:null}</div>}<div className="saved-ai-actions">{item.activity&&<button className="button button-secondary" onClick={()=>setPreviewSaved(v=>v===item.id?null:item.id)}><Eye size={14}/> {previewSaved===item.id?"Close interactive review":"Review interactively"}</button>}<button className="button button-secondary" onClick={()=>{const blob=new Blob([item.answer||JSON.stringify(item.activity,null,2)],{type:"text/plain"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`${(item.modeLabel||"recall-work").toLowerCase().replace(/[^a-z0-9]+/g,"-")}.txt`;a.click();URL.revokeObjectURL(a.href);}}> <Download size={14}/> Download</button><button className="button button-secondary" onClick={()=>{const title=prompt("Rename this saved item",item.question||item.modeLabel||"Saved AI work");if(title?.trim())setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,aiMaterials:d.aiMaterials.map(x=>x.id===item.id?{...x,question:title.trim()}:x)}:d));}}><Pencil size={14}/> Rename</button><button className="button button-danger" onClick={()=>setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,aiMaterials:d.aiMaterials.filter(x=>x.id!==item.id)}:d))}><Trash2 size={14}/> Delete</button></div></div></details>)}</div>}{(deck.documents||[]).length>0&&<div className="panel saved-documents-panel"><h3>Saved study files</h3>{deck.documents.map(doc=><div className="saved-document-row" key={doc.id}><FileText size={16}/><div><b>{doc.name}</b><small>{doc.subject||deck.subject} · {(doc.size/1024).toFixed(0)} KB</small></div>{doc.storagePath&&<button className="icon-button" title="Download original file" onClick={async()=>{const {data,error}=await supabase.storage.from("student-files").createSignedUrl(doc.storagePath,60);if(error){setToast("Could not create a download link");return;}window.open(data.signedUrl,"_blank","noopener,noreferrer");}}><Download size={14}/></button>}<button className="icon-button danger-hover" title="Remove saved file" onClick={async()=>{if(doc.storagePath)await supabase.storage.from("student-files").remove([doc.storagePath]);setDecks(ds=>ds.map(d=>d.id===deck.id?{...d,documents:d.documents.filter(x=>x.id!==doc.id)}:d));}}><Trash2 size={14}/></button></div>)}</div>}<div className="flash-layout"><div className="panel flash-panel"><div className="flash-top"><span>FLASHCARD REVIEW</span><span>{deck.cards.length?`${Math.min(reviewIndex+1,deck.cards.length)} / ${deck.cards.length}`:"0 cards"}</span></div>{deck.cards.length?<><button className={`flashcard ${flipped?"flipped":""}`} onClick={()=>setFlipped(!flipped)}><small>{flipped?"ANSWER":"QUESTION"} · CLICK TO FLIP</small><strong>{flipped?deck.cards[reviewIndex%deck.cards.length].back:deck.cards[reviewIndex%deck.cards.length].front}</strong><span>{flipped?"Click to see question":"Click to reveal answer"}</span></button><div className="flash-controls"><button className="button button-secondary" onClick={()=>{setReviewIndex(i=>(i-1+deck.cards.length)%deck.cards.length);setFlipped(false);}}><ChevronLeft size={16}/> Previous</button><button className="button button-primary" onClick={()=>{setReviewIndex(i=>(i+1)%deck.cards.length);setFlipped(false);}}>Next card <ChevronRight size={16}/></button></div></>:<div className="empty-state"><BookOpen size={30}/><h3>No cards yet</h3><p>Add your first flashcard using the form.</p></div>}</div><div className="panel add-card-panel"><h3>Add a flashcard</h3><p>Write a question on the front and its answer on the back.</p><label>QUESTION / FRONT<textarea value={front} onChange={e=>setFront(e.target.value)} placeholder="e.g. What is auditor independence?"/></label><label>ANSWER / BACK<textarea value={back} onChange={e=>setBack(e.target.value)} placeholder="Write a clear explanation..."/></label><button className="button button-primary full" onClick={createCard} disabled={!front.trim()||!back.trim()}><Plus size={16}/> Add flashcard</button></div></div></>;
  return <><PageHeading eyebrow="YOUR STUDY MATERIALS" title="My library" subtitle="Organise what you learn into decks, then review a little every day." action={<button className="button button-primary" onClick={addDeck}><Plus size={16}/> New deck</button>}/><div className="toolbar"><div className="search-field"><Search size={17}/><input placeholder="Find a deck or subject..." value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="muted">{filtered.length} decks</span></div><div className="library-grid">{filtered.map(d=><button className="library-deck" key={d.id} onClick={()=>{setSelected(d.id);setReviewIndex(0);setFlipped(false);}}><div className={`deck-symbol ${d.color}`}><BookMarked size={21}/></div><div className="deck-meta"><span>{d.subject}</span><span>{d.cards.length} cards · {(d.documents||[]).length} files</span></div><h3>{d.title}</h3><div className="library-deck-bottom"><span><RotateCcw size={14}/> Review deck</span><ArrowRight size={16}/></div></button>)}<button className="add-deck-card large" onClick={addDeck}><span><Plus size={22}/></span><b>Create a new deck</b><small>Start organising your knowledge</small></button></div></>;
}

const studyModes = [
  { id: "summary", label: "Summarize", description: "Concise, organised notes", icon: FileText, instruction: "Create a concise, well-organised summary of the selected material." },
  { id: "explain", label: "Explain", description: "Learn concepts step by step", icon: GraduationCap, instruction: "Teach the selected material in accessible language, adapting to the learner." },
  { id: "quiz", label: "Quiz", description: "Practice with questions", icon: CircleHelp, instruction: "Generate an interactive-style practice quiz with answers and explanations." },
  { id: "flashcards", label: "Flashcards", description: "Remember key facts", icon: BookMarked, instruction: "Convert key concepts, terms and definitions into concise flashcards." },
  { id: "evaluation", label: "Quick Evaluation", description: "Check what you understand", icon: Target, instruction: "Rapidly assess understanding with short questions, scoring and feedback." },
  { id: "ask-document", label: "Ask the Document", description: "Answers from your files only", icon: Search, instruction: "Answer questions using only the selected documents." },
  { id: "study-guide", label: "Study Guide", description: "Prepare for revision", icon: BookOpen, instruction: "Organise the selected material into a structured study guide." }
];

function AIWorkspace({title,subtitle,task,icon:Icon,decks=[],setDecks,setToast,session,studyHistory,setStudyHistory,autoSaveAI=false}) {
  const [prompt,setPrompt]=useState("");
  const [answer,setAnswer]=useState("");
  const [activity,setActivity]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [mode,setMode]=useState(task==="tutor"?"explain":task==="assignment"?"study-guide":task==="research"?"study-guide":task);
  const [documents,setDocuments]=useState([]);
  const [uploading,setUploading]=useState(false);
  const [requestedCount,setRequestedCount]=useState(10);
  const [saveTargets,setSaveTargets]=useState({});
  const [targetDeckId,setTargetDeckId]=useState(()=>decks[0]?.id||"");
  const [savedResultId,setSavedResultId]=useState("");
  const [health,setHealth]=useState(null);
  const history=studyHistory; const setHistory=setStudyHistory;
  const [showHistory,setShowHistory]=useState(false);
  const [sessionId]=useState(()=>crypto.randomUUID());
  const activeMode=studyModes.find(m=>m.id===mode)||studyModes[1];
  useEffect(()=>{ fetch("/api/health").then(r=>r.json()).then(setHealth).catch(()=>setHealth({ok:false,aiConfigured:false})); },[]);

  async function uploadFiles(fileList) {
    const files=Array.from(fileList||[]); if(!files.length)return; setUploading(true);setError("");
    const accepted=files.filter(f=>/\.(pdf|docx|doc|xls|xlsx|pptx|txt|md)$/i.test(f.name)); const rejected=files.filter(f=>!accepted.includes(f));
    if(rejected.length)setError(`${rejected.length} unsupported file(s) skipped. Supported: PDF, DOCX, XLS, XLSX, PPTX, TXT and MD.`);
    const extracted=[];
    for(const file of accepted){try{
      const text=(await extractText(file)).replace(/\u0000/g," ").trim(); if(!text)throw new Error(`${file.name}: no readable text found (scanned PDFs need OCR).`);
      const id=crypto.randomUUID(); const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"); const storagePath=`${session.user.id}/${id}-${safeName}`;
      const {error:uploadError}=await supabase.storage.from("student-files").upload(storagePath,file,{contentType:file.type||"application/octet-stream",upsert:false}); if(uploadError)throw uploadError;
      extracted.push({id,name:file.name,text:text.slice(0,30000),truncated:text.length>30000,subject:"Unsorted",size:file.size,targetDeckId:decks[0]?.id||"",storagePath,uploadedAt:new Date().toISOString()});
    }catch(e){setError(prev=>[prev,e.message].filter(Boolean).join(" "));}}
    if(extracted.length)setDocuments(prev=>[...prev,...extracted]); setUploading(false);
  }
  const selectedDocs=documents;
  const selectedDeck=decks.find(d=>d.id===targetDeckId)||decks[0];
  useEffect(()=>{ if(!decks.some(d=>d.id===targetDeckId)&&decks[0])setTargetDeckId(decks[0].id); },[decks,targetDeckId]);
  function saveGeneratedResult(item) {
    if(!selectedDeck){setToast?.("Create a Library deck first, then save your AI work.");return;}
    setDecks?.(current=>current.map(deck=>deck.id===selectedDeck.id
      ? {...deck,aiMaterials:[item,...(deck.aiMaterials||[]).filter(existing=>existing.id!==item.id)]}
      : deck));
    setSavedResultId(item.id);
    setToast?.(`Saved to ${selectedDeck.subject} · ${selectedDeck.title}`);
  }
  const documentContext=selectedDocs.length
    ? `\n\nSELECTED DOCUMENTS (use only these as source material; combined text capped to fit the AI request):\n${selectedDocs.reduce((out,d,i)=>{const remaining=Math.max(0,26000-out.length);if(!remaining)return out;return out+`\n--- DOCUMENT ${i+1}: ${d.name} | Subject: ${d.subject} ---\n${d.text.slice(0,remaining)}`;},"")}`
    : "";
  async function ask(text=prompt, chosen=mode) {
    if(!text.trim()&&!selectedDocs.length) return;
    setLoading(true);setError("");setAnswer("");
    const countInstruction = chosen === "quiz" ? `Generate exactly ${requestedCount} quiz questions.` : chosen === "flashcards" ? `Generate exactly ${requestedCount} flashcards.` : "";
    const requestText=`USER REQUEST:\n${(text.trim()||`Please ${chosen} the selected document(s).`).slice(0,5000)}\n${countInstruction}\n${documentContext}`.slice(0,32000);
    try {
      const r=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${session.access_token}`},body:JSON.stringify({prompt:requestText,task:chosen,count:requestedCount,documentMode:selectedDocs.length>0})});
      if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||"Something went wrong.");}
      let streamed="";
      if((r.headers.get("content-type")||"").includes("application/json")){const local=await r.json();streamed=local.text||"";setAnswer(streamed);}
      else { const reader=r.body.getReader(); const decoder=new TextDecoder(); let buffer="";
        const consumeEventText=(eventText)=>{for(const line of eventText.split("\n")){if(!line.startsWith("data:"))continue;const raw=line.slice(5).trim();if(!raw||raw==="[DONE]")continue;try{const chunk=JSON.parse(raw);const delta=chunk?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";if(delta){streamed+=delta;setAnswer(streamed);}}catch{}}};
        while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true}).replace(/\r\n/g,"\n");const events=buffer.split("\n\n");buffer=events.pop()||"";for(const event of events)consumeEventText(event);}
        buffer+=decoder.decode();
        if(buffer.trim())consumeEventText(buffer);
      }
      if(!streamed.trim())throw new Error("The AI returned an empty response. Please try again.");
      const data={text:streamed};
      let parsedActivity=null;
      if(chosen === "quiz" || chosen === "flashcards") {
        try {
          parsedActivity = parseStructuredAI(data.text, chosen);
          setActivity(chosen === "quiz" ? { kind: "quiz", ...parsedActivity } : { kind: "flashcards", ...parsedActivity });
          setAnswer("");
        } catch (parseError) {
          setActivity(null);
          setAnswer("");
          throw parseError;
        }
      } else {
        setActivity(null);
      }
      const entry={id:crypto.randomUUID(),sessionId,mode:chosen,modeLabel:studyModes.find(m=>m.id===chosen)?.label||chosen,question:text.trim()||"Study selected documents",answer:data.text,activity:parsedActivity,documents:selectedDocs.map(d=>d.name),subject:selectedDeck?.subject||selectedDocs[0]?.subject||"General",deckId:selectedDeck?.id||"",createdAt:new Date().toISOString()};
      setHistory(prev=>{const next=[entry,...prev].slice(0,40);save(`recall-ai-history-${session.user.id}`,next);return next;});
      setSavedResultId("");
      if(autoSaveAI) saveGeneratedResult(entry);
    } catch(e) { setError(e.message || "Could not connect to Recall's AI service."); }
    finally { setLoading(false); }
  }
  const changeMode=(id)=>{setMode(id);setAnswer("");setActivity(null);setError("");};
  return <>
    <PageHeading eyebrow="RECALL STUDY SPACE" title={title||"AI Study Workspace"} subtitle={subtitle||"Choose a focused tool and work directly with your study materials."}/>
    <div className="recall-workspace">
      <section className="workspace-main panel">
        <div className="active-mode-banner"><div className="mode-large-icon"><activeMode.icon size={21}/></div><div><span>ACTIVE STUDY MODE</span><h2>{activeMode.label}</h2><p>{activeMode.description}. Recall will follow this workflow automatically.</p></div><button className="history-toggle" onClick={()=>setShowHistory(v=>!v)}><Clock3 size={15}/> History</button></div>
        <div className="mode-selector-grid">{studyModes.map(m=><button key={m.id} className={`study-mode-card ${mode===m.id?"selected":""}`} onClick={()=>changeMode(m.id)} aria-pressed={mode===m.id}><span className="study-mode-icon"><m.icon size={18}/></span><b>{m.label}</b><small>{m.description}</small></button>)}</div>
        {(mode==="quiz"||mode==="flashcards")&&<div className="generation-count-panel"><div><b>{mode==="quiz"?"Exam question count":"Flashcard deck size"}</b><small>{mode==="quiz"?"Choose how many questions your practice exam contains.":"Choose how many cards Recall should create."}</small></div><label><span>Number</span><input type="number" min="1" max="50" value={requestedCount} onChange={e=>setRequestedCount(Math.max(1,Math.min(50,Number(e.target.value)||1)))}/></label></div>}
        <div className="document-panel">
          <div className="document-panel-heading"><div><h3><Library size={17}/> Study documents</h3><p>Only the documents listed here are included in this request.</p></div><span className="document-count">{documents.length} selected</span></div>
          <div className="upload-actions"><label className="button button-secondary upload-button"><Upload size={15}/>{uploading?"Reading files…":"Add files"}<input type="file" multiple accept=".pdf,.docx,.xls,.xlsx,.pptx,.txt,.md" disabled={uploading} onChange={e=>{uploadFiles(e.target.files);e.target.value="";}} hidden/></label><label className="button button-secondary upload-button"><Library size={15}/> Add folder<input type="file" multiple webkitdirectory="" directory="" disabled={uploading} onChange={e=>{uploadFiles(e.target.files);e.target.value="";}} hidden/></label><select className="saved-file-picker" aria-label="Add a saved file from your library" defaultValue="" onChange={e=>{const [deckId,docId]=e.target.value.split("::");const deck=decks.find(d=>d.id===deckId);const doc=deck?.documents?.find(x=>x.id===docId);if(doc&&!documents.some(x=>x.id===doc.id))setDocuments(ds=>[...ds,{...doc,subject:doc.subject||deck.subject,size:doc.size||0,targetDeckId:deck.id}]);e.target.value="";}}><option value="">Add saved file…</option>{decks.flatMap(d=>(d.documents||[]).map(doc=><option key={`${d.id}::${doc.id}`} value={`${d.id}::${doc.id}`}>{d.title} — {doc.name}</option>))}</select><span className="muted">PDF · DOCX · Excel · PowerPoint · TXT · MD</span></div>
          {documents.length>0?<div className="document-list">{documents.map(doc=><div className="document-row document-row-save" key={doc.id}><FileText size={17}/><div className="document-info"><b>{doc.name}</b><small>{doc.subject} · {(doc.size/1024).toFixed(0)} KB{doc.truncated?" · Text shortened":""}</small></div><select aria-label={`Subject for ${doc.name}`} value={doc.subject} onChange={e=>setDocuments(ds=>ds.map(d=>d.id===doc.id?{...d,subject:e.target.value}:d))}><option>Unsorted</option><option>Accounting & Finance</option><option>Business Studies</option><option>Economics</option><option>Development Studies</option><option>Information Technology</option><option>Other</option></select><select aria-label={`Save ${doc.name} to a deck`} value={saveTargets[doc.id]??doc.targetDeckId??""} onChange={e=>setSaveTargets(v=>({...v,[doc.id]:e.target.value}))}><option value="">Choose a deck</option>{decks.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select><button className="button button-secondary save-doc-button" disabled={!setDecks||!(saveTargets[doc.id]??doc.targetDeckId)} onClick={()=>{const deckId=saveTargets[doc.id]??doc.targetDeckId;setDecks(ds=>ds.map(d=>d.id===deckId?{...d,documents:[...(d.documents||[]),{id:doc.id,name:doc.name,text:doc.text,subject:doc.subject,size:doc.size,storagePath:doc.storagePath,savedAt:new Date().toISOString()}]}:d));setDocuments(ds=>ds.filter(d=>d.id!==doc.id));setToast?.(`${doc.name} saved to your library`);}}><Plus size={13}/> Save</button><button className="icon-button danger-hover" title="Remove document" onClick={()=>setDocuments(ds=>ds.filter(d=>d.id!==doc.id))}><X size={15}/></button></div>)}</div>:<div className="document-empty"><Upload size={20}/><b>No documents selected</b><span>Add files or a folder, or enter text below.</span></div>}
        </div>
        <div className="study-prompt-area"><label htmlFor="recall-study-prompt">{mode==="ask-document"?"What would you like to ask your documents?":"What would you like Recall to do?"}</label><textarea id="recall-study-prompt" value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();ask();}}} placeholder={mode==="ask-document"?"Ask a question about the selected documents…":"Add a topic, instruction or specific focus (optional when documents are selected)…"}/><div className="prompt-footer"><span><Lightbulb size={14}/> {selectedDocs.length?`${selectedDocs.length} document(s) available to this session` : "Add a document or paste your study material"}</span><button className="button button-primary" onClick={()=>ask()} disabled={loading||(!prompt.trim()&&!selectedDocs.length)}>{loading?"Working…":mode==="quiz"?"Generate quiz":mode==="evaluation"?"Start evaluation":"Run " + activeMode.label}<ArrowRight size={15}/></button></div></div>
        {loading&&<div className="thinking"><span/><span/><span/> Recall is preparing your {activeMode.label.toLowerCase()}…</div>}
        {error&&<div className="error-box"><AlertCircle size={17}/>{error}</div>}
        {activity?.kind === "quiz" && <InteractiveQuiz key={sessionId + activity.title} activity={activity} onFinish={(result)=>{setToast(`Quiz complete · ${result.score}%`);}} />}
        {activity?.kind === "flashcards" && <InteractiveFlashcards key={sessionId + activity.title} activity={activity} />}
        {answer&&!activity&&<ImmersiveAnswer mode={activeMode.label} answer={answer} sourceLabel={documents.length?`Based on ${documents.length} selected document(s)`:"Based on your prompt"}/>}
        {showHistory&&<div className="history-panel"><div className="document-panel-heading"><div><h3><Clock3 size={16}/> Recent study results</h3><p>Synced to your private student account.</p></div><button className="text-button" onClick={()=>{setHistory([]);save(`recall-ai-history-${session.user.id}`,[]);}}>Clear history</button></div>{history.length?history.map(item=><button className="history-item" key={item.id} onClick={()=>{setMode(item.mode);setPrompt(item.question);setAnswer(item.answer);setActivity(null);if(item.mode==="quiz"||item.mode==="flashcards"){try{const parsed=parseStructuredAI(item.answer,item.mode);setActivity(item.mode==="quiz"?{kind:"quiz",...parsed}:{kind:"flashcards",...parsed});setAnswer("");}catch{setActivity(null);}}setShowHistory(false);}}><b>{item.modeLabel}</b><span>{item.question}</span><small>{new Date(item.createdAt).toLocaleString()} · {item.documents.join(", ")||"No document"}</small></button>):<p className="muted">No previous results yet.</p>}</div>}
      </section>
      <aside className="workspace-aside"><div className="panel mode-instructions"><div className="side-title"><Sparkles size={17}/> How this mode works</div><b>{activeMode.label}</b><p>{activeMode.instruction}</p><ul>{mode==="summary"?["Main ideas first","Clear headings","No unsupported additions"]:mode==="explain"?["Start with the basics","Define difficult terms","Use examples"]:mode==="quiz"?["Questions from your material","Answer key and explanations","Practice, not an exam"]:mode==="flashcards"?["One idea per card","Short prompts and answers","Focus on recall"]:mode==="evaluation"?["Short diagnostic questions","Score and feedback","Next-step recommendations"]:mode==="ask-document"?["Use selected files only","Cite page/slide/section when available","Say when evidence is missing"]:["Organised topics","Definitions and examples","Revision checklist"] .map(x=><li key={x}>{x}</li>)}</ul></div><div className="panel privacy-note"><Check size={17}/><b>Document privacy</b><p>Files are stored in your private cloud folder and are only accessible to your account. Only selected file text is sent with your AI prompt.</p></div><div className="panel ai-status"><div className="side-title"><Sparkles size={17}/> AI connection</div>{health?.aiConfigured?<span className="connection-pill"><span/> Connected</span>:<span className="muted">{health?"Gemini key not configured":"Checking connection…"}</span>}</div></aside>
    </div>
  </>;
}


function cleanStudyText(value) {
  return String(value || "").replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s*[-*_]{3,}\s*$/gm, "").replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1").replace(/\*(.*?)\*/g, "$1").replace(/_(.*?)_/g, "$1").replace(/^\s*[-*+]\s+/gm, "• ").replace(/^\s*\d+[.)]\s+/gm, "• ");
}

function FormattedStudyAnswer({text}) {
  const source = String(text || "").replace(/```[a-zA-Z0-9_-]*\n?/g, "").replace(/```/g, "");
  const lines = source.split(/\r?\n/);
  const blocks = []; let paragraph = []; let list = []; let listType = "ul";
  const flushParagraph = () => { if(paragraph.length){blocks.push({type:"p",text:paragraph.join(" ")});paragraph=[];} };
  const flushList = () => { if(list.length){blocks.push({type:listType,items:list});list=[];} };
  const inline = (value) => value.split(/(\bhttps?:\/\/[^\s]+\b)/g).map((part,i)=>/^https?:\/\//.test(part)?<a key={i} href={part} target="_blank" rel="noreferrer">{part}</a>:part);
  lines.forEach(raw=>{
    const line=raw.trim();
    if(!line){flushParagraph();flushList();return;}
    const heading=line.match(/^#{1,6}\s+(.+)$/);
    const bullet=line.match(/^[-*+]\s+(.+)$/);
    const numbered=line.match(/^\d+[.)]\s+(.+)$/);
    if(heading){flushParagraph();flushList();blocks.push({type:"h",text:heading[1].replace(/[*#]/g,"")});return;}
    if(bullet||numbered){flushParagraph();const type=numbered?"ol":"ul";if(list.length&&listType!==type)flushList();listType=type;list.push((bullet||numbered)[1].replace(/\*\*/g,"").replace(/[*#]/g,""));return;}
    flushList();paragraph.push(line.replace(/\*\*/g,"").replace(/[*#]/g,""));
  });
  flushParagraph();flushList();
  return <div className="formatted-study-answer">{blocks.map((b,i)=>b.type==="h"?<h3 key={i}>{b.text}</h3>:b.type==="p"?<p key={i}>{inline(b.text)}</p>:b.type==="ol"?<ol key={i}>{b.items.map((v,j)=><li key={j}>{inline(v)}</li>)}</ol>:<ul key={i}>{b.items.map((v,j)=><li key={j}>{inline(v)}</li>)}</ul>)}</div>;
}

function ImmersiveAnswer({mode,answer,sourceLabel}) {
  const study=useStudyExperience();
  return <section ref={study.rootRef} className={`answer-box immersive-answer ${study.fullscreen?"is-fullscreen":""}`}><div className="study-display-controls"><button type="button" onClick={()=>navigator.clipboard?.writeText(cleanStudyText(answer))}><Download size={15}/><span>Copy</span></button><button type="button" onClick={study.toggleFullscreen}>{study.fullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{study.fullscreen?"Exit full screen":"Full screen"}</span></button></div><div className="answer-heading"><div className="answer-avatar"><Bot size={17}/></div><div><b>{mode}</b><small>{sourceLabel} · {new Date().toLocaleString()}</small></div></div><div className="answer-content"><FormattedStudyAnswer text={answer}/></div></section>;
}


function useStudyExperience() {
  const rootRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem("recall-sound") !== "off");
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen?.();
    } catch { /* Fullscreen can be blocked by the browser; the activity remains usable. */ }
  };
  const toggleSound = () => setSoundOn(v => { const next = !v; localStorage.setItem("recall-sound", next ? "on" : "off"); return next; });
  const play = (kind = "tap") => {
    if (!soundOn) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const notes = kind === "success" ? [660, 880] : kind === "error" ? [220, 165] : kind === "complete" ? [523, 659, 784] : kind === "page" ? [520, 740] : [440];
      notes.forEach((hz, i) => {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = "sine"; osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.095);
        gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.095 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.095 + 0.16);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.095); osc.stop(ctx.currentTime + i * 0.095 + 0.17);
      });
      window.setTimeout(() => ctx.close(), 700);
    } catch { /* Audio is optional and must never block studying. */ }
  };
  return { rootRef, fullscreen, soundOn, toggleFullscreen, toggleSound, play };
}

function StudyDisplayControls({ fullscreen, soundOn, onFullscreen, onSound }) {
  return <div className="study-display-controls">
    <button type="button" onClick={onSound} title={soundOn ? "Mute study sounds" : "Enable study sounds"} aria-label={soundOn ? "Mute study sounds" : "Enable study sounds"}>{soundOn ? <Volume2 size={16}/> : <VolumeX size={16}/>}<span>{soundOn ? "Sound on" : "Muted"}</span></button>
    <button type="button" onClick={onFullscreen} title={fullscreen ? "Exit full screen" : "Enter full screen"} aria-label={fullscreen ? "Exit full screen" : "Enter full screen"}>{fullscreen ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}<span>{fullscreen ? "Exit full screen" : "Full screen"}</span></button>
  </div>;
}

function InteractiveQuiz({ activity, onFinish }) {
  const questions = Array.isArray(activity.questions) ? activity.questions : [];
  const [index,setIndex] = useState(0);
  const [response,setResponse] = useState("");
  const [feedback,setFeedback] = useState(null);
  const [hintLevel,setHintLevel] = useState(0);
  const [confidence,setConfidence] = useState("unsure");
  const [results,setResults] = useState([]);
  const [finished,setFinished] = useState(false);
  const [seconds,setSeconds] = useState(0);
  const study = useStudyExperience();
  const q = questions[index];
  useEffect(()=>{ const t=setInterval(()=>setSeconds(v=>v+1),1000); return ()=>clearInterval(t); },[]);
  if(!questions.length) return <div className="answer-box"><div className="answer-content">Recall could not build an interactive quiz from this response. Try generating it again.</div></div>;
  const norm = v => String(v||"").trim().toLowerCase().replace(/[.,!?;:]/g,"").replace(/\s+/g," ");
  const accepted = [q.answer,...(q.acceptedAnswers||[])].filter(Boolean).map(norm);
  const check = () => {
    if(!response.trim()) return;
    const correct = accepted.includes(norm(response)) || (q.type === "short" && accepted.some(a=>a.length>3 && norm(response).includes(a)));
    const result={question:q.prompt,response,correct,confidence,difficulty:q.difficulty||"medium"};
    setResults(r=>[...r,result]); setFeedback({correct,explanation:q.explanation||"Review the key idea in your study material.",answer:q.answer}); study.play(correct ? "success" : "error");
  };
  const next = () => { if(index+1>=questions.length){ const score=Math.round(results.filter(r=>r.correct).length/questions.length*100); const saved=[{id:crypto.randomUUID(),title:activity.title||"Quiz",score,total:questions.length,correct:results.filter(r=>r.correct).length,completedAt:new Date().toISOString(),results},...load("recall-quiz-results",[])].slice(0,50); save("recall-quiz-results",saved); setFinished(true); study.play("complete"); onFinish?.({score,results}); return; } const current=results[results.length-1]; const currentLevel={easy:1,medium:2,hard:3}[q.difficulty]||2; const preferred=current?.correct?Math.min(3,currentLevel+1):Math.max(1,currentLevel-1); let nextIndex=index+1; for(let i=index+1;i<questions.length;i++){if(({easy:1,medium:2,hard:3}[questions[i].difficulty]||2)===preferred){nextIndex=i;break;}} setIndex(nextIndex);setResponse("");setFeedback(null);setHintLevel(0);setConfidence("unsure");study.play("page"); };
  const done = feedback && index===questions.length-1;
  if(finished) return <section ref={study.rootRef} className={`active-learning-card immersive-study ${study.fullscreen?"is-fullscreen":""}`}><StudyDisplayControls {...{fullscreen:study.fullscreen,soundOn:study.soundOn}} onFullscreen={study.toggleFullscreen} onSound={study.toggleSound}/><div className="quiz-complete"><Award size={27}/><div><b>Challenge complete · {Math.round(results.filter(r=>r.correct).length/questions.length*100)}%</b><span>{results.filter(r=>r.correct).length} of {questions.length} correct · {Math.floor(seconds/60)}m {seconds%60}s. Your quiz result is saved on this device.</span></div><button className="button button-secondary" onClick={()=>{setIndex(0);setResponse("");setFeedback(null);setHintLevel(0);setResults([]);setSeconds(0);setFinished(false);}}>Try again <RefreshCw size={14}/></button></div></section>;
  return <section ref={study.rootRef} className={`active-learning-card immersive-study ${study.fullscreen?"is-fullscreen":""}`}>
    <StudyDisplayControls {...{fullscreen:study.fullscreen,soundOn:study.soundOn}} onFullscreen={study.toggleFullscreen} onSound={study.toggleSound}/>
    <div className="activity-topline"><div><span className="activity-kicker">ACTIVE RECALL · QUIZ</span><h3>{activity.title||"Your adaptive challenge"}</h3><p>{activity.topic||"Practise, get feedback, and build confidence."}</p></div><div className="activity-timer"><Timer size={15}/>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</div></div>
    <div className="activity-progress"><span style={{width:`${((index+(feedback?1:0))/questions.length)*100}%`}}/></div>
    <div className="activity-meta"><span>QUESTION {index+1} OF {questions.length}</span><span className={`difficulty ${q.difficulty||"medium"}`}>{q.difficulty||"medium"}</span><span>{results.filter(r=>r.correct).length} correct so far</span></div>
    <div key={`question-${index}`} className="question-stage"><div className="question-type">{q.type||"question"} {q.type==="scenario"?"· REAL-WORLD SCENARIO":""}</div><h4>{q.prompt}</h4>
      {!feedback && <>
        {q.options?.length ? <div className="quiz-options">{q.options.map((opt,i)=><button key={i} className={`quiz-option ${response===opt?"chosen":""}`} onClick={()=>setResponse(opt)}><span>{String.fromCharCode(65+i)}</span>{opt}</button>)}</div> : <textarea className="quiz-response" value={response} onChange={e=>setResponse(e.target.value)} placeholder={q.type==="ordering"?"Enter the correct order…":"Write your answer in your own words…"} rows={3}/>}
        {hintLevel>0 && <div className="hint-reveal"><Lightbulb size={15}/><span>{q.hint?.[hintLevel-1]||"Think about the key principle from your notes."}</span></div>}
        <div className="quiz-actions"><button className="text-button" onClick={()=>setHintLevel(v=>Math.min(2,v+1))} disabled={hintLevel>=2}><Lightbulb size={15}/> {hintLevel===0?"Get a hint":"Next hint"}</button><button className="button button-primary" onClick={check} disabled={!response.trim()}>Check answer <ArrowRight size={15}/></button></div>
      </>}
      {feedback && <div className={`answer-feedback ${feedback.correct?"is-correct":"is-incorrect"}`}><div className="feedback-title">{feedback.correct?"Nice work — that's right!":"Not quite. Here's how to think about it."}</div><p>{feedback.explanation}</p><div className="correct-answer"><b>Expected answer</b><span>{feedback.answer}</span></div><div className="confidence-row"><span>How confident were you?</span>{["guess","unsure","confident"].map(c=><button key={c} className={confidence===c?"selected":""} onClick={()=>{setConfidence(c);setResults(r=>r.map((item,i)=>i===r.length-1?{...item,confidence:c}:item));}}>{c}</button>)}</div><button className="button button-primary" onClick={next}>{done?"Finish quiz":"Next question"} <ArrowRight size={15}/></button></div>}
    </div>

  </section>;
}

function InteractiveFlashcards({ activity }) {
  const cards=Array.isArray(activity.cards)?activity.cards:[];
  const [index,setIndex]=useState(0); const [stage,setStage]=useState("recall"); const [hintLevel,setHintLevel]=useState(0); const [response,setResponse]=useState(""); const [ratings,setRatings]=useState(()=>load("recall-card-reviews",{})); const study=useStudyExperience();
  const orderedCards=[...cards].sort((a,b)=>{const keyA=`${activity.title||"deck"}-${a.id||cards.indexOf(a)}`,keyB=`${activity.title||"deck"}-${b.id||cards.indexOf(b)}`;return new Date(ratings[keyA]?.dueAt||0)-new Date(ratings[keyB]?.dueAt||0);});
  const card=orderedCards[index];
  if(!card) return <div className="answer-box"><div className="answer-content">No flashcards were generated. Try again.</div></div>;
  const rate=(rating)=>{const intervals={again:0,hard:1,good:3,easy:7};const due=new Date(Date.now()+intervals[rating]*86400000).toISOString();const key=`${activity.title||"deck"}-${card.id||index}`;const next={...ratings,[key]:{rating,dueAt:due,lastReviewed:new Date().toISOString()}};setRatings(next);save("recall-card-reviews",next);study.play(rating==="again"?"error":rating==="easy"?"success":"tap");if(index<orderedCards.length-1){setIndex(i=>i+1);setStage("recall");setHintLevel(0);setResponse("");study.play("page");}else setStage("complete");};
  return <section ref={study.rootRef} className={`active-learning-card flash-practice immersive-study ${study.fullscreen?"is-fullscreen":""}`}>
    <StudyDisplayControls {...{fullscreen:study.fullscreen,soundOn:study.soundOn}} onFullscreen={study.toggleFullscreen} onSound={study.toggleSound}/>
    <div className="activity-topline"><div><span className="activity-kicker">ACTIVE RECALL · FLASHCARDS</span><h3>{activity.title||"Your recall deck"}</h3><p>Try to retrieve the idea before revealing the answer.</p></div><span className="card-count">{index+1} / {orderedCards.length}</span></div>
    {stage!=="complete"?<>
      <div className="activity-progress"><span style={{width:`${((index+1)/orderedCards.length)*100}%`}}/></div>
      <div key={`${index}-${stage}`} className={`recall-card-face ${stage==="reveal"?"is-revealed":""}`}><span>{stage==="recall"?"RECALL FIRST":"ANSWER & APPLICATION"}</span><h4>{stage==="recall"?(card.cloze||card.front):card.front}</h4>
        {stage==="recall"?<><textarea className="quiz-response" rows={2} value={response} onChange={e=>setResponse(e.target.value)} placeholder="Try answering from memory…"/><div className="hint-controls">{hintLevel>0&&<p><Lightbulb size={14}/>{card.hint?.[hintLevel-1]||"Recall the key definition or principle."}</p>}<button className="text-button" onClick={()=>setHintLevel(v=>Math.min(2,v+1))} disabled={hintLevel>=2}>Progressive hint {hintLevel}/2</button><button className="button button-primary" onClick={()=>{setStage("reveal");study.play("page");}}>Reveal answer <Eye size={15}/></button></div></>:<><div className="flash-answer-text">{card.back}</div>{card.example&&<div className="flash-example"><b>Apply it</b><p>{card.example}</p></div>}{card.related?.length>0&&<div className="related-concepts"><b>Related concepts</b><span>{card.related.join(" · ")}</span></div>}<div className="spaced-rating"><b>How well did you recall it?</b><p>Your rating schedules the next review.</p><div>{[["again","Again","Today"],["hard","Hard","1 day"],["good","Good","3 days"],["easy","Easy","7 days"]].map(([id,label,due])=><button key={id} onClick={()=>rate(id)}><b>{label}</b><small>{due}</small></button>)}</div></div></>}
      </div>
    </>:<div className="quiz-complete"><Award size={25}/><div><b>Deck reviewed!</b><span>Your confidence ratings have been saved on this device. Come back for your scheduled review.</span></div><button className="button button-secondary" onClick={()=>{setIndex(0);setStage("recall");setHintLevel(0);setResponse("");}}>Review again <RefreshCw size={14}/></button></div>}
  </section>;
}

function Studio({navigate}) {
  const tools=[["Homework solver","A step-by-step walkthrough of any question.",FileText,"assignments","AI"],["Exam preparation","Build practice questions and mock exams.",Target,"tutor",""],["Adaptive quiz","Practise topics and check your understanding.",Brain,"tutor",""],["Weak spots","Identify subjects and concepts to revisit.",ChartNoAxesCombined,"progress",""],["Study guide","Turn a topic into a structured revision guide.",BookOpen,"tutor",""],["Writing assistant","Improve clarity, grammar and academic structure.",Pencil,"assignments","AI"],["Research assistant","Develop research questions and methodology.",GraduationCap,"research",""],["Notes summariser","Turn study notes into concise revision points.",FileText,"tutor",""]]; 
  return <><PageHeading eyebrow="YOUR ACADEMIC TOOLKIT" title="Study studio" subtitle="Focused tools to help you learn, practise and prepare with confidence."/><div className="studio-banner"><div className="studio-banner-icon"><Sparkles size={22}/></div><div><b>Your study space, powered by AI</b><p>Use the tools below to break down difficult topics, practise what you've learned and organise your thinking.</p></div><span className="free-tag">FREE STUDENT ACCESS</span></div><div className="tool-grid">{tools.map(([title,desc,Icon,target,tag])=><button className="tool-card" key={title} onClick={()=>navigate(target)}><div className="tool-icon"><Icon size={20}/></div>{tag&&<span className="tool-tag">{tag}</span>}<h3>{title}</h3><p>{desc}</p><span className="tool-open">Open tool <ArrowRight size={14}/></span></button>)}</div></>;
}
function Planner({tasks,setTasks,addTask}) {
  const [title,setTitle]=useState(""); const [subject,setSubject]=useState("General"); const [dueDate,setDueDate]=useState(new Date().toISOString().slice(0,10)); const [priority,setPriority]=useState("Medium"); const [minutes,setMinutes]=useState(45); const [filter,setFilter]=useState("all"); const [focusMinutes,setFocusMinutes]=useState(25); const [running,setRunning]=useState(false); const [remaining,setRemaining]=useState(25*60);
  useEffect(()=>{if(!running)return;const id=setInterval(()=>setRemaining(v=>Math.max(0,v-1)),1000);return()=>clearInterval(id);},[running]);
  useEffect(()=>{if(remaining===0)setRunning(false);},[remaining]);
  const add=()=>{if(!title.trim())return;setTasks(ts=>[{id:crypto.randomUUID(),title:title.trim(),subject,dueDate,priority,minutes:Number(minutes)||45,done:false,createdAt:new Date().toISOString()},...ts]);setTitle("");};
  const visible=tasks.filter(t=>filter==="all"?true:filter==="open"?!t.done:filter==="done"?t.done:(t.priority||"Medium").toLowerCase()===filter);
  const completed=tasks.filter(t=>t.done).length; const totalMinutes=tasks.reduce((n,t)=>n+(Number(t.minutes)||0),0);
  return <><PageHeading eyebrow="BUILD A STUDY HABIT" title="Study planner" subtitle="Plan by subject, deadline and priority, then track the time you put in."/><div className="planner-summary-grid"><div className="panel"><small>TASKS COMPLETED</small><b>{completed}/{tasks.length}</b><span>{tasks.length?Math.round(completed/tasks.length*100):0}% complete</span></div><div className="panel"><small>PLANNED STUDY TIME</small><b>{Math.round(totalMinutes/60*10)/10} hrs</b><span>Across all your tasks</span></div><div className="panel"><small>UPCOMING DEADLINES</small><b>{tasks.filter(t=>!t.done&&t.dueDate&&t.dueDate>=new Date().toISOString().slice(0,10)).length}</b><span>Open tasks with due dates</span></div></div><div className="planner-layout planner-layout-advanced"><div className="panel"><div className="panel-heading"><div><h3>Build your study plan</h3><p>Add a task with a subject, deadline and priority.</p></div></div><div className="planner-form"><label>What do you need to study?<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Revise audit evidence" onKeyDown={e=>e.key==="Enter"&&add()}/></label><div className="planner-form-grid"><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Subject"/></label><label>Due date<input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label><label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option>Low</option><option>Medium</option><option>High</option></select></label><label>Study time (minutes)<input type="number" min="5" max="600" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label></div><button className="button button-primary" onClick={add} disabled={!title.trim()}><Plus size={15}/> Add to planner</button></div><div className="planner-list-head"><h3>Your tasks</h3><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All tasks</option><option value="open">To do</option><option value="done">Completed</option><option value="high">High priority</option><option value="medium">Medium priority</option><option value="low">Low priority</option></select></div>{visible.length?visible.map(t=><div className={`planner-task advanced-task ${t.done?"completed":""}`} key={t.id}><label><input type="checkbox" checked={t.done} onChange={()=>setTasks(ts=>ts.map(x=>x.id===t.id?{...x,done:!x.done}:x))}/><span className="fake-check"><Check size={13}/></span><span><b>{t.title}</b><small>{t.subject||"General"} · {t.minutes||45} min · {t.dueDate||t.date||"No deadline"}</small></span></label><span className={`priority-pill ${(t.priority||"Medium").toLowerCase()}`}>{t.priority||"Medium"}</span><button className="icon-button danger-hover" title="Delete task" onClick={()=>setTasks(ts=>ts.filter(x=>x.id!==t.id))}><Trash2 size={15}/></button></div>):<p className="muted">No tasks match this filter yet.</p>}</div><div className="panel planner-aside"><CalendarDays size={23}/><h3>Focus session</h3><p>Choose a focused work block. Pause when you need a break.</p><div className="pomodoro"><b>{String(Math.floor(remaining/60)).padStart(2,"0")}:{String(remaining%60).padStart(2,"0")}</b><small>FOCUS TIMER</small><label>Session length <select value={focusMinutes} onChange={e=>{setFocusMinutes(Number(e.target.value));setRemaining(Number(e.target.value)*60);setRunning(false);}}><option value={15}>15 minutes</option><option value={25}>25 minutes</option><option value={40}>40 minutes</option><option value={50}>50 minutes</option></select></label><div className="focus-actions"><button className="button button-primary" onClick={()=>{if(remaining===0)setRemaining(focusMinutes*60);setRunning(v=>!v);}}>{running?"Pause":"Start focus"}</button><button className="button button-secondary" onClick={()=>{setRunning(false);setRemaining(focusMinutes*60);}}>Reset</button></div><span>{running?"Stay with one task until the timer ends.":remaining===0?"Session complete — take a short break.":"A focused block beats a distracted hour."}</span></div></div></div></>;
}
function Progress({decks,sessions,streak,tasks}) {
  const total=decks.reduce((n,d)=>n+d.cards.length,0), done=tasks.filter(t=>t.done).length;
  return <><PageHeading eyebrow="YOUR LEARNING JOURNEY" title="My progress" subtitle="Notice your effort, celebrate small wins and see where to focus next."/><div className="stats-grid"><Stat icon={Library} label="Flashcards created" value={total} detail="Across all decks" color="purple"/><Stat icon={Flame} label="Current streak" value={`${streak} days`} detail="Keep the habit going" color="orange"/><Stat icon={Clock3} label="Study sessions" value={sessions} detail="On this device" color="blue"/><Stat icon={CircleCheck} label="Tasks completed" value={done} detail="Planner checklist" color="green"/></div><div className="progress-content-grid"><div className="panel"><h3>Study library</h3><p className="panel-sub">Your materials by subject</p>{decks.map(d=><div className="subject-progress" key={d.id}><div><b>{d.title}</b><small>{d.subject}</small></div><span>{d.cards.length} cards</span></div>)}</div><div className="panel encouragement"><div className="quote-icon"><Target size={20}/></div><h3>Progress is built one session at a time.</h3><p>Keep adding to your library, reviewing your flashcards and completing your study tasks. Your learning journey is yours to build.</p></div></div></>;
}
function SettingsPage({name,setName,setToast,theme,setTheme,autoSaveAI,setAutoSaveAI}) {
  const [value,setValue]=useState(name); const [soundPref,setSoundPref]=useState(()=>localStorage.getItem("recall-sound")!=="off");
  return <><PageHeading eyebrow="PERSONALISE YOUR SPACE" title="Settings" subtitle="Make your learning space feel like yours."/><div className="settings-panel panel">
    <div className="settings-section theme-section"><div><h3>Colour theme</h3><p>Choose a coordinated two-colour palette for Recall. Your choice is saved on this device.</p></div>
      <div className="theme-picker">{themePalettes.map(p=><button key={p.id} className={`theme-option ${theme===p.id?"selected":""}`} onClick={()=>{setTheme(p.id);setToast(`${p.name} theme applied`);}} aria-pressed={theme===p.id}>
        <span className="theme-swatches"><i style={{background:p.primary}}/><i style={{background:p.accent}}/></span><b>{p.name}</b><small>{theme===p.id?"Currently selected":"Two-colour palette"}</small>
      </button>)}</div>
    </div>
    <div className="settings-section"><div><h3>Study experience</h3><p>Sound effects are used for quiz feedback and flashcard interactions.</p></div><button className="button button-secondary" onClick={()=>{const next=localStorage.getItem("recall-sound")==="off";localStorage.setItem("recall-sound",next?"on":"off");setToast(next?"Study sounds enabled":"Study sounds muted");setSoundPref(next);}}>{soundPref?"Sound effects on":"Sound effects off"}</button></div><div className="settings-section"><div><h3>Your profile</h3><p>This name appears in your dashboard.</p></div><div className="settings-control"><input value={value} onChange={e=>setValue(e.target.value)} placeholder="Your name"/><button className="button button-primary" onClick={()=>{setName(value.trim()||"Student");setToast("Profile updated");}}>Save changes</button></div></div><div className="settings-section"><div><h3>Your data</h3><p>Study decks, tasks and preferences sync to your private Recall account in the cloud.</p></div><button className="button button-secondary" onClick={()=>{const data={decks:JSON.parse(localStorage.getItem("recall-decks")||"[]"),tasks:JSON.parse(localStorage.getItem("recall-tasks")||"[]")};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="recall-study-backup.json";a.click();URL.revokeObjectURL(a.href);}}> <Download size={15}/> Export my data</button></div><div className="settings-section"><div><h3>AI connection</h3><p>Gemini is configured by the website administrator on the server. Your API key should never be entered here.</p></div><span className="connection-pill"><span/> Server-managed</span></div><div className="settings-section"><div><h3>Reset local data</h3><p>This permanently clears study data saved in this browser.</p></div><button className="button button-danger" onClick={()=>{if(confirm("Delete all Recall data saved in this browser?")){["recall-decks","recall-tasks","recall-sessions","recall-streak"].forEach(k=>localStorage.removeItem(k));location.reload();}}}><Trash2 size={15}/> Clear local data</button></div></div></>;
}


export default function App(){ return <AuthGate>{RecallApp}</AuthGate>; }
