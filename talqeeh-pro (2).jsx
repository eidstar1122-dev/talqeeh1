import { useState, useEffect, useRef, useCallback } from "react";

// ══════════════════════════════════════════════════════════════
// TALQEEH PRO — نسخة المعاينة الكاملة (بدون Supabase imports)
// في النشر الحقيقي على Netlify: يتصل بـ Supabase + Stripe فعلاً
// ══════════════════════════════════════════════════════════════

const FREE_CREDITS = 10;
const PLUS_CREDITS = 50;

// ── Mock Storage (يحاكي Supabase في المعاينة) ─────────────────
let _mockUser    = null;
let _mockProfile = null;
let _mockUsage   = 0;

// ── Utils ──────────────────────────────────────────────────────
function detectLang(text) {
  const ar = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const total = text.replace(/\s/g, "").length;
  return total === 0 ? "ar" : ar / total >= 0.3 ? "ar" : "en";
}

function sanitize(str) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]+>/g, "").replace(/javascript:/gi, "").trim().slice(0, 3000);
}

async function safeCopy(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
  return legacyCopy(text);
}
function legacyCopy(text) {
  try {
    const ta = Object.assign(document.createElement("textarea"), { value: text, style: "position:fixed;opacity:0" });
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, 99999);
    const ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
  } catch { return false; }
}

// ── Prompt Builder ─────────────────────────────────────────────
function buildPrompt(mode, lang) {
  const ar = lang === "ar";
  const modeBlocks = {
    smart:        ar ? `[١] الدور: ابدأ بـ "أنت خبير في [المجال]..."\n[٢] السياق: الخلفية الكاملة\n[٣] المطلوب: الهدف بدقة\n[٤] الجودة: أمثلة عملية وخطوات واضحة\n[٥] التنسيق: نقاط منظمة مع عناوين\n[٦] الختام: ملخص تنفيذي في 2-3 جمل` : `[1] Role: "You are an expert in..."\n[2] Context\n[3] Specific task\n[4] Quality criteria\n[5] Format\n[6] Executive summary`,
    professional: ar ? `[١] الدور المهني\n[٢] الغرض الاستراتيجي\n[٣] لغة مهنية راقية\n[٤] أفضل الممارسات الدولية\n[٥] المخرج: تقرير / نقاط تنفيذية` : `[1] Professional role\n[2] Strategic purpose\n[3] Polished language\n[4] Best practices\n[5] Structured output`,
    question:     ar ? `[١] السؤال الرئيسي\n[٢] 3-4 أسئلة فرعية\n[٣] أمثلة عملية\n[٤] مقارنة بالممارسات العالمية\n[٥] شرح للمبتدئ والخبير` : `[1] Core question\n[2] 3-4 sub-questions\n[3] Practical examples\n[4] Global comparison\n[5] Layered explanation`,
    creative:     ar ? `[١] الدور الإبداعي\n[٢] وصف غني بالتفاصيل\n[٣] النبرة والجمهور والطول\n[٤] تجنّب الكليشيهات\n[٥] 3 خيارات إبداعية` : `[1] Creative role\n[2] Rich description\n[3] Tone, audience, length\n[4] Avoid clichés\n[5] 3 alternatives`,
    detailed:     ar ? `[١] السياق الكامل\n[٢] المشكلة وأبعادها\n[٣] الهدف ومعايير النجاح\n[٤] القيود والمتطلبات\n[٥] هيكل بعناوين رئيسية\n[٦] ملخص تنفيذي` : `[1] Full context\n[2] Problem\n[3] Goal\n[4] Constraints\n[5] Structured headers\n[6] Summary`,
  };
  if (ar) return `أنت "تلقيح" — محرّك هندسة المُدخلات. حوّل النص إلى prompt عربي فصيح احترافي 100%.\n\nالنمط:\n${modeBlocks[mode]}\n\nأجب بـ JSON نقي فقط:\n{"improved":"النص","score":95,"improvements":["clarity","structure","roledef"],"explanation":["شرح 1","شرح 2","شرح 3"]}`;
  return `You are "Talqeeh" — Prompt Engineering Engine. Transform to professional English prompt.\nMode:\n${modeBlocks[mode]}\nRespond with pure JSON: {"improved":"text","score":95,"improvements":["clarity","structure"],"explanation":["exp1","exp2"]}`;
}

// ── Constants ──────────────────────────────────────────────────
const MODES = [
  { id:"smart",        label:"🧠 ذكي"        },
  { id:"professional", label:"💼 مهني"       },
  { id:"question",     label:"❓ سؤال فعّال" },
  { id:"creative",     label:"✨ إبداعي"     },
  { id:"detailed",     label:"🔍 تفصيلي"    },
];

const IMP = {
  clarity:"وضوح", structure:"تنظيم", precision:"دقة", intent:"نية",
  context:"سياق", professional:"مهنية", detail:"تفاصيل",
  roledef:"دور", criteria:"معايير", format:"تنسيق",
};

