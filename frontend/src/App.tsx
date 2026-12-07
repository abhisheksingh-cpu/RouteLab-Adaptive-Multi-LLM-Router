import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, BarChart3, BookOpen, Check, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Code2, Copy, Cpu, Database, ExternalLink,
  Gauge, GitBranch, History, Layers3, LayoutDashboard, Loader2, Menu, Network,
  Plus, RefreshCw, Search, Send, Settings2, ShieldCheck, Sparkles, Terminal,
  Trash2, X, Zap, Sun, Moon, LogOut, LockKeyhole, Mail
} from 'lucide-react';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
type Trace = { stage: string; detail: string; elapsed_ms: number };
type Evidence = { agent: string; content: string; source: string; confidence: number; latency_ms: number };
type Result = {
  request_id: string; answer: string; category: string; selected_model: string; fallback_used: boolean; fallback_reason?: string | null;
  cached: boolean; confidence: number; latency_ms: number; estimated_cost_usd: number;
  retries: number; trace: Trace[]; evidence: Evidence[];
};
type Health = { status: string; app: string; configured_providers: string[] };
type Metrics = { cache: { entries: number }; available_providers: string[]; routing_categories: string[] };
type Page = 'overview' | 'playground' | 'requests' | 'evaluation' | 'providers' | 'settings';

const EXAMPLES = [
  { label: 'Reasoning', icon: BrainIcon, query: 'Compare optimistic and pessimistic concurrency control. Explain their trade-offs and when each is appropriate.' },
  { label: 'Code', icon: Code2, query: 'Write a Python function to find the longest substring without repeating characters. Explain its time complexity.' },
  { label: 'Research', icon: Search, query: 'What are the latest developments in AI agents? Summarize key trends and cite available sources.' },
  { label: 'Structured', icon: Database, query: 'Design a normalized database schema for an online bookstore with customers, orders, books and order items.' }
];
function BrainIcon({ size = 16 }: { size?: number }) { return <Sparkles size={size} />; }
const pipelineData: { num: string; name: string; desc: string; icon: any }[] = [
  {num:'01',name:'Semantic cache',desc:'Check for a similar previous request',icon:Database},
  {num:'02',name:'Intent classifier',desc:'Classify task complexity and category',icon:Sparkles},
  {num:'03',name:'Adaptive planner',desc:'Decide whether evidence is needed',icon:GitBranch},
  {num:'04',name:'Evidence agents',desc:'Gather only selected evidence sources',icon:Layers3},
  {num:'05',name:'Model router',desc:'Balance quality, cost and latency',icon:Cpu},
  {num:'06',name:'Critique & retry',desc:'Check response alignment; bounded retry',icon:ShieldCheck}
];
const nav = [
  { id: 'overview' as Page, label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { id: 'playground' as Page, label: 'Playground', icon: Terminal, group: 'WORKSPACE' },
  { id: 'requests' as Page, label: 'Request history', icon: History, group: 'OBSERVABILITY' },
  { id: 'evaluation' as Page, label: 'Evaluation', icon: BarChart3, group: 'OBSERVABILITY' },
  { id: 'providers' as Page, label: 'Providers', icon: Cpu, group: 'CONFIGURATION' },
  { id: 'settings' as Page, label: 'Settings', icon: Settings2, group: 'CONFIGURATION' }
];
const readHistory = (): Result[] => {
  try { return JSON.parse(localStorage.getItem('routelab-history') || '[]').slice(0, 40); }
  catch { return []; }
};
const money = (n: number) => n > 0 ? `$${n.toFixed(5)}` : '$0.00000';
const elapsed = (n: number) => n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(2)} s`;

export default function App() {
  const [page, setPage] = useState<Page>('overview');
  const [query, setQuery] = useState(EXAMPLES[0].query);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>(readHistory);
  const [health, setHealth] = useState<Health | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [useTools, setUseTools] = useState(true);
  const [bypassCache, setBypassCache] = useState(false);
  const [forceModel, setForceModel] = useState('auto');
  const [copied, setCopied] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState('');
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('routelab-token'));
  const [user, setUser] = useState<{id:number; email:string} | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setTheme] = useState<'dark'|'light'>(() => (localStorage.getItem('routelab-theme') as 'dark'|'light') || 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('routelab-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!token) { setUser(null); setAuthLoading(false); return; }
    setAuthLoading(true);
    fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => { if (!r.ok) throw new Error('Session expired'); return r.json(); })
      .then(setUser)
      .catch(() => { localStorage.removeItem('routelab-token'); setToken(null); setUser(null); })
      .finally(() => setAuthLoading(false));
  }, [token]);

  async function authenticate(mode: 'login'|'register', email: string, password: string) {
    const response = await fetch(`${API}/api/auth/${mode}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password}) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Authentication failed');
    localStorage.setItem('routelab-token', data.access_token);
    setUser(data.user); setToken(data.access_token);
  }

  function logout() { localStorage.removeItem('routelab-token'); setToken(null); setUser(null); setMetrics(null); setHealth(null); setResult(null); }

  const refresh = useCallback(async () => {
    try {
      const h = await fetch(`${API}/health`);
      if (!h.ok) throw new Error('API unavailable');
      setHealth(await h.json());
      if (token) {
        const m = await fetch(`${API}/api/metrics`, { headers: { Authorization: `Bearer ${token}` } });
        if (!m.ok) throw new Error('Metrics unavailable');
        setMetrics(await m.json());
      } else setMetrics(null);
    } catch { setHealth(null); setMetrics(null); }
  }, [token]);

  useEffect(() => { refresh(); const id = window.setInterval(refresh, 30000); return () => window.clearInterval(id); }, [refresh]);
  useEffect(() => { localStorage.setItem('routelab-history', JSON.stringify(history.slice(0, 40))); }, [history]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!query.trim() || busy) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const response = await fetch(`${API}/api/query`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          query: query.trim(), use_tools: useTools,
          force_model: forceModel === 'auto' ? null : forceModel,
          bypass_cache: bypassCache
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
      setResult(data); setHistory(old => [data, ...old.filter(x => x.request_id !== data.request_id)].slice(0, 40));
      setPage('playground'); refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach RouteLab API. Check that the backend is running.');
    } finally { setBusy(false); }
  }

  function openRun(item: Result) { setResult(item); setQuery(''); setPage('playground'); setError(''); }
  function clearHistory() { setHistory([]); setResult(null); }
  async function copyAnswer() {
    if (!result) return;
    await navigator.clipboard.writeText(result.answer); setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }
  function exportHistory() {
    const rows = [['request_id','category','model','cached','latency_ms','cost_usd','confidence','answer'], ...history.map(x => [x.request_id,x.category,x.selected_model,String(x.cached),String(x.latency_ms),String(x.estimated_cost_usd),String(x.confidence),x.answer])];
    const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'routelab-requests.csv'; a.click(); URL.revokeObjectURL(url);
  }

  const providers = health?.configured_providers || [];
  const totalCost = history.reduce((n, x) => n + (x.estimated_cost_usd || 0), 0);
  const avgLatency = history.length ? history.reduce((n, x) => n + x.latency_ms, 0) / history.length : 0;
  const cacheHits = history.filter(x => x.cached).length;
  const filteredHistory = useMemo(() => history.filter(x => `${x.category} ${x.selected_model} ${x.answer}`.toLowerCase().includes(search.toLowerCase())), [history, search]);

  if (authLoading) return <div className="auth-loading"><div className="brand-mark"><Network size={20}/></div><span>Securing your workspace…</span></div>;
  if (!token || !user) return <AuthScreen onAuthenticate={authenticate} theme={theme} setTheme={setTheme}/>;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="side-brand"><div className="brand-mark"><Network size={19}/></div><div><b>RouteLab</b><small>INTELLIGENCE ROUTER</small></div><button className="mobile-close icon-btn" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={17}/></button></div>
      <div className="workspace-switch"><div className="workspace-avatar">R</div><div><b>Personal workspace</b><small>Local environment</small></div><ChevronDown size={14}/></div>
      {['WORKSPACE','OBSERVABILITY','CONFIGURATION'].map(group => <div className="nav-group" key={group}><div className="nav-caption">{group}</div>{nav.filter(n => n.group === group).map(item => <button key={item.id} className={`nav-item ${page === item.id ? 'selected' : ''}`} onClick={() => { setPage(item.id); setMobileNav(false); }}><item.icon size={17}/><span>{item.label}</span>{item.id === 'requests' && history.length > 0 && <i>{history.length}</i>}</button>)}</div>)}
      <div className="sidebar-bottom"><div className="connection-card"><div className="connection-top"><span className={`pulse ${health ? 'online' : ''}`}/><b>{health ? 'API connected' : 'API disconnected'}</b></div><small>{health ? `${providers.length} provider${providers.length === 1 ? '' : 's'} available` : 'Start the backend to connect'}</small><button onClick={refresh}><RefreshCw size={12}/> Check connection</button></div><div className="side-foot">ROUTELAB <span>v1.2 · AUTH + THEMES</span></div></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={19}/></button><span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><b>{nav.find(n => n.id === page)?.label}</b></div><div className="topbar-right"><span className={`system-pill ${health ? 'connected' : ''}`}><i/>{health ? 'SYSTEM OPERATIONAL' : 'API OFFLINE'}</span><button className="icon-btn theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}</button><button className="icon-btn" onClick={refresh} title="Refresh system status"><RefreshCw size={16}/></button><div className="account-chip"><div className="user-avatar">{user.email.slice(0,1).toUpperCase()}</div><span>{user.email}</span></div><button className="icon-btn" onClick={logout} title="Sign out"><LogOut size={16}/></button></div></header>

      <div className="content">
        {page === 'overview' && <Overview health={health} metrics={metrics} history={history} totalCost={totalCost} avgLatency={avgLatency} cacheHits={cacheHits} go={setPage} openRun={openRun} />}
        {page === 'playground' && <section className="page-section">
          <PageHeading eyebrow="MODEL WORKBENCH" title="Playground" subtitle="Run a query, inspect the routing decision, and understand how RouteLab reached its answer." right={<span className="tag tag-blue"><Sparkles size={13}/> ADAPTIVE ROUTING</span>}/>
          <div className="playground-grid">
            <div className="surface composer">
              <div className="surface-head"><div><span className="overline">INPUT</span><h2>Compose a request</h2></div><span className="subtle">UP TO 8,000 CHARACTERS</span></div>
              <form onSubmit={submit}>
                <textarea className="prompt-input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Describe the task you want RouteLab to solve…" maxLength={8000}/>
                <div className="prompt-meta"><span>{query.length.toLocaleString()} / 8,000</span><button type="button" className="text-button" onClick={() => setQuery('')}><Trash2 size={13}/> Clear prompt</button></div>
                <div className="example-block"><div className="field-label">START WITH AN EXAMPLE</div><div className="example-grid">{EXAMPLES.map(ex => <button type="button" key={ex.label} className="example-card" onClick={() => setQuery(ex.query)}><ex.icon size={15}/><span>{ex.label}</span><ArrowRight size={13}/></button>)}</div></div>
                <div className="form-options"><label className="select-field"><span>ROUTING MODE</span><select value={forceModel} onChange={e => setForceModel(e.target.value)}><option value="auto">Automatic · Let RouteLab decide</option>{providers.map(p => p !== 'mock' && <option value={p} key={p}>Force {p}</option>)}<option value="mock">Local mock provider</option></select></label><div className="toggle-stack"><label className="toggle-row"><input type="checkbox" checked={useTools} onChange={e => setUseTools(e.target.checked)}/><span className="toggle-ui"/><span>Evidence tools</span><span title="Allow the planner to invoke configured evidence agents"><CircleHelp size={13}/></span></label><label className="toggle-row"><input type="checkbox" checked={bypassCache} onChange={e => setBypassCache(e.target.checked)}/><span className="toggle-ui"/><span>Bypass semantic cache</span></label></div></div>
                <div className="composer-footer"><span><ShieldCheck size={14}/> Bounded retries · Cost-aware routing</span><button className="primary-btn" disabled={busy || !query.trim() || !health}>{busy ? <><Loader2 className="spin" size={16}/> Running query</> : <>Run query <Send size={15}/></>}</button></div>
              </form>
              {!health && <div className="inline-notice"><Activity size={15}/> Backend is offline. Start FastAPI at <code>localhost:8000</code> to run requests.</div>}
              {error && <div className="error-banner"><X size={15}/>{error}</div>}
            </div>
            <div className="surface pipeline-card"><div className="surface-head"><div><span className="overline">HOW IT WORKS</span><h2>Routing pipeline</h2></div><span className="tag tag-green">6 STAGES</span></div><div className="pipeline-steps">{pipelineData.map(({num,name,desc,icon:Icon}) => <div className="pipeline-step" key={num}><div className="step-num">{num}</div><div className="step-icon"><Icon size={16}/></div><div className="step-copy"><b>{name}</b><small>{desc}</small></div></div>)}</div><div className="pipeline-note"><GitBranch size={14}/> Evidence collection is conditional, not unconditional fan-out.</div></div>
          </div>
          {result && <ResultView result={result} copyAnswer={copyAnswer} copied={copied} />}
          {!result && !busy && <div className="helper-strip"><Sparkles size={16}/><span><b>Tip:</b> Try the same query twice to observe semantic-cache behavior. Use “Bypass semantic cache” to force a fresh execution.</span></div>}
        </section>}

        {page === 'requests' && <section className="page-section"><PageHeading eyebrow="OBSERVABILITY" title="Request history" subtitle="Inspect recent executions captured in this browser. History is stored locally on this device." right={<div className="heading-actions"><button className="secondary-btn" onClick={exportHistory} disabled={!history.length}><ArrowDownToLine size={14}/> Export CSV</button><button className="secondary-btn danger-btn" onClick={clearHistory} disabled={!history.length}><Trash2 size={14}/> Clear</button></div>}/><div className="surface table-surface"><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search requests, models or answers…"/></div><span>{filteredHistory.length} RUNS</span></div>{filteredHistory.length ? <div className="request-list"><div className="request-row request-header"><span>REQUEST</span><span>MODEL</span><span>LATENCY</span><span>CACHE</span><span></span></div>{filteredHistory.map(item => <button className="request-row" key={item.request_id} onClick={() => openRun(item)}><span className="request-main"><b>{item.category}</b><small>{item.answer.slice(0,88).replace(/\s+/g,' ')}…</small></span><span><span className="model-chip">{item.selected_model}</span></span><span className="mono">{elapsed(item.latency_ms)}</span><span><span className={`cache-chip ${item.cached ? 'hit' : ''}`}>{item.cached ? 'HIT' : 'MISS'}</span></span><ArrowRight size={15}/></button>)}</div> : <Empty icon={History} title="No requests found" text={history.length ? 'Try another search term.' : 'Your completed playground runs will appear here.'}/>}</div></section>}

        {page === 'evaluation' && <section className="page-section"><PageHeading eyebrow="QUALITY & PERFORMANCE" title="Evaluation centre" subtitle="Run the included benchmark harness to compare fixed-model and adaptive routing. Results are not fabricated or pre-filled." right={<span className="tag tag-amber">EXPERIMENTAL</span>}/><div className="notice-card"><div className="notice-icon"><BookOpen size={20}/></div><div><b>Research integrity: seed scores are illustrative</b><p>The repository includes sample query sets and benchmark priors. They are not measured performance results. Use repeated runs and a held-out test set before making quality or cost claims.</p></div></div><div className="evaluation-grid"><div className="surface eval-card"><div className="eval-icon"><GitBranch size={18}/></div><span className="overline">EXPERIMENT A</span><h3>Fixed-model baseline</h3><p>Run every query against one selected provider. This establishes a baseline for answer quality, latency and cost.</p><code>python evaluation/run_benchmark.py</code></div><div className="surface eval-card"><div className="eval-icon"><Gauge size={18}/></div><span className="overline">EXPERIMENT B</span><h3>Adaptive routing</h3><p>Allow RouteLab to classify each request and select a provider using its routing policy.</p><code>python evaluation/run_comparison.py</code></div><div className="surface eval-card"><div className="eval-icon"><BarChart3 size={18}/></div><span className="overline">REPORTING</span><h3>Compare measured outcomes</h3><p>Record quality rubric scores, end-to-end latency, cost per query, cache hits and retry behavior.</p><code>evaluation/benchmarks.json</code></div></div><div className="surface eval-checklist"><div className="surface-head"><div><span className="overline">RECOMMENDED PROTOCOL</span><h2>Before publishing results</h2></div></div>{['Use the same labelled query set for all strategies.','Separate tuning queries from a held-out test set.','Repeat runs to account for provider variability.','Grade answer quality with a documented rubric or ground truth.','Report latency, cost and quality separately.'].map((t,i)=><div className="check-row" key={t}><span>{String(i+1).padStart(2,'0')}</span><p>{t}</p><CheckCircle2 size={16}/></div>)}</div></section>}

        {page === 'providers' && <section className="page-section"><PageHeading eyebrow="MODEL CONNECTIONS" title="Providers" subtitle="RouteLab detects provider credentials from backend environment variables. Secrets are never entered or stored in this browser." right={<button className="secondary-btn" onClick={refresh}><RefreshCw size={14}/> Refresh status</button>}/><div className="provider-summary"><div className="provider-count"><strong>{providers.length}</strong><span>AVAILABLE PROVIDERS</span></div><div><b>{health ? 'Backend connection healthy' : 'Backend not reachable'}</b><p>{health ? 'Provider availability is reported by the backend health endpoint.' : 'Start the backend server to inspect configured providers.'}</p></div></div><div className="provider-grid">{[
            {id:'openai',name:'OpenAI',model:'gpt-4o-mini',desc:'General-purpose and reasoning models',color:'mint'},
            {id:'gemini',name:'Google Gemini',model:'gemini-2.0-flash',desc:'Fast multimodal model family',color:'blue'},
            {id:'claude',name:'Anthropic Claude',model:'claude-3-5-haiku-latest',desc:'Writing, analysis and coding',color:'orange'},
            {id:'groq',name:'Groq',model:'llama-3.3-70b-versatile',desc:'Fast inference for open models',color:'purple'},
            {id:'mock',name:'Local mock',model:'mock-local',desc:'Deterministic local demonstration mode',color:'gray'}
          ].map(p => <div className="surface provider-card" key={p.id}><div className={`provider-logo ${p.color}`}>{p.id === 'mock' ? <Cpu size={19}/> : <Sparkles size={19}/>}</div><div className="provider-title"><b>{p.name}</b><span className={`provider-status ${providers.includes(p.id) ? 'active' : ''}`}><i/>{providers.includes(p.id) ? 'Available' : 'Not configured'}</span></div><p>{p.desc}</p><code>{p.model}</code></div>)}</div><div className="notice-card"><ShieldCheck size={19}/><div><b>Configure credentials on the server</b><p>For local development, add provider keys to <code>backend/.env</code>. For a public deployment, use your hosting provider’s encrypted environment-variable settings. Never commit secrets or expose them in frontend variables.</p></div></div></section>}

        {page === 'settings' && <section className="page-section"><PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings" subtitle="Runtime information and configuration guidance for this RouteLab instance."/><div className="settings-grid"><div className="surface settings-card"><div className="surface-head"><div><span className="overline">RUNTIME</span><h2>System status</h2></div><Activity size={18}/></div><SettingRow label="API endpoint" value={API}/><SettingRow label="Application" value={health?.app || 'Unavailable'}/><SettingRow label="Connection" value={health ? 'Connected' : 'Disconnected'} good={!!health}/><SettingRow label="Available providers" value={providers.join(', ') || 'None detected'}/></div><div className="surface settings-card"><div className="surface-head"><div><span className="overline">LOCAL DATA</span><h2>Browser storage</h2></div><Database size={18}/></div><SettingRow label="Saved requests" value={`${history.length} / 40`}/><SettingRow label="Cache entries" value={metrics ? String(metrics.cache.entries) : 'Unavailable'}/><p className="settings-help">Request history is stored in this browser only. The backend semantic cache is in-memory and resets when the API process restarts.</p><button className="secondary-btn" onClick={exportHistory} disabled={!history.length}><ArrowDownToLine size={14}/> Export request history</button></div></div><div className="notice-card"><CircleHelp size={19}/><div><b>Configuration is managed server-side</b><p>Provider keys, cache TTL, retry limits and cost budgets are controlled by backend environment variables. This interface intentionally does not accept or persist API secrets.</p></div></div></section>}
      </div>
      <footer className="app-footer"><span><b>RouteLab</b> · Adaptive multi-LLM orchestration</span><span>MEASURE FIRST. ROUTE SECOND.</span></footer>
    </main>
  </div>;
}

function Overview({health,metrics,history,totalCost,avgLatency,cacheHits,go,openRun}: {
  health:Health|null; metrics:Metrics|null; history:Result[]; totalCost:number; avgLatency:number; cacheHits:number;
  go:(p:Page)=>void; openRun:(r:Result)=>void
}) {
  const [recent] = useState(() => history.slice(0,5));
  const [providerList] = useState(() => metrics?.available_providers || health?.configured_providers || []);
  return <section className="page-section">
    <div className="welcome-row"><div><span className="overline">MONDAY, YOUR WORKSPACE</span><h1>Good to see you.</h1><p>Here's what's happening across your routing workspace.</p></div><button className="primary-btn" onClick={() => go('playground')}><Plus size={16}/> New request</button></div>
    <div className="overview-banner"><div className="banner-copy"><span className="banner-label"><Sparkles size={13}/> ADAPTIVE INTELLIGENCE LAYER</span><h2>One query. The right model.<br/><em>Measured, not guessed.</em></h2><p>Classify intent, gather evidence when needed, and route to the best available model for the task.</p><button onClick={() => go('playground')}>Open playground <ArrowRight size={15}/></button></div><div className="banner-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-core"><Network size={34}/></div><span className="orbit-node node-a"><Cpu size={15}/></span><span className="orbit-node node-b"><Database size={15}/></span><span className="orbit-node node-c"><GitBranch size={15}/></span></div></div>
    <div className="section-label"><div><span className="overline">WORKSPACE METRICS</span><h2>Performance snapshot</h2></div><span className="subtle">BASED ON THIS BROWSER'S RECENT RUNS</span></div>
    <div className="stats-grid"><Stat icon={Activity} label="TOTAL REQUESTS" value={String(history.length)} detail="Locally retained" tone="blue"/><Stat icon={Clock3} label="AVG. LATENCY" value={history.length ? elapsed(avgLatency) : '—'} detail="Across retained runs" tone="purple"/><Stat icon={Zap} label="REPORTED API COST" value={money(totalCost)} detail="Provider-reported only" tone="orange"/><Stat icon={Database} label="CACHE HITS" value={String(cacheHits)} detail={history.length ? `${Math.round(cacheHits/history.length*100)}% of retained runs` : 'No runs yet'} tone="green"/></div>
    <div className="overview-bottom"><div className="surface recent-surface"><div className="surface-head"><div><span className="overline">ACTIVITY</span><h2>Recent requests</h2></div><button className="text-button" onClick={() => go('requests')}>View all <ArrowRight size={14}/></button></div>{recent.length ? recent.map(r => <button className="recent-row" key={r.request_id} onClick={() => openRun(r)}><span className="recent-symbol"><Terminal size={15}/></span><span className="recent-info"><b>{r.category} request</b><small>{r.answer.slice(0,74).replace(/\s+/g,' ')}…</small></span><span className="recent-model">{r.selected_model}</span><span className="mono">{elapsed(r.latency_ms)}</span><ArrowRight size={14}/></button>) : <Empty icon={History} title="No activity yet" text="Run your first query to start building an execution history." action="Go to playground" onAction={() => go('playground')}/>}</div>
      <div className="surface system-surface"><div className="surface-head"><div><span className="overline">SYSTEM</span><h2>Environment health</h2></div><span className={`health-dot ${health ? 'good' : ''}`}/></div><div className="system-line"><span>API service</span><b className={health ? 'text-good' : 'text-warn'}>{health ? 'Connected' : 'Offline'}</b></div><div className="system-line"><span>Provider connections</span><b>{providerList.length || 0} available</b></div><div className="system-line"><span>Cache entries</span><b>{metrics?.cache.entries ?? '—'}</b></div><div className="system-line"><span>Routing categories</span><b>{metrics?.routing_categories.length ?? 0}</b></div><button className="secondary-btn full-btn" onClick={() => go('providers')}>Manage providers <ArrowRight size={14}/></button></div></div>
  </section>;
}
function PageHeading({eyebrow,title,subtitle,right}:{eyebrow:string;title:string;subtitle:string;right?:ReactNode}) { return <div className="page-heading"><div><span className="overline">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>{right}</div>; }
function Stat({icon:Icon,label,value,detail,tone}:{icon:any;label:string;value:string;detail:string;tone:string}) { return <div className="surface stat-card"><div className={`stat-icon ${tone}`}><Icon size={17}/></div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>; }
function SettingRow({label,value,good}:{label:string;value:string;good?:boolean}) { return <div className="setting-row"><span>{label}</span><b className={good ? 'text-good' : ''}>{value}</b></div>; }
function Empty({icon:Icon,title,text,action,onAction}:{icon:any;title:string;text:string;action?:string;onAction?:()=>void}) { return <div className="empty-block"><div><Icon size={20}/></div><b>{title}</b><p>{text}</p>{action && <button className="text-button" onClick={onAction}>{action} <ArrowRight size={13}/></button>}</div>; }
function ResultView({result,copyAnswer,copied}:{result:Result;copyAnswer:()=>void;copied:boolean}) {
  return <section className="result-section"><div className="section-label"><div><span className="overline">EXECUTION OUTPUT</span><h2>Request report</h2></div><span className="tag tag-green"><CheckCircle2 size={13}/> COMPLETED</span></div><div className="result-stats"><Stat icon={Cpu} label="SELECTED MODEL" value={result.selected_model} detail={`${result.category} intent`} tone="blue"/><Stat icon={Clock3} label="END-TO-END LATENCY" value={elapsed(result.latency_ms)} detail={`${result.retries} retries`} tone="purple"/><Stat icon={Zap} label="ESTIMATED COST" value={money(result.estimated_cost_usd)} detail={result.selected_model === 'mock' ? 'Local mode' : 'Provider-reported'} tone="orange"/><Stat icon={Database} label="SEMANTIC CACHE" value={result.cached ? 'HIT' : 'MISS'} detail={`Confidence ${(result.confidence*100).toFixed(0)}%`} tone="green"/></div>{result.fallback_used && <div className="auth-error" role="alert">Provider fallback occurred. RouteLab switched to the mock provider.{result.fallback_reason && <span> Reason: {result.fallback_reason}</span>}</div>}<div className="result-layout"><div className="surface answer-surface"><div className="surface-head"><div><span className="overline">MODEL RESPONSE</span><h2>Answer</h2></div><button className="secondary-btn" onClick={copyAnswer}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? 'Copied' : 'Copy answer'}</button></div><article className="answer-content">{result.answer}</article></div><div className="surface trace-surface"><div className="surface-head"><div><span className="overline">OBSERVABILITY</span><h2>Execution trace</h2></div><span className="subtle">{result.trace.length} EVENTS</span></div>{result.trace.length ? <div className="trace-list">{result.trace.map((t,i) => <div className="trace-event" key={`${t.stage}-${i}`}><div className="trace-rail"><i/></div><div><b>{t.stage.replace(/_/g,' ')}</b><p>{t.detail}</p><small>{elapsed(t.elapsed_ms)}</small></div></div>)}</div> : <Empty icon={Activity} title="No trace events" text="The API did not return trace details for this request."/>}</div></div>{result.evidence.length > 0 && <div className="surface evidence-surface"><div className="surface-head"><div><span className="overline">CONTEXT SOURCES</span><h2>Evidence gathered</h2></div><span className="subtle">{result.evidence.length} SOURCES</span></div>{result.evidence.map((e,i) => <div className="evidence-item" key={i}><div><b>{e.agent}</b><span>{e.source}</span></div><p>{e.content}</p><small>Confidence {(e.confidence*100).toFixed(0)}% · {elapsed(e.latency_ms)}</small></div>)}</div>}</section>;
}