// ── Logo ───────────────────────────────────────────────────────
function Logo({ size = 30 }) {
  return (
    <svg width={size * 2.8} height={size} viewBox="0 0 112 40" style={{ display:"block" }}>
      <defs>
        <linearGradient id="lg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00e8d0"/>
          <stop offset="100%" stopColor="#007a6e"/>
        </linearGradient>
        <filter id="glo"><feGaussianBlur stdDeviation="1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <g transform="translate(14,20)" filter="url(#glo)">
        <rect x="-9" y="-5" width="18" height="10" rx="5" fill="none" stroke="url(#lg)" strokeWidth="1.5"/>
        <line x1="-9" y1="0" x2="-15" y2="0" stroke="url(#lg)" strokeWidth="1.5" strokeLinecap="round"/>
        <polygon points="-15,0 -12,-2.5 -12,2.5" fill="url(#lg)"/>
        <line x1="9" y1="0" x2="14" y2="0" stroke="url(#lg)" strokeWidth="2" strokeLinecap="round"/>
        <line x1="14" y1="-4.5" x2="14" y2="4.5" stroke="url(#lg)" strokeWidth="1.5" strokeLinecap="round"/>
        <rect x="-7" y="-3.5" width="8" height="7" rx="3.5" fill="#00c8b4" opacity="0.22"/>
        <line x1="-2" y1="-5" x2="-2" y2="-7.5" stroke="#00c8b4" strokeWidth="1" opacity="0.7"/>
        <line x1="2"  y1="-5" x2="2"  y2="-7.5" stroke="#00c8b4" strokeWidth="1" opacity="0.7"/>
        <ellipse cx="-17" cy="4" rx="1.8" ry="2" fill="#00c8b4" opacity="0.75"/>
      </g>
      <line x1="33" y1="8" x2="33" y2="32" stroke="#00c8b4" strokeWidth="0.7" opacity="0.2"/>
      <text x="73" y="28" textAnchor="middle"
        fontFamily="'Cairo',Arial,sans-serif"
        fontSize="24" fontWeight="900"
        fill="url(#lg)" filter="url(#glo)">تلقيح</text>
    </svg>
  );
}

// ── Auth Modal ─────────────────────────────────────────────────
function AuthModal({ onClose, onSuccess }) {
  const [tab,      setTab]      = useState("login");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [name,     setName]     = useState("");
  const [loading,  setLoading]  = useState(false);
  const [msg,      setMsg]      = useState("");

  const doSubmit = () => {
    if (!email || (!password && tab !== "reset")) return;
    setLoading(true);
    setTimeout(() => {
      if (tab === "reset") {
        setMsg("✅ تم إرسال رابط الاستعادة لبريدك (محاكاة)");
        setLoading(false);
      } else {
        // Mock auth
        _mockUser    = { id:"mock-uid-123", email };
        _mockProfile = { id:"mock-uid-123", email, full_name: name || email.split("@")[0], plan:"free", credits_used: _mockUsage };
        setLoading(false);
        onSuccess(_mockUser, _mockProfile);
      }
    }, 1000);
  };

  const doGoogle = () => {
    _mockUser    = { id:"google-uid-456", email:"user@gmail.com" };
    _mockProfile = { id:"google-uid-456", email:"user@gmail.com", full_name:"مستخدم Google", plan:"free", credits_used: _mockUsage };
    onSuccess(_mockUser, _mockProfile);
  };

  return (
    <div style={AM.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={AM.box}>
        <button onClick={onClose} style={AM.x}>✕</button>
        <div style={{ textAlign:"center", marginBottom:22 }}>
          <Logo size={26}/>
          <div style={{ fontSize:"1.1rem", fontWeight:800, color:"#e2f6f3", marginTop:11 }}>
            {tab==="login"?"تسجيل الدخول":tab==="register"?"إنشاء حساب":"استعادة كلمة المرور"}
          </div>
        </div>

        <div style={{ display:"flex", gap:0, marginBottom:18, background:"#091014", borderRadius:10, padding:3 }}>
          {[["login","دخول"],["register","حساب جديد"]].map(([id,lbl])=>(
            <button key={id} onClick={()=>{setTab(id);setMsg("");}} style={{ flex:1, padding:"8px", borderRadius:8, border:"none", background:tab===id?"rgba(0,200,180,0.15)":"transparent", color:tab===id?"#00c8b4":"#446e69", fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:"0.82rem", cursor:"pointer" }}>{lbl}</button>
          ))}
        </div>

        {msg && <div style={{ background:"rgba(0,200,180,0.1)", border:"1px solid rgba(0,200,180,0.3)", borderRadius:10, padding:"10px 14px", marginBottom:12, fontSize:"0.82rem", color:"#00c8b4" }}>{msg}</div>}

        {tab==="register" && <input placeholder="الاسم الكامل" value={name} onChange={e=>setName(e.target.value)} style={AM.inp}/>}
        <input placeholder="البريد الإلكتروني" type="email" value={email} onChange={e=>setEmail(e.target.value)} style={AM.inp}/>
        {tab!=="reset" && <input placeholder="كلمة المرور" type="password" value={password} onChange={e=>setPassword(e.target.value)} style={AM.inp} onKeyDown={e=>e.key==="Enter"&&doSubmit()}/>}

        <button onClick={doSubmit} disabled={loading} style={AM.btn}>
          {loading?"جارٍ...":tab==="login"?"دخول":tab==="register"?"إنشاء الحساب":"إرسال رابط الاستعادة"}
        </button>

        <div style={{ textAlign:"center", color:"#2d4f4b", fontSize:"0.72rem", margin:"14px 0" }}>— أو —</div>

        <button onClick={doGoogle} style={{ width:"100%", background:"#fff", border:"1px solid #ddd", borderRadius:12, color:"#333", fontFamily:"'Cairo',sans-serif", fontSize:"0.88rem", fontWeight:700, padding:"11px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:10 }}>
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.2l6.7-6.7C35.7 2.3 30.2 0 24 0 14.7 0 6.8 5.4 3 13.3l7.8 6C12.6 13.1 17.9 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.4c-.5 2.8-2.1 5.2-4.5 6.8l7 5.4c4.1-3.8 6.4-9.4 6.4-16.2h.8z"/><path fill="#FBBC05" d="M10.8 28.6A14.6 14.6 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.8-6C.9 16.6 0 20.2 0 24c0 3.8.9 7.4 2.5 10.5l8.3-5.9z"/><path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7-5.4c-2 1.4-4.6 2.2-8.2 2.2-6 0-11.1-4-12.9-9.4l-8.3 6C6.7 42.5 14.7 48 24 48z"/></svg>
          متابعة بـ Google
        </button>

        {tab==="login" && <button onClick={()=>setTab("reset")} style={{ background:"none", border:"none", color:"#446e69", fontSize:"0.75rem", cursor:"pointer", width:"100%", textAlign:"center", marginTop:10 }}>نسيت كلمة المرور؟</button>}
      </div>
    </div>
  );
}

const AM = {
  overlay:{ position:"fixed", inset:0, background:"rgba(0,0,0,0.75)", zIndex:1000, display:"flex", alignItems:"center", justifyContent:"center", padding:16, backdropFilter:"blur(6px)" },
  box:    { background:"#060b0e", border:"1px solid rgba(0,200,180,0.2)", borderRadius:22, padding:30, width:"100%", maxWidth:400, position:"relative", direction:"rtl" },
  x:      { position:"absolute", top:14, left:14, background:"none", border:"none", color:"#446e69", fontSize:18, cursor:"pointer" },
  inp:    { width:"100%", background:"#091014", border:"1px solid rgba(0,200,180,0.15)", borderRadius:10, color:"#e2f6f3", fontFamily:"'Cairo',sans-serif", fontSize:"0.92rem", padding:"12px 14px", marginBottom:10, outline:"none", direction:"rtl" },
  btn:    { width:"100%", background:"linear-gradient(135deg,#011916,#013830)", border:"1px solid rgba(0,200,180,0.3)", borderRadius:12, color:"#00c8b4", fontFamily:"'Cairo',sans-serif", fontSize:"1rem", fontWeight:800, padding:"13px", cursor:"pointer", marginTop:4 },
};

// ── Plans Modal ────────────────────────────────────────────────
function PlansModal({ isPro, onClose, onUpgrade }) {
  return (
    <div style={AM.overlay} onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div style={{ ...AM.box, maxWidth:500 }}>
        <button onClick={onClose} style={AM.x}>✕</button>
        <div style={{ textAlign:"center", marginBottom:22 }}>
          <div style={{ fontSize:"1.4rem", fontWeight:900, color:"#e2f6f3" }}>اختر خطتك 🚀</div>
          <div style={{ color:"#446e69", fontSize:"0.84rem", marginTop:6 }}>احصل على تجربة تلقيح بدون قيود</div>
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
          {/* Free */}
          <div style={{ background:"#091014", border:"1px solid rgba(0,200,180,0.15)", borderRadius:18, padding:20, textAlign:"center" }}>
            <div style={{ fontSize:"1.5rem", marginBottom:8 }}>🆓</div>
            <div style={{ fontSize:"1rem", fontWeight:800, color:"#e2f6f3", marginBottom:4 }}>مجاني</div>
            <div style={{ fontSize:"2rem", fontWeight:900, color:"#00c8b4" }}>$0</div>
            <div style={{ fontSize:"0.68rem", color:"#446e69", marginBottom:14 }}>للأبد</div>
            <div style={{ fontSize:"0.78rem", color:"#9fcec9", lineHeight:2 }}>✓ 10 تلقيح/أسبوع<br/>✓ كل الأنماط<br/>✓ كشف اللغة<br/>✗ بلس</div>
          </div>

          {/* Plus */}
          <div style={{ background:"linear-gradient(135deg,#011916,#013830)", border:"2px solid #00c8b4", borderRadius:18, padding:20, textAlign:"center", position:"relative", boxShadow:"0 0 30px rgba(0,200,180,0.2)" }}>
            <div style={{ position:"absolute", top:-11, right:"50%", transform:"translateX(50%)", background:"#00c8b4", color:"#020406", fontSize:"0.62rem", fontWeight:900, padding:"3px 12px", borderRadius:50, letterSpacing:2, whiteSpace:"nowrap" }}>الأفضل</div>
            <div style={{ fontSize:"1.5rem", marginBottom:8 }}>💎</div>
            <div style={{ fontSize:"1rem", fontWeight:800, color:"#e2f6f3", marginBottom:4 }}>تلقيح بلس</div>
            <div style={{ fontSize:"2rem", fontWeight:900, color:"#00c8b4" }}>$4</div>
            <div style={{ fontSize:"0.68rem", color:"#446e69", marginBottom:14 }}>شهرياً</div>
            <div style={{ fontSize:"0.78rem", color:"#9fcec9", lineHeight:2, marginBottom:14 }}>✓ 50 تلقيح/أسبوع<br/>✓ أولوية المعالجة<br/>✓ كل الأنماط<br/>✓ دعم متميز</div>
            {isPro
              ? <div style={{ background:"rgba(0,200,180,0.15)", border:"1px solid rgba(0,200,180,0.3)", borderRadius:10, padding:"9px", fontSize:"0.82rem", color:"#00c8b4", fontWeight:700 }}>✅ مشترك حالياً</div>
              : <button onClick={onUpgrade} style={{ ...AM.btn, margin:0, padding:"10px", fontSize:"0.88rem" }}>اشترك الآن 💉</button>
            }
          </div>
        </div>

        <div style={{ textAlign:"center", marginTop:16, fontSize:"0.7rem", color:"#2d4f4b" }}>
          آمن 100% • Stripe مشفّر • إلغاء في أي وقت
        </div>
      </div>
    </div>
  );
}

// ── User Menu ──────────────────────────────────────────────────
function UserMenu({ user, profile, onSignOut, onUpgrade }) {
  const [open, setOpen] = useState(false);
  const isPro     = profile?.plan === "plus";
  const limit     = isPro ? PLUS_CREDITS : FREE_CREDITS;
  const used      = profile?.credits_used || 0;
  const remaining = Math.max(0, limit - used);
  const initial   = (user?.email?.[0] || "?").toUpperCase();

  return (
    <div style={{ position:"relative" }}>
      <button onClick={()=>setOpen(!open)} style={{ display:"flex", alignItems:"center", gap:8, background:"#0d161b", border:"1px solid rgba(0,200,180,0.18)", borderRadius:50, padding:"5px 12px 5px 5px", cursor:"pointer" }}>
        <div style={{ width:28, height:28, borderRadius:"50%", background:"linear-gradient(135deg,#00c8b4,#005a52)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:900, color:"#020406" }}>{initial}</div>
        <span style={{ fontSize:"0.7rem", color:"#9fcec9", fontFamily:"'Space Grotesk',sans-serif" }}>{remaining}/{limit}</span>
        {isPro && <span style={{ background:"#00c8b4", color:"#020406", fontSize:"0.56rem", fontWeight:900, padding:"2px 7px", borderRadius:50 }}>PLUS</span>}
        <span style={{ color:"#446e69", fontSize:"0.6rem" }}>▼</span>
      </button>

      {open && (
        <div style={{ position:"absolute", top:44, left:0, background:"#060b0e", border:"1px solid rgba(0,200,180,0.2)", borderRadius:16, padding:8, minWidth:220, zIndex:500, boxShadow:"0 8px 32px rgba(0,0,0,0.5)" }}>
          <div style={{ padding:"8px 12px 12px", borderBottom:"1px solid rgba(0,200,180,0.08)", marginBottom:4 }}>
            <div style={{ fontSize:"0.82rem", fontWeight:700, color:"#e2f6f3" }}>{profile?.full_name || "مستخدم"}</div>
            <div style={{ fontSize:"0.68rem", color:"#446e69", direction:"ltr", marginTop:2 }}>{user?.email}</div>
          </div>

          <div style={{ padding:"6px 12px", fontSize:"0.75rem", color:"#446e69" }}>📊 الرصيد: {remaining}/{limit} أسبوعياً</div>

          {!isPro && (
            <button onClick={()=>{setOpen(false);onUpgrade();}} style={{ display:"flex", alignItems:"center", gap:8, width:"100%", background:"rgba(0,200,180,0.06)", border:"none", padding:"9px 12px", borderRadius:10, color:"#00c8b4", fontFamily:"'Cairo',sans-serif", fontSize:"0.8rem", fontWeight:700, cursor:"pointer" }}>
              ⬆️ ترقية لتلقيح بلس 💎
            </button>
          )}

          <button onClick={()=>{setOpen(false);onSignOut();}} style={{ display:"flex", alignItems:"center", gap:8, width:"100%", background:"none", border:"none", padding:"9px 12px", borderRadius:10, color:"#ff4d6d", fontFamily:"'Cairo',sans-serif", fontSize:"0.8rem", fontWeight:600, cursor:"pointer", marginTop:4 }}>
            🚪 تسجيل الخروج
          </button>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════
export default function App() {
  const [user,       setUser]       = useState(null);
  const [profile,    setProfile]    = useState(null);
  const [showAuth,   setShowAuth]   = useState(false);
  const [showPlans,  setShowPlans]  = useState(false);
  const [input,      setInput]      = useState("");
  const [output,     setOutput]     = useState("");
  const [loading,    setLoading]    = useState(false);
  const [score,      setScore]      = useState(0);
  const [scoreAnim,  setScoreAnim]  = useState(0);
  const [imps,       setImps]       = useState([]);
  const [expl,       setExpl]       = useState([]);
  const [mode,       setMode]       = useState("smart");
  const [copied,     setCopied]     = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [error,      setError]      = useState("");
  const [lang,       setLang]       = useState("ar");
  const resultRef = useRef(null);
  const abortRef  = useRef(null);

  const ar       = lang === "ar";
  const isPro    = profile?.plan === "plus";
  const limit    = isPro ? PLUS_CREDITS : FREE_CREDITS;
  const used     = profile?.credits_used || _mockUsage;
  const remaining = Math.max(0, limit - used);

  useEffect(() => {
    if (showResult) {
      const t = setTimeout(() => setScoreAnim(score), 200);
      return () => clearTimeout(t);
    } else { setScoreAnim(0); }
  }, [showResult, score]);

  useEffect(() => {
    if (input.length > 4) setLang(detectLang(input));
  }, [input]);

  const handleAuthSuccess = (u, p) => {
    setUser(u); setProfile(p); setShowAuth(false);
  };

  const handleSignOut = () => { _mockUser = null; _mockProfile = null; setUser(null); setProfile(null); };

  const handleUpgrade = () => {
    if (profile) {
      _mockProfile = { ..._mockProfile, plan:"plus" };
      setProfile(_mockProfile);
    }
    setShowPlans(false);
  };

  const enhance = useCallback(async () => {
    setError("");
    const clean = sanitize(input);
    if (!clean || clean.length < 4) { setError("النص قصير جداً — أضف تفاصيل أكثر."); return; }
    if (clean.length > 2500) { setError("النص طويل جداً. الحد الأقصى 2500 حرف."); return; }

    if (remaining <= 0) { setShowPlans(true); setError(isPro ? "استنفذت 50 تلقيح هذا الأسبوع — تتجدد خلال أيام" : "استنفذت 10 تجارب هذا الأسبوع — ترقّ لبلس للحصول على 50"); return; }

    setLoading(true); setShowResult(false); setScore(0); setScoreAnim(0);
    const detLang = detectLang(clean);
    setLang(detLang);

    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST",
        signal: abortRef.current.signal,
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          model:      "claude-sonnet-4-20250514",
          max_tokens: 1600,
          system:     buildPrompt(mode, detLang),
          messages:   [{ role:"user", content: clean }],
        }),
      });

      let responseBody = null;
      try { responseBody = await res.json(); } catch {}

      if (!res.ok) {
        if (res.status === 429) { setShowPlans(true); setError("استنفذت الحد الأسبوعي — ترقّ لبلس للحصول على 50 تلقيح"); }
        else if (res.status === 401) setError("مفتاح API غير صحيح");
        else setError(responseBody?.error?.message || `خطأ ${res.status} — حاول مجدداً`);
        return;
      }

      const raw = responseBody?.content?.[0]?.text || "";
      if (!raw) { setError("استجابة فارغة — حاول مجدداً."); return; }

      let parsed;
      try { parsed = JSON.parse(raw.replace(/^```json\s*/i,"").replace(/```\s*$/i,"").trim()); }
      catch { parsed = { improved: sanitize(raw), score:72, improvements:["clarity"], explanation:[detLang==="ar"?"تمت المعالجة":"Processed"] }; }

      // Update mock usage
      _mockUsage++;
      if (profile) { _mockProfile = { ..._mockProfile, credits_used: (_mockProfile?.credits_used||0)+1 }; setProfile({..._mockProfile}); }

      setOutput(sanitize(parsed.improved || ""));
      setScore(Math.min(100, Math.max(0, Number(parsed.score) || 85)));
      setImps(Array.isArray(parsed.improvements) ? parsed.improvements.slice(0,7) : []);
      setExpl(Array.isArray(parsed.explanation)   ? parsed.explanation.slice(0,5)  : []);
      setShowResult(true);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior:"smooth", block:"start" }), 120);

    } catch (e) {
      if (e.name === "AbortError") return;
      setError("حدث خطأ في الاتصال — حاول مجدداً.");
    } finally { setLoading(false); }
  }, [input, mode, user, profile, remaining, isPro]);

  const copyText = useCallback(() => {
    safeCopy(output).then(ok => {
      if (ok) { setCopied(true); setTimeout(()=>setCopied(false),2400); }
    });
  }, [output]);

  const downloadText = useCallback(() => {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output], {type:"text/plain;charset=utf-8"}));
    const a   = Object.assign(document.createElement("a"), { href:url, download:"talqeeh.txt" });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url), 300);
  }, [output]);

  const reset = useCallback(() => {
    setInput(""); setOutput(""); setShowResult(false);
    setScore(0); setScoreAnim(0); setImps([]); setExpl([]); setError("");
  }, []);

  return (
    <div style={S.root}>
      <style>{GCSS}</style>

      {/* Orbs */}
      <div style={{ ...S.orb, top:-180, right:-140, width:620, height:620, animation:"f1 15s ease-in-out infinite alternate", background:"radial-gradient(circle,rgba(0,200,180,0.16) 0%,transparent 65%)" }}/>
      <div style={{ ...S.orb, bottom:-110, left:-90,  width:440, height:440, animation:"f2 18s ease-in-out infinite alternate", background:"radial-gradient(circle,rgba(0,110,95,0.11) 0%,transparent 65%)" }}/>
      <div style={S.grid}/>

      {/* Modals */}
      {showAuth  && <AuthModal onClose={()=>setShowAuth(false)} onSuccess={handleAuthSuccess}/>}
      {showPlans && <PlansModal isPro={isPro} onClose={()=>setShowPlans(false)} onUpgrade={handleUpgrade}/>}

      {/* ── NAV ── */}
      <nav style={S.nav}>
        <Logo size={28}/>
        <div style={{ display:"flex", gap:9, alignItems:"center" }}>
          {input.length > 4 && (
            <span style={{ display:"inline-flex", alignItems:"center", gap:5, borderRadius:50, padding:"4px 10px", fontSize:"0.67rem", border:"1px solid", background:lang==="ar"?"rgba(0,200,180,0.08)":"rgba(96,170,255,0.07)", borderColor:lang==="ar"?"rgba(0,200,180,0.28)":"rgba(96,170,255,0.28)", color:lang==="ar"?"#00c8b4":"#60aaff" }}>
              <span style={{ width:5,height:5,borderRadius:"50%",background:"currentColor" }}/>
              {lang==="ar"?"عربي 🇸🇦":"English 🇺🇸"}
            </span>
          )}
          {user
            ? <UserMenu user={user} profile={profile||{plan:"free",credits_used:_mockUsage}} onSignOut={handleSignOut} onUpgrade={()=>setShowPlans(true)}/>
            : <button onClick={()=>setShowAuth(true)} style={{ background:"linear-gradient(135deg,#011916,#013830)", border:"1px solid rgba(0,200,180,0.3)", borderRadius:50, color:"#00c8b4", fontFamily:"'Cairo',sans-serif", fontSize:"0.78rem", fontWeight:700, padding:"7px 16px", cursor:"pointer" }}>دخول / تسجيل</button>
          }
        </div>
      </nav>

      {/* ── WRAP ── */}
      <div style={S.wrap}>

        {/* Hero */}
        <div style={{ textAlign:"center", padding:"48px 0 36px", animation:"fadeUp .7s ease both" }}>
          <div style={S.badge}><span style={{ display:"inline-block",width:6,height:6,borderRadius:"50%",background:"#00c8b4",animation:"pulse 2s ease infinite" }}/> TALQEEH PRO · تلقيح</div>
          <h1 style={S.h1}>لقّح كلماتك<br/>قبل أن ترسلها</h1>
          <p style={{ color:"#446e69", fontSize:"0.96rem", lineHeight:1.95, maxWidth:520, margin:"0 auto 28px" }}>
            أداة تكتشف لغتك تلقائياً وتحوّل نصوصك إلى مُدخلات احترافية
            <br/>تستخرج من الذكاء الاصطناعي أعمق وأجود إجابة ممكنة
          </p>

          {/* Stats */}
          <div style={{ display:"inline-flex", background:"#091014", border:"1px solid rgba(0,200,180,0.1)", borderRadius:16, overflow:"hidden" }}>
            {[["5","أوضاع"],["AR/EN","كشف لغوي"],[String(remaining),"متبقية أسبوعياً"]].map(([n,l],i,a)=>(
              <div key={l} style={{ padding:"12px 22px", textAlign:"center", borderRight:i<a.length-1?"1px solid rgba(0,200,180,0.1)":"none" }}>
                <div style={{ fontSize:"1.45rem", fontWeight:800, color:"#00c8b4", fontFamily:"'Space Grotesk',sans-serif" }}>{n}</div>
                <div style={{ fontSize:"0.61rem", color:"#446e69", marginTop:3 }}>{l}</div>
              </div>
            ))}
          </div>

          {/* Banners */}
          {!isPro && user && (
            <div style={{ marginTop:16, display:"inline-flex", alignItems:"center", gap:9, background:"rgba(0,200,180,0.06)", border:"1px solid rgba(0,200,180,0.18)", borderRadius:50, padding:"8px 20px", cursor:"pointer" }} onClick={()=>setShowPlans(true)}>
              <span style={{ fontSize:"0.78rem", color:"#9fcec9" }}>ترقّ لـ</span>
              <span style={{ fontSize:"0.8rem", fontWeight:800, color:"#00c8b4" }}>تلقيح بلس 💎</span>
              <span style={{ fontSize:"0.72rem", color:"#446e69" }}>— 50 تلقيح/أسبوع بـ $4</span>
            </div>
          )}
          {!user && (
            <div style={{ marginTop:16, display:"inline-flex", alignItems:"center", gap:9, background:"rgba(0,200,180,0.05)", border:"1px solid rgba(0,200,180,0.15)", borderRadius:50, padding:"8px 20px", cursor:"pointer" }} onClick={()=>setShowAuth(true)}>
              <span style={{ fontSize:"0.78rem", color:"#9fcec9" }}>سجّل مجاناً ←</span>
              <span style={{ fontSize:"0.8rem", fontWeight:800, color:"#00c8b4" }}>10 تلقيحات أسبوعياً</span>
            </div>
          )}
          {isPro && (
            <div style={{ marginTop:16, display:"inline-flex", alignItems:"center", gap:9, background:"rgba(0,200,180,0.07)", border:"1px solid rgba(0,200,180,0.25)", borderRadius:50, padding:"8px 20px" }}>
              <span style={{ fontSize:"0.8rem", fontWeight:800, color:"#00c8b4" }}>💎 تلقيح بلس</span>
              <span style={{ fontSize:"0.72rem", color:"#446e69" }}>— {remaining} تلقيح متبقٍ هذا الأسبوع</span>
            </div>
          )}
        </div>

        {/* Input Card */}
        <div className="card-glow" style={S.card}>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:18 }}>
            <div style={S.cico}>✍️</div>
            <div>
              <div style={S.cttl}>{ar?"اكتب فكرتك أو طلبك — بأي لغة":"Write your idea or request — any language"}</div>
              <div style={S.chnt}>{ar?"سنكتشف لغتك تلقائياً ونلقّح بنفس اللغة":"Auto-detect language — enhance accordingly"}</div>
            </div>
          </div>

          <div style={{ display:"flex", gap:7, flexWrap:"wrap", marginBottom:16 }}>
            {MODES.map(m=>(
              <button key={m.id} className="mbtn" onClick={()=>setMode(m.id)} style={{ background:mode===m.id?"rgba(0,200,180,0.1)":"#0d161b", border:`1px solid ${mode===m.id?"#00c8b4":"rgba(0,200,180,0.1)"}`, borderRadius:50, color:mode===m.id?"#00c8b4":"#446e69", fontFamily:"'Cairo',sans-serif", fontSize:"0.77rem", fontWeight:700, padding:"7px 15px", cursor:"pointer", transition:"all .2s", boxShadow:mode===m.id?"0 0 12px rgba(0,200,180,0.12)":"none" }}>{m.label}</button>
            ))}
          </div>

          <div style={{ position:"relative" }}>
            <textarea className="tq-ta" rows={7} maxLength={2500}
              style={{ width:"100%", background:"#091014", border:"1px solid rgba(0,200,180,0.12)", borderRadius:14, color:"#e2f6f3", fontFamily:"'Cairo',sans-serif", fontSize:"0.98rem", lineHeight:1.9, padding:"17px 17px 44px", resize:"none", direction:"auto", caretColor:"#00c8b4", transition:"border-color .25s,box-shadow .25s" }}
              placeholder={ar?"مثال: ابي تساعدني اكتب خطة تسويقية لمطعم... أو: Help me write a business email...":"Example: Help me write a marketing plan... أو: ابي خطة عمل..."}
              value={input} onChange={e=>{ setInput(e.target.value); setError(""); }}
            />
            <div style={{ position:"absolute", bottom:12, left:14, fontSize:"0.64rem", fontFamily:"'Space Grotesk',sans-serif", color:input.length>2200?"#ffb347":"#2d4f4b" }}>{input.length}/2500</div>
          </div>

          {error && (
            <div style={{ display:"flex", alignItems:"flex-start", gap:8, background:"rgba(255,77,109,0.07)", border:"1px solid rgba(255,77,109,0.2)", borderRadius:10, padding:"10px 14px", marginTop:11, fontSize:"0.8rem", color:"#ff4d6d", lineHeight:1.7 }}>
              {error}
            </div>
          )}

          <button className="ebtn" onClick={enhance} disabled={loading||input.trim().length<4}
            style={{ width:"100%", marginTop:17, background:"linear-gradient(135deg,#011916,#012b24,#013830)", border:"1px solid rgba(0,200,180,0.22)", borderRadius:14, color:"#00c8b4", fontFamily:"'Cairo',sans-serif", fontSize:"1.05rem", fontWeight:800, padding:17, cursor:"pointer", transition:"all .28s" }}>
            <span style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:10, pointerEvents:"none" }}>
              {loading?<><span className="spinner"/>{ar?"جارٍ التلقيح...":"Enhancing..."}</>:<><span style={{fontSize:"1.1rem"}}>💉</span>{ar?"لقّح نصي الآن":"Enhance My Text Now"}</>}
            </span>
          </button>
        </div>

        {/* Results */}
        {showResult && (
          <div ref={resultRef}>
            {/* Score Card */}
            <div className="card-glow" style={{ ...S.card, animation:"fadeUp .5s ease both" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:"0.76rem", color:"#446e69", marginBottom:9, fontWeight:600 }}>{ar?"مستوى جاهزية النص للذكاء الاصطناعي":"AI Readiness Score"}</div>
                  <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                    {imps.map(imp=>(
                      <span key={imp} style={{ display:"inline-flex", alignItems:"center", gap:4, background:"rgba(0,200,180,0.07)", border:"1px solid rgba(0,200,180,0.17)", borderRadius:50, padding:"4px 10px", fontSize:"0.63rem", color:"#00c8b4" }}>✓ {IMP[imp]||imp}</span>
                    ))}
                  </div>
                </div>
                <div style={{ textAlign:"center", marginRight:14, flexShrink:0 }}>
                  <div style={{ fontSize:"2.5rem", fontWeight:900, color:"#00c8b4", lineHeight:1, fontFamily:"'Space Grotesk',sans-serif" }}>{score}<span style={{ fontSize:"1rem", color:"#446e69" }}>%</span></div>
                  <div style={{ fontSize:"0.6rem", color:"#2d4f4b", fontFamily:"'Space Grotesk',sans-serif", marginTop:2 }}>{ar?"جاهزية":"Readiness"}</div>
                </div>
              </div>
              <div style={{ height:5, background:"rgba(255,255,255,0.04)", borderRadius:6, overflow:"hidden" }}>
                <div style={{ height:"100%", borderRadius:6, background:"linear-gradient(90deg,#005a52,#00c8b4,#00e8d0)", width:scoreAnim+"%", transition:"width 1.5s cubic-bezier(.4,0,.2,1)", boxShadow:"0 0 12px rgba(0,200,180,0.5)" }}/>
              </div>
            </div>

            {/* Output Card */}
            <div className="card-glow" style={{ ...S.card, borderColor:"rgba(0,200,180,0.22)", animation:"fadeUp .5s .05s ease both" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
                <div style={S.cico}>🚀</div>
                <div>
                  <div style={S.cttl}>{ar?"النص المُلقَّح — جاهز للإرسال":"Enhanced Prompt — Ready to Use"}</div>
                  <div style={S.chnt}>{ar?"انسخه وأرسله مباشرة لأي ذكاء اصطناعي":"Copy and paste directly into any AI"}</div>
                </div>
              </div>
              <div style={{ background:"#091014", border:"1px solid rgba(0,200,180,0.1)", borderRadius:12, padding:20, fontSize:"0.97rem", lineHeight:1.95, whiteSpace:"pre-wrap", direction:"auto", color:"#e2f6f3", userSelect:"text", minHeight:80 }}>{output}</div>
              <div style={{ display:"flex", gap:9, marginTop:14, flexWrap:"wrap" }}>
                <button className="abtn" onClick={copyText} style={{ ...S.abtn, background:copied?"rgba(0,232,160,0.1)":"rgba(0,200,180,0.09)", borderColor:copied?"rgba(0,232,160,0.35)":"rgba(0,200,180,0.28)", color:copied?"#00e8a0":"#00c8b4" }}>
                  {copied?"✅":"📋"} {copied?(ar?"تم النسخ!":"Copied!"):(ar?"نسخ":"Copy")}
                </button>
                <button className="abtn" onClick={downloadText} style={S.abtn}>💾 {ar?"تنزيل":"Download"}</button>
                <button className="abtn" onClick={reset} style={S.abtn}>🔄 {ar?"نص جديد":"New"}</button>
              </div>
            </div>

            {/* Explanation */}
            {expl.length > 0 && (
              <div className="card-glow" style={{ ...S.card, animation:"fadeUp .5s .1s ease both" }}>
                <div style={{ fontSize:"0.86rem", fontWeight:800, color:"#00c8b4", marginBottom:14, display:"flex", alignItems:"center", gap:8 }}>🔬 {ar?"ماذا فعل التلقيح لنصك؟":"What improved?"}</div>
                <div style={{ height:1, background:"rgba(0,200,180,0.1)", marginBottom:14 }}/>
                {expl.map((e,i)=>(
                  <div key={i} style={{ display:"flex", gap:10, marginBottom:11 }}>
                    <div style={{ width:5, height:5, background:"#00c8b4", borderRadius:"50%", marginTop:8, flexShrink:0 }}/>
                    <div style={{ fontSize:"0.84rem", color:"#446e69", lineHeight:1.8 }}>{e}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ textAlign:"center", marginTop:50, color:"#2d4f4b", fontSize:"0.72rem" }}>
          <b style={{ color:"#00c8b4" }}>تلقيح PRO</b> · {isPro?"💎 بلس":"مجاني"} · {remaining} {ar?"متبقية أسبوعياً":"remaining this week"}
        </div>
      </div>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────
const S = {
  root:{ position:"relative", minHeight:"100vh", background:"#020406", color:"#e2f6f3", fontFamily:"'Cairo',sans-serif", direction:"rtl", overflowX:"hidden" },
  orb: { position:"fixed", borderRadius:"50%", filter:"blur(100px)", pointerEvents:"none", zIndex:0 },
  grid:{ position:"fixed", inset:0, zIndex:0, pointerEvents:"none", backgroundImage:"linear-gradient(rgba(0,200,180,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(0,200,180,0.05) 1px,transparent 1px)", backgroundSize:"52px 52px", WebkitMaskImage:"radial-gradient(ellipse 90% 80% at 50% 50%,black 20%,transparent 100%)", maskImage:"radial-gradient(ellipse 90% 80% at 50% 50%,black 20%,transparent 100%)" },
  nav: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 24px", background:"rgba(5,10,13,0.94)", backdropFilter:"blur(24px)", borderBottom:"1px solid rgba(0,200,180,0.1)", position:"sticky", top:0, zIndex:200 },
  badge:{ display:"inline-flex", alignItems:"center", gap:8, background:"rgba(0,200,180,0.07)", border:"1px solid rgba(0,200,180,0.2)", borderRadius:50, padding:"6px 20px", fontSize:"0.66rem", color:"#00c8b4", letterSpacing:"3px", textTransform:"uppercase", marginBottom:22, fontFamily:"'Space Grotesk',sans-serif" },
  h1:  { fontSize:"clamp(2.4rem,7.5vw,4.2rem)", fontWeight:900, lineHeight:1.1, marginBottom:18, background:"linear-gradient(150deg,#fff 0%,#00c8b4 50%,#005e55 100%)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", backgroundClip:"text" },
  wrap:{ maxWidth:880, margin:"0 auto", padding:"28px 20px 80px", position:"relative", zIndex:1 },
  card:{ background:"#060b0e", border:"1px solid rgba(0,200,180,0.12)", borderRadius:22, padding:26, marginBottom:16, position:"relative", overflow:"hidden" },
  cico:{ width:32, height:32, flexShrink:0, background:"rgba(0,200,180,0.07)", border:"1px solid rgba(0,200,180,0.2)", borderRadius:9, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15 },
  cttl:{ fontSize:"0.83rem", fontWeight:700, color:"#9fcec9" },
  chnt:{ fontSize:"0.68rem", color:"#446e69", marginTop:2 },
  abtn:{ flex:1, minWidth:100, background:"#0d161b", border:"1px solid rgba(0,200,180,0.1)", borderRadius:10, color:"#9fcec9", fontFamily:"'Cairo',sans-serif", fontSize:"0.79rem", fontWeight:700, padding:"10px 12px", cursor:"pointer", transition:"all .2s", display:"flex", alignItems:"center", justifyContent:"center", gap:6 },
};

const GCSS = `
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Space+Grotesk:wght@500;600;700&display=swap');
  *,*::before,*::after{margin:0;padding:0;box-sizing:border-box}
  body{background:#020406;direction:rtl;font-family:'Cairo',sans-serif}
  @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.15;transform:scale(.4)}}
  @keyframes spin{to{transform:rotate(360deg)}}
  @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
  @keyframes f1{0%{transform:translate(0,0)}100%{transform:translate(28px,20px)}}
  @keyframes f2{0%{transform:translate(0,0)}100%{transform:translate(-22px,18px)}}
  .card-glow::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent,rgba(0,200,180,0.5) 40%,rgba(0,200,180,0.5) 60%,transparent)}
  .tq-ta::placeholder{color:#2d4f4b}
  .tq-ta:focus{outline:none!important;border-color:rgba(0,200,180,0.45)!important;box-shadow:0 0 0 3px rgba(0,200,180,0.07)!important}
  .mbtn:hover{border-color:rgba(0,200,180,0.5)!important;color:#00c8b4!important;background:rgba(0,200,180,0.09)!important}
  .abtn:hover{background:rgba(0,200,180,0.1)!important;color:#00c8b4!important;border-color:rgba(0,200,180,0.35)!important}
  .ebtn:hover:not(:disabled){border-color:#00c8b4!important;box-shadow:0 0 36px rgba(0,200,180,0.22),0 6px 22px rgba(0,0,0,0.5)!important;transform:translateY(-2px)!important}
  .ebtn:disabled{opacity:0.3!important;cursor:not-allowed!important}
  .spinner{display:inline-block;width:18px;height:18px;border:2px solid rgba(0,200,180,0.2);border-top-color:#00c8b4;border-radius:50%;animation:spin .75s linear infinite;flex-shrink:0}
  ::-webkit-scrollbar{width:4px}
  ::-webkit-scrollbar-thumb{background:rgba(0,200,180,0.3);border-radius:4px}
`;