function AuthScreen({onAuthenticate, theme, setTheme}: {onAuthenticate:(mode:'login'|'register',email:string,password:string)=>Promise<void>;theme:'dark'|'light';setTheme:(t:'dark'|'light')=>void}) {
  const [mode,setMode] = useState<'login'|'register'>('login');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function submit(e:FormEvent) { e.preventDefault(); setBusy(true); setError(''); try { await onAuthenticate(mode,email,password); } catch(err) { setError(err instanceof Error ? err.message : 'Unable to authenticate'); } finally { setBusy(false); } }
  return <div className="auth-shell"><div className="auth-top"><div className="side-brand"><div className="brand-mark"><Network size={19}/></div><div><b>RouteLab</b><small>INTELLIGENCE ROUTER</small></div></div><button className="icon-btn" onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label="Toggle color theme">{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button></div><div className="auth-layout"><div className="auth-story"><span className="auth-eyebrow"><span className="pulse online"/> ADAPTIVE MODEL ORCHESTRATION</span><h1>One interface.<br/><em>Better model decisions.</em></h1><p>Route every request with a balance of quality, latency and cost. Inspect the decision path, evidence and execution trace.</p><div className="auth-proof"><div><GitBranch size={17}/><span>Adaptive routing</span></div><div><Activity size={17}/><span>Observable execution</span></div><div><ShieldCheck size={17}/><span>Private workspace</span></div></div></div><form className="auth-card" onSubmit={submit}><div className="auth-card-icon"><LockKeyhole size={20}/></div><span className="overline">YOUR WORKSPACE</span><h2>{mode==='login'?'Welcome back':'Create your account'}</h2><p>{mode==='login'?'Sign in to continue to RouteLab.':'Create a secure RouteLab account to get started.'}</p><label className="auth-label">Email address<div className="auth-input-wrap"><Mail size={16}/><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></div></label><label className="auth-label">Password<div className="auth-input-wrap"><LockKeyhole size={16}/><input type="password" autoComplete={mode==='login'?'current-password':'new-password'} required minLength={mode==='register'?10:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='register'?'At least 10 characters':'Enter your password'}/></div></label>{mode==='register'&&<small className="auth-hint">Use at least 10 characters, including a letter and a number.</small>}{error&&<div className="auth-error">{error}</div>}<button className="primary-btn auth-submit" disabled={busy}>{busy?<><Loader2 className="spin" size={16}/> Please wait…</>:mode==='login'?'Sign in to RouteLab':'Create account'}<ArrowRight size={16}/></button><div className="auth-switch">{mode==='login'?"New to RouteLab?":"Already have an account?"}<button type="button" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');}}>{mode==='login'?'Create an account':'Sign in'}</button></div><div className="auth-security"><ShieldCheck size={14}/> Passwords are securely hashed. Sessions expire after 12 hours.</div></form></div><div className="auth-footer">ROUTELAB · ADAPTIVE MULTI-LLM ORCHESTRATION <span>MEASURE FIRST. ROUTE SECOND.</span></div></div>
}
