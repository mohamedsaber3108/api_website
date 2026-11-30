"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import snapshot from "../data/catalog-snapshot.json";
import fxSnapshot from "../data/fx-snapshot.json";
import type { CatalogModel } from "../lib/catalog";
import { formatMoney, contextLabel, type Rates, type Currency } from "../lib/pricing";
import CatalogExplorer, { CatalogCard, ModelBadge } from "../components/catalog-explorer";
import { Providers, Rankings } from "../components/discovery";
import LiveTry from "../components/live-try";
import AuthPage, { type AuthMode } from "../components/auth";
import Dashboard from "../components/dashboard";
import "./intro.css";
import { pageTitle, shouldMoveFocus } from "../lib/page-title";
import { introCookie, introSeenFromCookieHeader } from "../lib/intro";
import AdminConsole from "../components/admin";
import Legal, { LEGAL_PAGES, legalTitle, type LegalPage } from "../components/legal";
import { api, type SessionInfo } from "../lib/client-api";
import TermsBanner from "../components/terms-banner";
import { UsamLogo } from "../components/usam-logo";
import { langCookie, langFromCookieHeader } from "../lib/lang";
import { useRoute } from "../lib/use-route";
import { buildUrl, parseLocation, screenFor } from "../lib/route-state";
import { fmtNum } from "../lib/format";
import { CustomerSupport, TrustCenter, UseCases } from "../components/customer-center";
import { StatusCenter } from "../components/status-center";
import { DocsSamples, ErrorCodes, OnboardingChecklist } from "../components/docs-samples";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCircle2, ChevronDown, CircleHelp, Code2, Copy, CreditCard, KeyRound, Layers3, Menu, Moon, Play, Send, SlidersHorizontal, Sparkles, Sun, X, Zap } from "lucide-react";

type Lang = "ar" | "en";
type Page = "home" | "models" | "providers" | "rankings" | "pricing" | "playground" | "docs" | "dashboard" | "use-cases" | "support" | "trust" | "status" | "admin" | "not-found" | AuthMode | LegalPage;
// Route list, URL parsing and history rules live in lib/route-state.ts (FX-01).
const AUTH_PAGES: Page[] = ["login", "register", "forgot-password", "reset-password", "verify-email"];


const FX: Rates = fxSnapshot.rates as Rates;
const featureIds = ["openai/gpt-6.1-sol", "anthropic/claude-sonnet-5.5", "google/gemini-4-argon", "deepseek/deepseek-v4.1-flash"];

const words = {
  ar: {
    nav: { home: "الرئيسية", models: "النماذج", providers: "المزوّدون", rankings: "اكتشف", pricing: "الأسعار", playground: "مساحة التجربة", docs: "التوثيق", dashboard: "لوحة التحكم", "use-cases": "حالات الاستخدام", support: "الدعم", trust: "الثقة", status: "الحالة", admin: "الإدارة", login: "تسجيل الدخول", register: "إنشاء حساب", "forgot-password": "نسيت كلمة المرور", "reset-password": "إعادة التعيين", "verify-email": "تأكيد البريد", terms: "شروط الخدمة", privacy: "الخصوصية", refund: "الاسترداد", "acceptable-use": "الاستخدام المقبول", "not-found": "الصفحة غير موجودة" },
    signIn: "ابدأ الآن", eyebrow: "واجهة واحدة، عالم كامل من الذكاء الاصطناعي", hero1: "كل نماذج الذكاء.", hero2: "في وصلة واحدة.", heroDesc: "ابنِ أسرع مع أفضل نماذج النصوص والصور والصوت والفيديو عبر API موحد. اختر ما يناسبك، راقب التكلفة، وادفع حسب استخدامك.", explore: "استكشف النماذج", api: "ابدأ بالبناء", scroll: "اكتشف المنصة", notice: "تجربة موحّدة لنماذج الذكاء الاصطناعي", noticeLink: "تعرّف على الطريقة", sources: "مصادر النماذج المتاحة عبر وصل", sourcesNote: "أسماء الشركات لأصحابها، ولا تعني شراكة أو تزكية.", sectionModels: "النموذج المناسب، في اللحظة المناسبة.", sectionModelsDesc: "استكشف مئات النماذج الفعلية، وقارن القدرات والسياق والأسعار المعلنة في كتالوج واحد.", browseAll: "عرض كل النماذج", whyEyebrow: "لماذا وصل؟", whyTitle: "كل ما تحتاجه للبناء. بدون تعقيد.", whyDesc: "طبقة واحدة واضحة بين فكرتك وأقوى نماذج العالم.", pricingEyebrow: "تسعير واضح", pricingTitle: "ادفع مقابل ما تستخدمه فقط.", pricingDesc: "قارن التكلفة، واحسب استهلاكك التقريبي، واختر العملة الأنسب لعرض السعر.", finalTitle: "فكرتك الكبيرة تبدأ بطلب واحد.", finalDesc: "استكشف النماذج، جرّب الواجهة، وجهّز منتجك القادم.", footer: "واجهة واحدة لكل ما يمكن أن تبنيه.", search: "ابحث عن نموذج أو شركة...", filters: "التصفية", all: "الكل", text: "نصوص", image: "صور", audio: "صوت", video: "فيديو", input: "الإدخال", output: "الإخراج", context: "السياق", perMillion: "/ مليون token", results: "نموذج متاح للعرض", estimated: "أسعار النماذج من كتالوج OpenRouter. التحويل للعملات تقديري للعرض؛ السعر النهائي قد يتضمن رسوم وسائط أو مسارات مختلفة وفوترة المنصة.", calculator: "حاسبة الاستخدام", monthly: "طلبات شهريًا", inputTokens: "متوسط رموز الإدخال", outputTokens: "متوسط رموز الإخراج", estimatedCost: "التكلفة الشهرية التقريبية", playgroundTitle: "جرّب الفكرة قبل كتابة الكود.", playgroundDesc: "اختر نموذجًا واكتب رسالة لتشاهد تجربة الواجهة. الردود هنا توضيحية وليست استدعاءات API حقيقية.", promptPlaceholder: "اكتب رسالتك هنا...", send: "إرسال", sample: "اقترح اسمًا لتطبيق تعليمي ذكي باللغة العربية", demoAnswer: "فكرة جميلة! إليك ثلاثة أسماء مقترحة: «مدار» لمسار تعلّم مستمر، «نبراس» لمساعد يرشد المتعلم، و«أفق» لتجربة تفتح فرصًا جديدة. يمكنك اختيار اسم يعكس شخصية منتجك.", demoLabel: "عرض توضيحي", docsTitle: "وثائق بسيطة. بداية أسرع.", docsDesc: "نفس شكل API الشائع للمحادثات، مع نقطة اتصال واحدة. المثال يوضح البنية المقترحة بعد تشغيل الخدمة.", copy: "نسخ", copied: "تم النسخ", dashboardTitle: "مساحة مطوّرك، تحت السيطرة.", dashboardDesc: "معاينة لوحة التحكم المقترحة لإدارة الرصيد والمفاتيح والاستخدام عند إطلاق الخدمة.", preview: "معاينة المنتج", balance: "الرصيد المتاح", requests: "طلبات هذا الشهر", activeKeys: "مفاتيح API", createKey: "إنشاء مفتاح", setupRequired: "يتطلب تفعيل الحساب والفوترة والربط بمزود النماذج قبل إصدار مفاتيح حقيقية.", contact: "طلب تفعيل الخدمة", faq: "أسئلة شائعة", launch: "كيف أبدأ؟", launchAns: "استكشف النماذج والأسعار التقديرية. بعد ربط مزود النماذج والدفع والفوترة، يصبح إصدار مفتاح API والبدء متاحًا.", priceQ: "هل الأسعار بالجنيه المصري نهائية؟", priceA: "التحويل للجنيه المصري للعرض فقط باستخدام سعر صرف محدث يوميًا. سعر البيع النهائي يتحدد عند تفعيل بوابة الدفع وسياسة التسعير.", routeQ: "هل الـAPI يعمل الآن؟", routeA: "هذه نسخة منتج تفاعلية لعرض التجربة. تشغيل الطلبات الحقيقية يتطلب مفاتيح مزود، نظام رصيد ودفع، وضوابط استخدام.", empty: "لا توجد نتائج مطابقة. جرّب بحثًا أو تصنيفًا آخر.", guide: "دليل البداية", signNotice: "قريبًا: حسابات المطورين والفوترة", theme: "المظهر", language: "اللغة", currency: "العملة" },
  en: {
    nav: { home: "Home", models: "Models", providers: "Providers", rankings: "Discover", pricing: "Pricing", playground: "Playground", docs: "Docs", dashboard: "Dashboard", "use-cases": "Use cases", support: "Support", trust: "Trust", status: "Status", admin: "Admin", login: "Sign in", register: "Sign up", "forgot-password": "Forgot password", "reset-password": "Reset password", "verify-email": "Verify email", terms: "Terms", privacy: "Privacy", refund: "Refunds", "acceptable-use": "Acceptable use", "not-found": "Page not found" },
    signIn: "Get started", eyebrow: "One interface. An entire AI universe.", hero1: "Every AI model.", hero2: "One connection.", heroDesc: "Build faster with leading text, image, audio, and video models through a unified API. Choose the right fit, understand the cost, and pay for what you use.", explore: "Explore models", api: "Start building", scroll: "Discover the platform", notice: "A unified experience for leading AI models", noticeLink: "See how it works", sources: "Model sources available through Wasl", sourcesNote: "Company names belong to their owners. This does not imply a partnership or endorsement.", sectionModels: "The right model, at the right moment.", sectionModelsDesc: "Explore hundreds of real catalog models and compare capabilities, context, and published rates in one place.", browseAll: "Browse all models", whyEyebrow: "Why Wasl", whyTitle: "Everything you need to build. Nothing in your way.", whyDesc: "One clear layer between your idea and the world's leading AI models.", pricingEyebrow: "Clear pricing", pricingTitle: "Only pay for what you use.", pricingDesc: "Compare costs, estimate your usage, and display pricing in the currency that works for you.", finalTitle: "Your next big idea starts with one call.", finalDesc: "Explore models, try the interface, and get ready to build.", footer: "One interface for everything you can build.", search: "Search models or providers...", filters: "Filters", all: "All", text: "Text", image: "Image", audio: "Audio", video: "Video", input: "Input", output: "Output", context: "Context", perMillion: "/ 1M tokens", results: "models in this preview", estimated: "Model rates come from the OpenRouter catalog. Currency conversion is display-only; final charges may include modality, routing, and platform fees.", calculator: "Usage calculator", monthly: "Requests per month", inputTokens: "Average input tokens", outputTokens: "Average output tokens", estimatedCost: "Estimated monthly cost", playgroundTitle: "Test the idea before writing code.", playgroundDesc: "Choose a model and write a message to preview the interface. Responses here are examples, not live API calls.", promptPlaceholder: "Write your message...", send: "Send", sample: "Suggest a name for an Arabic AI learning app", demoAnswer: "Great idea! Here are three directions: ‘Madar’ for a continuous learning journey, ‘Nebras’ for a guiding companion, and ‘Ofoq’ for an experience that opens new horizons. Pick the name that matches your product's personality.", demoLabel: "Interactive preview", docsTitle: "Simple docs. Faster starts.", docsDesc: "A familiar chat API shape with one endpoint. This sample illustrates the intended structure once the service is live.", copy: "Copy", copied: "Copied", dashboardTitle: "Your developer space, in control.", dashboardDesc: "A preview of the planned dashboard for credits, API keys, and usage once the service launches.", preview: "Product preview", balance: "Available balance", requests: "Requests this month", activeKeys: "API keys", createKey: "Create key", setupRequired: "Account, billing, and provider integration must be activated before real keys can be issued.", contact: "Request activation", faq: "Frequently asked questions", launch: "How do I get started?", launchAns: "Explore models and estimated costs. Key issuance and live requests become available after provider, payment, and billing integration.", priceQ: "Are local currency prices final?", priceA: "EGP conversions are display estimates using daily exchange rates. Final checkout pricing depends on the payment and billing configuration.", routeQ: "Is the API live now?", routeA: "This is an interactive product preview. Real requests require a provider key, credit and payment system, and usage controls.", empty: "No matching models. Try another search or filter.", guide: "Quickstart", signNotice: "Developer accounts and billing coming soon", theme: "Theme", language: "Language", currency: "Currency" },
};

function scrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function IconLogo({ small = false }: { small?: boolean }) {
  return <span className={`logo-symbol ${small ? "logo-small" : ""}`} aria-hidden="true"><i /><i /><i /><b /></span>;
}

export default function WaslApp({ initialLang = "ar" }: { initialLang?: Lang }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [currency, setCurrency] = useState<Currency>("USD");
  const { screen, navigate, close } = useRoute();
  const page = screen.page as Page;
  const heroRef = useRef<HTMLElement>(null);
  // FX-07: the hero intro plays once per browser session (intro.css). Any click, key, wheel or touch ends it. The session
  // cookie tells the server, so a reload starts with the finished hero (layout.tsx sets data-intro on html). The layout
  // effect covers a return to home inside the app without a flash. Dev StrictMode runs effects twice, so there the second
  // run already sees the cookie and the intro ends at once; production runs it once.
  useLayoutEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const end = () => { el.dataset.intro = "done"; };
    const seen = introSeenFromCookieHeader(document.cookie);
    document.cookie = introCookie(location.protocol === "https:");
    if (seen) { end(); return; }
    const kinds = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    for (const k of kinds) window.addEventListener(k, end, { once: true, passive: true });
    return () => { for (const k of kinds) window.removeEventListener(k, end); };
  }, [page]);
  const path = buildUrl(screen);
  const [menu, setMenu] = useState(false);
  const [providerPreset, setProviderPreset] = useState<string | undefined>(undefined);
  const [catalog, setCatalog] = useState<CatalogModel[]>(snapshot.models as CatalogModel[]);
  const [catalogUpdated, setCatalogUpdated] = useState(snapshot.updatedAt);
  const [catalogLive, setCatalogLive] = useState(false);
  const [rates, setRates] = useState<Rates>(FX);
  const [fxUpdated, setFxUpdated] = useState(fxSnapshot.updatedAt);
  const [fxLive, setFxLive] = useState(false);
  const [selected, setSelected] = useState<CatalogModel>((snapshot.models as CatalogModel[]).find(m=>m.id==='openai/gpt-6.1-sol') || (snapshot.models as CatalogModel[])[0]);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState(false);
  const [copied, setCopied] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const [requests, setRequests] = useState(100000);
  const [tokensIn, setTokensIn] = useState(500);
  const [tokensOut, setTokensOut] = useState(250);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const refreshSession = () => api<SessionInfo>("/api/auth/session")
    .then(setSession)
    .catch(() => setSession({ user: null, features: { inference: false, billing: false, email: false } }));
  useEffect(() => { refreshSession(); }, []);
  const signedIn = !!session?.user;
  // Keep browser favourites and account favourites in sync once signed in.
  useEffect(() => {
    if (!signedIn) return;
    let server = new Set<string>();
    const readLocal = (): string[] => { try { return JSON.parse(localStorage.getItem("wasl-favorites") || "[]"); } catch { return []; } };
    let syncing = false;
    api<{ models: string[] }>("/api/account/saved", { method: "PUT", body: { models: readLocal().slice(0, 200) } }).then(r => {
      server = new Set(r.models);
      syncing = true;
      localStorage.setItem("wasl-favorites", JSON.stringify(r.models));
      window.dispatchEvent(new Event("wasl-favorites-changed"));
      syncing = false;
    }).catch(() => {});
    const onChange = () => {
      if (syncing) return;
      const local = new Set(readLocal());
      const added = [...local].filter(m => !server.has(m));
      const removed = [...server].filter(m => !local.has(m));
      server = local;
      if (added.length) api("/api/account/saved", { method: "PUT", body: { models: added } }).catch(() => {});
      removed.forEach(modelId => api("/api/account/saved", { method: "DELETE", body: { modelId } }).catch(() => {}));
    };
    window.addEventListener("wasl-favorites-changed", onChange);
    return () => window.removeEventListener("wasl-favorites-changed", onChange);
  }, [signedIn]);
  // The docs page only renders after client-side navigation, so reading location here cannot cause a hydration mismatch.
  const apiOrigin = typeof window === "undefined" ? "https://YOUR_API_DOMAIN" : window.location.origin;

  const t = words[lang];
  const isAr = lang === "ar";
  // FX-02: a title per screen (also on a language change), and focus moves to the new page heading only when the screen
  // itself changed (not on the first load, not on a language switch), so keyboard and screen-reader users land on the new content.
  useEffect(() => {
    const label = page === "home" ? null : (LEGAL_PAGES as string[]).includes(page) ? legalTitle(page as LegalPage, lang) : page === "not-found" ? (isAr ? "الصفحة غير موجودة" : "Page not found") : ((t.nav as Record<string, string>)[page] ?? null);
    document.title = pageTitle(label);
  }, [page, lang, isAr, t]);
  const prevPage = useRef<string | null>(null);
  useEffect(() => {
    const move = shouldMoveFocus(prevPage.current, page);
    prevPage.current = page;
    if (!move) return;
    const target = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("main");
    if (target) { if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
  }, [page]);
  const skipToMain = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const m = document.querySelector<HTMLElement>("main");
    if (m) { if (!m.hasAttribute("tabindex")) m.setAttribute("tabindex", "-1"); m.focus(); }
  };
  const models = catalog;
  const featuredModels = featureIds.map(id=>models.find(m=>m.id===id)).filter((m): m is CatalogModel=>!!m);
  const priceModels = models.filter(m=>m.outputModalities.includes('text') && m.input!==null && m.output!==null && !m.id.includes(':batch')).slice(0,100);
  const playModels = models.filter(m=>m.outputModalities.includes('text') && !m.id.includes(':batch')).slice(0,100);
  const estimate = selected.input===null || selected.output===null ? null : requests * (tokensIn * selected.input + tokensOut * selected.output) / 1000000;
  const formatPrice = (n:number|null,c:Currency=currency)=>formatMoney(n,c,rates,lang);
  useEffect(()=>{
    Promise.allSettled([
      fetch('/api/catalog').then(r=>r.ok?r.json():Promise.reject(r.status)),
      fetch('/api/fx').then(r=>r.ok?r.json():Promise.reject(r.status)),
    ]).then(([c,f])=>{
      if(c.status==='fulfilled'){const value=c.value as {models:CatalogModel[];updatedAt:string;live:boolean}; if(Array.isArray(value.models) && value.models.length>=100){setCatalog(value.models);setCatalogUpdated(value.updatedAt);setCatalogLive(!!value.live)}}
      if(f.status==='fulfilled'){const value=f.value as {rates:Rates;updatedAt:string;live:boolean}; if(value.rates?.EGP){setRates(value.rates);setFxUpdated(value.updatedAt);setFxLive(!!value.live)}}
    });
  },[]);

  useEffect(() => {
    const savedTheme = localStorage.getItem("wasl-theme");
    const savedLang = localStorage.getItem("wasl-lang");
    const savedCurrency = localStorage.getItem("wasl-currency");
    // Preferences live in localStorage, which the server cannot read, so they are applied after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedTheme === "dark") setTheme("dark");
    // The cookie (read by the server for first paint) wins; localStorage only fills in for visitors who have no cookie yet.
    if (savedLang === "en" && langFromCookieHeader(document.cookie) === null) setLang("en");
    if (savedCurrency && savedCurrency in FX) setCurrency(savedCurrency as Currency);
  }, []);
  useEffect(() => { document.documentElement.setAttribute("dir", isAr ? "rtl" : "ltr"); document.documentElement.setAttribute("lang", lang); localStorage.setItem("wasl-lang", lang); document.cookie = langCookie(lang, location.protocol === "https:"); }, [lang, isAr]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("wasl-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("wasl-currency", currency); }, [currency]);

  // A model id in the URL (/playground?model=...) selects that model, so Back and a reload restore it.
  const urlModel = screen.params.model;
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { const m = urlModel ? catalog.find(x => x.id === urlModel) : undefined; if (m) setSelected(m); }, [urlModel, catalog]);
  function goAdmin(to: string, replace = false) { navigate(to, { replace }); }
  function go(p: Page) { navigate(screenFor(p)); setMenu(false); window.scrollTo({ top: 0, behavior: scrollBehavior() }); }
  function openDetail(id: string | null) {
    if (id) { navigate(screenFor("models", null, { model: id })); return; }
    const cur = parseLocation(window.location); // an action button may already have left the page: then there is nothing to close
    if (cur.page === "models" && cur.params.model) close(screenFor("models"));
  }
  function goProvider(slug:string){setProviderPreset(slug);go("models");}
  function showModel(m: CatalogModel) { setSelected(m); setMenu(false); navigate(screenFor("playground", null, { model: m.id })); window.scrollTo({ top: 0, behavior: scrollBehavior() }); }
  function copy(text: string) { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }
  const code = `curl ${apiOrigin}/api/v1/chat/completions \\\n  -H "Authorization: Bearer wasl_xxx" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "${selected.id}",\n    "messages": [{"role": "user", "content": "Hello, world!"}]\n  }'`;

  function ModelCard({m}:{m:CatalogModel}) { return <CatalogCard m={m} lang={lang} currency={currency} rates={rates} onOpen={()=>showModel(m)}/>; }

  return <div className="site-shell"><a href="#main" className="skip-link" onClick={skipToMain}>{isAr ? "تخطَّ إلى المحتوى" : "Skip to content"}</a>
    {session?.user && session.termsUpdateRequired && <TermsBanner lang={lang} never={!!session.termsNeverAccepted} version={session.currentTermsVersion ?? ""} onReview={() => go("terms")} onAccepted={refreshSession} />}<div className="announcement"><span className="announcement-pulse" />{t.notice}<button onClick={() => go("docs")}>{t.noticeLink} <ArrowUpRight size={13} /></button></div>
    <header className="site-header"><div className="nav-inner">
      <button className="brand" onClick={() => go("home")} aria-label={isAr ? "وصل، الصفحة الرئيسية" : "Wasl AI home"}><UsamLogo variant="nav" height={30} /><IconLogo /><span>wasl<span className="brand-dot">.</span><small>AI</small></span></button>
      <nav className="desktop-nav" aria-label={isAr ? "التنقل الرئيسي" : "Primary navigation"}>{(["models", "providers", "rankings", "pricing", "playground", "docs"] as Page[]).map(p => <button key={p} className={page === p ? "active" : ""} aria-current={page === p ? "page" : undefined} onClick={() => go(p)}>{t.nav[p]}</button>)}</nav>
      <div className="header-actions"><button className="icon-control theme-button" title={t.theme} aria-label={t.theme} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
        <button className="language-button" lang={isAr ? "en" : "ar"} title={t.language} onClick={() => setLang(isAr ? "en" : "ar")}>{isAr ? "EN" : "عربي"}</button>
        <div className="select-wrap"><select aria-label={t.currency} value={currency} onChange={e => setCurrency(e.target.value as Currency)}>{Object.keys(FX).map(c => <option key={c}>{c}</option>)}</select><ChevronDown size={12} /></div>
        {!signedIn && <button className="language-button" onClick={() => go("login")}>{t.nav.login}</button>}
        <button className="header-cta" onClick={() => go(signedIn ? "dashboard" : "register")}>{signedIn ? t.nav.dashboard : t.signIn} <ArrowUpRight size={16} /></button><button className="icon-control mobile-menu-button" aria-label={isAr ? "القائمة" : "Menu"} aria-expanded={menu} aria-controls="mobile-nav" onClick={() => setMenu(!menu)}>{menu ? <X size={22} /> : <Menu size={22} />}</button></div>
    </div>{menu && <nav id="mobile-nav" className="mobile-nav" aria-label={isAr ? "القائمة الرئيسية" : "Main menu"}>{(["home", "models", "providers", "rankings", "pricing", "playground", "docs", "dashboard"] as Page[]).map(p => <button key={p} aria-current={page === p ? "page" : undefined} onClick={() => go(p)}>{t.nav[p]} <ArrowUpRight size={16} /></button>)}<button type="button" className="mobile-theme" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? (isAr ? "الوضع الداكن" : "Dark mode") : (isAr ? "الوضع الفاتح" : "Light mode")} {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}</button></nav>}</header>

    {page === "home" && <main id="main">
      <section className="hero" ref={heroRef}><div className="hero-backdrop" aria-hidden="true"><div className="backdrop-grid" /><div className="backdrop-glow" /><div className="backdrop-grain" /></div><div className="hero-grid"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" />{t.eyebrow}</div><h1>{t.hero1}<br /><span>{t.hero2}</span></h1><p>{t.heroDesc}</p><div className="hero-actions"><button className="button-primary" onClick={() => go("models")}>{t.explore}<span className="button-arrow">{isAr ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}</span></button><button className="button-text" onClick={() => go("docs")}>{t.api} <ArrowUpRight size={17} /></button></div><div className="hero-proof"><span className="proof-icon"><Check size={14} /></span>{isAr ? "API موحد" : "Unified API"}<i />{isAr ? "تسعير حسب الاستخدام" : "Usage-based pricing"}<i />{isAr ? "نماذج متعددة" : "Multiple models"}</div></div>
      <div className="hero-art" aria-label={isAr ? "معاينة واجهة API" : "API interface preview"}><div className="orbit orbit-1" /><div className="orbit orbit-2" /><div className="orbit orbit-3" /><div className="float-chip chip-a"><span className="chip-symbol" style={{ color: "#c97659" }}>✳</span> <span lang="en">Claude</span> <span className="chip-check"><Check size={11} /></span></div><div className="float-chip chip-b"><span className="chip-symbol" style={{ color: "#4874de" }}>✦</span> <span lang="en">Gemini</span> <span className="chip-check"><Check size={11} /></span></div><div className="float-chip chip-c"><span className="chip-symbol">◎</span> <span lang="en">GPT</span> <span className="chip-check"><Check size={11} /></span></div>
        <div className="console-card"><div className="console-head"><span className="console-led" /><span>api.wasl.ai</span><span className="console-status"><span /> <span lang="en">PREVIEW</span></span></div><div className="console-body"><div className="console-comment">{"// "}{isAr ? "نموذج واحد أم عشرات؟ نفس الواجهة." : "One model or many. Same interface."}</div><div><span className="code-purple">const</span> response = <span className="code-purple">await</span> wasl.chat.create({"{"}</div><div className="code-indent">model: <span className="code-green">&quot;openai/gpt-4.1&quot;</span>,</div><div className="code-indent">messages: [<span className="code-green">&quot;Build something amazing&quot;</span>]</div><div>{"}"});</div><div className="code-space" /><div className="console-result"><span>↳</span> {isAr ? "مرحبًا، لنبدأ البناء." : "Hello, let's build."}<span className="typing-cursor" /></div></div><div className="console-foot"><span><span className="foot-dot" /> {isAr ? "عرض توضيحي" : "Illustration"}</span><span>WASL UI <Zap size={12} /></span></div></div><div className="art-star star-one">✳</div><div className="art-star star-two">✦</div></div></div><div className="hero-bottom"><span aria-hidden="true">01 / 04</span><span>{t.scroll} <ArrowRight size={15} /></span><span aria-hidden="true" lang="en">SCROLL TO EXPLORE ↓</span></div></section>
      <section className="brand-strip"><div className="strip-inner"><span>{t.sources}<small style={{ display: "block" }}>{t.sourcesNote}</small></span><div className="strip-logos" lang="en"><b><span>◎</span> OpenAI</b><b><span>✳</span> Anthropic</b><b><span>✦</span> Google</b><b><span>◈</span> DeepSeek</b><b><span>∞</span> Meta</b></div></div></section>
      <section className="section models-feature"><div className="section-top"><div><span className="section-kicker">01 / {isAr ? "الكتالوج" : "THE CATALOG"}</span><h2>{t.sectionModels}</h2><p>{t.sectionModelsDesc}</p></div><button className="pill-link" onClick={() => go("models")}>{t.browseAll} <ArrowUpRight size={17} /></button></div><div className="featured-grid">{featuredModels.map(m => <ModelCard key={m.id} m={m} />)}</div><div className="catalog-tail"><span><Sparkles size={16} /> {isAr ? "نصوص · صور · صوت · فيديو" : "Text · Image · Audio · Video"}</span><button onClick={() => go("models")}>{t.browseAll} {isAr ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}</button></div></section>
      <section className="feature-section"><div className="section feature-wrap"><div className="feature-intro"><span className="section-kicker">02 / {t.whyEyebrow}</span><h2>{t.whyTitle}</h2><p>{t.whyDesc}</p></div><div className="feature-grid"><div className="feature-card feature-main"><div className="feature-icon"><Layers3 size={24} /></div><div className="feature-graphic"><div className="path path-1" /><div className="path path-2" /><div className="path path-3" /><span className="node-main"><IconLogo small /></span><span className="node n1">◎</span><span className="node n2">✳</span><span className="node n3">✦</span></div><div><span className="mini-index">01 / UNIFIED</span><h3>{isAr ? "وصلة واحدة. اختيارات بلا حدود." : "One connection. Endless choice."}</h3><p>{isAr ? "غيّر النموذج من قيمة واحدة دون إعادة بناء منتجك." : "Switch models by changing one value, without rebuilding your product."}</p></div></div><div className="feature-card"><div className="feature-icon light"><SlidersHorizontal size={23} /></div><span className="mini-index">02 / CONTROL</span><h3>{isAr ? "تحكّم كامل في التكلفة" : "Stay in control of costs"}</h3><p>{isAr ? "مقارنة واضحة وحاسبة للاستخدام قبل قرارك." : "Clear comparisons and usage estimates before you commit."}</p><div className="feature-mini-chart"><span /><span /><span /><span /><span /><span /><span /></div></div><div className="feature-card"><div className="feature-icon light"><Code2 size={24} /></div><span className="mini-index">03 / DEVELOPER FIRST</span><h3>{isAr ? "من الفكرة للكود بسرعة" : "From idea to code, faster"}</h3><p>{isAr ? "أمثلة قابلة للنسخ وتجربة واضحة للمطورين." : "Copy-ready examples and a developer-friendly experience."}</p><div className="feature-code"><span>POST</span> /v1/chat/completions <Check size={15} /></div></div></div></div></section>
      <section className="section pricing-home"><div><span className="section-kicker">03 / {t.pricingEyebrow}</span><h2>{t.pricingTitle}</h2><p>{t.pricingDesc}</p><button className="button-primary" onClick={() => go("pricing")}>{t.nav.pricing} <span className="button-arrow"><ArrowUpRight size={18} /></span></button></div><div className="pricing-window"><div className="window-head"><span>WASL / PRICING</span><span><span className="tiny-dot" /> {currency}</span></div><div className="window-model"><span className="provider-icon">◎</span><div><b>GPT-4.1</b><small>OpenAI</small></div><span className="active-pill">ACTIVE</span></div><div className="window-row"><span>{t.input}<small>{t.perMillion}</small></span><strong>{formatPrice(models.find(m=>m.id==="openai/gpt-4.1")?.input ?? null, currency)}</strong></div><div className="window-row"><span>{t.output}<small>{t.perMillion}</small></span><strong>{formatPrice(models.find(m=>m.id==="openai/gpt-4.1")?.output ?? null, currency)}</strong></div><div className="window-bottom"><CreditCard size={17} /> {isAr ? "ادفع حسب الاستخدام" : "Pay as you go"}<span>↗</span></div></div></section>
      <section className="cta-section"><div className="hero-backdrop" aria-hidden="true"><div className="backdrop-grid" /><div className="backdrop-glow" /><div className="backdrop-grain" /></div><div className="cta-orb" /><div className="section cta-content"><span className="cta-kicker"><span /> WASL AI / GET STARTED</span><h2>{t.finalTitle}</h2><p>{t.finalDesc}</p><div><button className="button-white" onClick={() => go("models")}>{t.explore} <ArrowUpRight size={18} /></button><button className="button-outline" onClick={() => go("docs")}>{t.guide} <BookOpen size={17} /></button></div></div></section>
    </main>}

    {page === "models" && <main id="main" className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / MODEL LIBRARY</span><h1>{isAr ? "كل الإمكانيات. مكان واحد." : "Every possibility. One place."}</h1><p>{t.sectionModelsDesc}</p><div className="page-heading-art">✳</div></section><section className="section explorer"><CatalogExplorer models={models} initialProvider={providerPreset} currency={currency} rates={rates} lang={lang} updatedAt={catalogUpdated} live={catalogLive} onTry={showModel} onPrice={m=>{setSelected(m);go('pricing')}} detailId={page==="models"?screen.params.model??null:null} onDetail={openDetail}/><div className="fx-source">{isAr?'تحويل العملات للعرض فقط، آخر تحديث:':'Currency display only, updated:'} {new Date(fxUpdated).toLocaleString(isAr?'ar-EG':'en-US',{dateStyle:'medium'})} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a></div></section></main>}

    {page === "providers" && <main id="main" className="inner-page"><Providers models={models} currency={currency} rates={rates} lang={lang} onProvider={goProvider}/></main>}

    {page === "rankings" && <main id="main" className="inner-page"><Rankings models={models} currency={currency} rates={rates} lang={lang} onModel={showModel}/></main>}

    {page === "pricing" && <main id="main" className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / PRICING</span><h1>{t.pricingTitle}</h1><p>{t.pricingDesc}</p><div className="page-heading-art">$</div></section><section className="section pricing-page"><div className="pricing-summary"><div><span className="section-kicker">01 / {t.pricingEyebrow}</span><h2>{isAr ? "بدون اشتراك إجباري.\nأنت تقرر الحجم." : "No forced subscription.\nScale on your terms."}</h2></div><div className="pricing-summary-card"><CheckCircle2 size={21} /><span>{isAr ? "سعر منفصل للإدخال والإخراج" : "Separate input and output rates"}</span></div><div className="pricing-summary-card"><CheckCircle2 size={21} /><span>{isAr ? "عرض الأسعار بخمس عملات" : "Display prices in five currencies"}</span></div><div className="pricing-summary-card"><CheckCircle2 size={21} /><span>{isAr ? "حاسبة استهلاك مباشرة" : "Interactive usage calculator"}</span></div></div><div className="calculator"><div className="calc-title"><div><span className="section-kicker">02 / ESTIMATOR</span><h2>{t.calculator}</h2></div><span className="calc-decoration">↗</span></div><div className="calc-fields"><label>{isAr ? "اختر النموذج" : "Select model"}<select value={selected.id} onChange={e => setSelected(models.find(m => m.id === e.target.value) || selected)}>{priceModels.map(m => <option key={m.id} value={m.id}>{m.name} — {m.company}</option>)}</select></label><label>{t.currency}<select value={currency} onChange={e => setCurrency(e.target.value as Currency)}>{Object.keys(FX).map(c => <option key={c}>{c}</option>)}</select></label><label>{t.monthly}<input type="number" min="0" value={requests} onChange={e => setRequests(Math.max(0, Number(e.target.value)))} /></label><label>{t.inputTokens}<input type="number" min="0" value={tokensIn} onChange={e => setTokensIn(Math.max(0, Number(e.target.value)))} /></label><label>{t.outputTokens}<input type="number" min="0" value={tokensOut} onChange={e => setTokensOut(Math.max(0, Number(e.target.value)))} /></label></div><div className="calc-result"><div><small>{t.estimatedCost}</small><strong>{formatPrice(estimate, currency)}</strong><span>{selected.name} · {fmtNum(requests, lang)} {isAr ? "طلب" : "requests"}</span></div><span className="result-spark">✳</span></div></div><p className="estimate-note"><CircleHelp size={15} />{t.estimated}</p><p className="fx-source">{isAr?"سعر الصرف للعرض فقط":"Display exchange rates only"} · {new Date(fxUpdated).toLocaleDateString(isAr?"ar-EG":"en-US")} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a></p><div className="pricing-table"><div className="table-head"><span>{isAr ? "النموذج" : "Model"}</span><span>{t.input}</span><span>{t.output}</span><span>{t.context}</span></div>{priceModels.slice(0,18).map(m => <button key={m.id} className="table-row" onClick={() => showModel(m)}><span><ModelBadge provider={m.company} /><b>{m.name}<small>{m.company}</small></b></span><span>{formatPrice(m.input, currency)}</span><span>{formatPrice(m.output, currency)}</span><span>{contextLabel(m.context)}</span></button>)}</div></section></main>}

    {page === "playground" && <main id="main" className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / PLAYGROUND</span><h1>{t.playgroundTitle}</h1><p>{t.playgroundDesc}</p><div className="page-heading-art">✦</div></section><section className="section playground-layout"><aside className="play-side"><span className="section-kicker">CONFIGURATION</span><label>{isAr ? "النموذج" : "Model"}<select value={selected.id} onChange={e => { setSelected(models.find(m => m.id === e.target.value) || selected); setResponse(false); }}>{playModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><div className="play-detail"><span>{t.context}</span><b>{contextLabel(selected.context)} tokens</b></div><div className="play-detail"><span>{t.input}</span><b>{formatPrice(selected.input, currency)} {t.perMillion}</b></div><div className="play-detail"><span>{t.output}</span><b>{formatPrice(selected.output, currency)} {t.perMillion}</b></div><div className="play-side-note"><Sparkles size={18} /><p>{t.playgroundDesc}</p></div></aside><div className="chat-pane"><div className="chat-head"><ModelBadge provider={selected.company} /><div><strong>{selected.name}</strong><small>{selected.company} / {t.demoLabel}</small></div><span className="chat-live"><span /> <span lang="en">PREVIEW</span></span></div><div className="chat-messages"><div className="chat-welcome"><IconLogo /><h3>{isAr ? "ماذا سنبني اليوم؟" : "What will we build today?"}</h3><p>{t.playgroundDesc}</p><button onClick={() => setPrompt(t.sample)}>{t.sample} <ArrowUpRight size={15} /></button></div><p className="visually-hidden" role="status">{response ? t.demoAnswer : ""}</p>{response && <div className="chat-conversation"><div className="user-bubble">{prompt || t.sample}</div><div className="assistant-bubble"><ModelBadge provider={selected.company} /><p>{t.demoAnswer}</p></div></div>}</div><form className="chat-input" onSubmit={e => { e.preventDefault(); if (prompt.trim()) setResponse(true); }}><textarea aria-label={t.promptPlaceholder} aria-describedby="chat-hint" placeholder={t.promptPlaceholder} value={prompt} onChange={e => { setPrompt(e.target.value); if (response) setResponse(false); }} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (prompt.trim()) setResponse(true); } }} /><small id="chat-hint" className="chat-hint">{isAr ? <><bdi>Enter</bdi> للإرسال، <bdi>Shift+Enter</bdi> لسطر جديد</> : "Enter to send, Shift+Enter for a new line"}</small><div><span><span className="chat-demo-dot" /> {t.demoLabel}</span><button disabled={!prompt.trim()} type="submit">{t.send} <Send size={16} /></button></div></form></div></section><LiveTry lang={lang} models={models} selected={selected} session={session} onSignIn={() => go("login")}/></main>}

    {page === "docs" && <main id="main" className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / DEVELOPERS</span><h1>{t.docsTitle}</h1><p>{t.docsDesc}</p><div className="page-heading-art">{`</>`}</div></section><section className="section docs-layout"><aside className="docs-sidebar"><span>GET STARTED</span><button className="doc-active"><Zap size={16} /> {t.guide}</button><button onClick={() => go("models")}><Layers3 size={16} /> {t.nav.models}</button><button onClick={() => go("pricing")}><CreditCard size={16} /> {t.nav.pricing}</button><span>DEVELOPERS</span><button onClick={() => go("playground")}><Play size={16} /> {t.nav.playground}</button></aside><article className="docs-content"><span className="section-kicker">01 / QUICKSTART</span><h2>{isAr ? "خطوات الربط" : "Integration guide"}</h2><p>{isAr ? "كتالوج القراءة وحاسبة التكلفة يعملان الآن. المثال التالي يوضح شكل طلب المحادثة بعد تفعيل المزوّد والفوترة وإصدار المفاتيح." : "The read-only catalog and estimator work now. The following chat example shows the planned request shape after provider, billing, and key issuance are enabled."}</p><div className="docs-callout"><CircleHelp size={20} /><span>{t.setupRequired}</span></div><div className="docs-live"><div className="docs-live-head"><span className="live-dot"/><strong>{isAr?'واجهة الكتالوج متاحة الآن':'Catalog API available now'}</strong><span>READ ONLY</span></div><p>{isAr?'استخدم هذه المسارات لعرض النماذج والأسعار وتقدير تكلفة الطلبات. تعيد بيانات من الكتالوج الحالي أو آخر نسخة محفوظة عند تعذر تحديث المصدر.':'Use these endpoints to browse model rates and estimate request costs. They return the current catalog or the most recent cached snapshot when the source is unavailable.'}</p><div className="endpoint-list"><a href="/api/v1/models?limit=20" target="_blank" rel="noopener noreferrer"><b>GET</b><code dir="ltr">/api/v1/models?limit=20</code><ArrowUpRight size={15}/></a><a href="/api/v1/models/anthropic/claude-sonnet-5.5" target="_blank" rel="noopener noreferrer"><b>GET</b><code dir="ltr">/api/v1/models/anthropic/claude-sonnet-5.5</code><ArrowUpRight size={15}/></a><a href="/api/v1/pricing/estimate?model=openai%2Fgpt-6.1-sol&input_tokens=500&output_tokens=250&requests=1000&currency=EGP" target="_blank" rel="noopener noreferrer"><b>GET</b><code dir="ltr">/api/v1/pricing/estimate?...&currency=EGP</code><ArrowUpRight size={15}/></a><a href="/api/v1/health" target="_blank" rel="noopener noreferrer"><b>GET</b><code dir="ltr">/api/v1/health</code><ArrowUpRight size={15}/></a></div></div><div className="docs-live"><div className="docs-live-head"><span className="live-dot"/><strong>{isAr?'تجربة حقيقية بمفتاحك الخاص':'Live test with your own key'}</strong><span>BYOK</span></div><p>{isAr?'تقدر تجرب طلبًا حقيقيًا من مساحة التجربة باستخدام مفتاح OpenRouter الخاص بك. سيُخصم الاستخدام من حسابك هناك، والمفتاح لا يُحفظ في وصل. هذا مسار تجربة فقط؛ مفاتيح وصل المدفوعة لم تُفعّل.':'You can run a real request from the Playground using your own OpenRouter API key. Usage is billed to that account. Wasl does not store the key. This is a test route; paid Wasl keys are not active.'}</p><button className="pill-link" onClick={()=>go("playground")}>{isAr?'افتح مساحة التجربة':'Open Playground'} <ArrowUpRight size={16}/></button></div><div className="docs-live"><strong>{isAr?'مرجع التجربة وحدودها':'Live test reference and limits'}</strong><p><code dir="ltr">POST /api/v1/try</code> · <code dir="ltr">Authorization: Bearer sk-or-…</code> · <code dir="ltr">{'{"model":"openai/…","prompt":"Hello"}'}</code></p><p>{isAr?'نص فقط، حتى ٤٠٠٠ حرف، وإخراج أقصاه ٥١٢ token، ومهلة ٤٥ ثانية. أخطاء ٤٠٠ للمدخلات، ٤٠١ للمفتاح، ٤٢٩ أو غيرها من المزوّد، و٥٠٢ للاتصال أو المهلة. الرد يتضمن النص والاستهلاك الذي يرجعه المزوّد.':'Text only, up to 4,000 prompt characters, 512 output tokens, and a 45-second timeout. Errors include 400 for input, 401 for key, provider 429 or other errors, and 502 for connectivity/timeouts. Responses include text and provider-reported usage.'}</p></div><div className="docs-live"><div className="docs-live-head"><span className="live-dot"/><strong>{isAr?'واجهة الاستدلال المدفوعة':'Paid inference API'}</strong><span>{session?.features.inference ? 'LIVE' : 'NOT ACTIVATED'}</span></div><p>{isAr?'متوافقة مع صيغة OpenAI للمحادثات، تدعم البث (stream) وتُخصم من رصيدك. أنشئ مفتاحًا من لوحة التحكم.':'OpenAI-compatible chat completions with streaming, billed to your credit balance. Create a key in the dashboard.'}</p><div className="endpoint-list"><button type="button" onClick={()=>go("dashboard")}><b>POST</b><code dir="ltr">/api/v1/chat/completions</code><ArrowUpRight size={15}/></button><a href="/api/v1/status" target="_blank" rel="noopener noreferrer"><b>GET</b><code dir="ltr">/api/v1/status</code><ArrowUpRight size={15}/></a><a href="/api/v1/openapi.json" target="_blank" rel="noopener noreferrer"><b>SPEC</b><code dir="ltr">/api/v1/openapi.json</code><ArrowUpRight size={15}/></a></div><p><code dir="ltr">GET /api/v1/balance</code> · <code dir="ltr">GET /api/v1/usage?days=30</code> {isAr?'(تتطلب صلاحية usage للمفتاح)':'(require the key\'s "usage" scope)'}</p><ErrorCodes lang={lang} /></div><OnboardingChecklist lang={lang} /><DocsSamples lang={lang} origin={apiOrigin} /><h3>01. {isAr ? "اختر النموذج" : "Choose a model"}</h3><p>{isAr ? "استكشف الكتالوج واختر معرّف النموذج المناسب لتطبيقك." : "Explore the catalog and choose the model ID that fits your application."}</p><h3>02. {isAr ? "أرسل الطلب" : "Send your request"}</h3><div className="code-block"><div className="code-block-head"><span><span /> cURL</span><button onClick={() => copy(code)}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? t.copied : t.copy}</button></div><pre dir="ltr"><code>{code}</code></pre></div><h3>03. {isAr ? "اقرأ الاستجابة" : "Read the response"}</h3><p>{isAr ? "عند تفعيل الاستدلال، ستتضمن الاستجابة نتيجة النموذج وبيانات الاستهلاك. استخدم حاليًا API الكتالوج والتكلفة أعلاه." : "Once inference is enabled, responses will include model output and usage. The catalog and cost estimate APIs above are available now."}</p><div className="docs-next"><div><BookOpen size={22} /><span>{isAr ? "جاهز لاستكشاف النماذج؟" : "Ready to explore models?"}</span></div><button onClick={() => go("models")}>{t.explore} <ArrowUpRight size={17} /></button></div></article></section></main>}

    {page === "use-cases" && <UseCases lang={lang}/>}
    {page === "support" && <CustomerSupport lang={lang}/>}
    {page === "trust" && <TrustCenter lang={lang}/>}
    {page === "status" && <StatusCenter lang={lang}/>}

    {page === "dashboard" && <main id="main" className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / DEVELOPER CONSOLE</span><h1>{t.dashboardTitle}</h1><p>{isAr ? "الرصيد والمفاتيح والاستخدام والفواتير والدعم في مكان واحد." : "Credits, keys, usage, invoices, and support in one place."}</p><div className="page-heading-art">◈</div></section>
      {!session ? <section className="section"><p>{isAr ? "جارٍ التحميل…" : "Loading…"}</p></section>
      : session.user ? <Dashboard lang={lang} session={session} refreshSession={refreshSession} go={p => go(p as Page)} tab={screen.sub} onTab={t => navigate(screenFor("dashboard", t))} />
      : <section className="section"><div className="account-signin"><KeyRound size={23} /><p>{isAr ? "سجّل الدخول أو أنشئ حسابًا لإدارة مفاتيحك ورصيدك." : "Sign in or create an account to manage keys and credits."}</p><button className="button-primary" onClick={() => go("login")}>{t.nav.login}</button><button className="pill-link" onClick={() => go("register")}>{t.nav.register}</button></div></section>}</main>}

    {page === "admin" && (!session ? <main id="main" className="inner-page"><section className="section"><p className="muted" role="status">{isAr ? "جارٍ التحميل…" : "Loading…"}</p></section></main>
      : session.user && (session.user.role === "admin" || session.user.role === "super_admin" || session.user.role === "support") ? <AdminConsole lang={lang} session={session} path={path} onNavigate={goAdmin} />
      : <main id="main" className="inner-page"><section className="page-heading section"><h1>{isAr ? "غير مصرّح" : "Not authorised"}</h1><p>{isAr ? "هذه الصفحة لفريق وصل فقط." : "This page is for Wasl staff only."}</p></section></main>)}

    {(LEGAL_PAGES as Page[]).includes(page) && <Legal page={page as LegalPage} lang={lang} go={p => go(p)} version={screen.params.v ?? null} />}

    {page === "not-found" && <main id="main" className="inner-page"><section className="page-heading section"><h1>{isAr ? "الصفحة غير موجودة" : "Page not found"}</h1><p>{isAr ? "الرابط الذي فتحته غير موجود." : "The address you opened does not exist."}</p><button className="button-primary" onClick={() => go("home")}>{isAr ? "العودة للرئيسية" : "Back to home"}</button></section></main>}

    {AUTH_PAGES.includes(page) && <AuthPage mode={page as AuthMode} lang={lang} session={session} go={p => go(p as Page)} onChanged={refreshSession} />}

    <section className="faq-section section"><div><span className="section-kicker">04 / FAQ</span><h2>{t.faq}</h2></div><div className="faq-list">{[[t.launch, t.launchAns], [t.priceQ, t.priceA], [t.routeQ, session?.features.inference ? (isAr ? "نعم. أنشئ حسابًا، اشحن رصيدك، ثم أنشئ مفتاح API من لوحة التحكم وأرسل طلباتك إلى /api/v1/chat/completions." : "Yes. Create an account, add credits, then create an API key in the dashboard and call /api/v1/chat/completions.") : t.routeA]].map(([q, a], i) => <div className="faq-item" key={q}><button onClick={() => setFaqOpen(faqOpen === i ? null : i)} aria-expanded={faqOpen === i}>{q}<span>{faqOpen === i ? "−" : "+"}</span></button>{faqOpen === i && <p>{a}</p>}</div>)}</div></section>
    <footer className="site-footer"><div className="section footer-inner"><div className="footer-brand"><button className="brand" onClick={() => go("home")}><UsamLogo variant="nav" height={30} /><IconLogo /><span>wasl<span className="brand-dot">.</span><small>AI</small></span></button><p>{t.footer}</p><span lang="en">ONE API · EVERY POSSIBILITY</span></div><div className="footer-links"><div><strong>{isAr ? "المنتج" : "Product"}</strong>{(["models", "providers", "rankings", "pricing", "playground", "dashboard"] as Page[]).map(p => <button key={p} onClick={() => go(p)}>{t.nav[p]}</button>)}</div><div><strong>{isAr ? "للمطورين" : "Developers"}</strong><button onClick={() => go("docs")}>{t.nav.docs}</button><button onClick={() => go("docs")}>{t.guide}</button><button onClick={() => go("pricing")}>{t.calculator}</button></div><div><strong>{isAr ? "المساعدة والثقة" : "Help & trust"}</strong><button onClick={() => go("use-cases")}>{isAr ? "حالات الاستخدام" : "Use cases"}</button><button onClick={() => go("support")}>{isAr ? "الدعم والتفعيل" : "Support & activation"}</button><button onClick={() => go("status")}>{isAr ? "حالة الخدمة" : "Service status"}</button><button onClick={() => go("trust")}>{isAr ? "الثقة والسياسات" : "Trust & policies"}</button>{LEGAL_PAGES.map(p => <button key={p} onClick={() => go(p)}>{legalTitle(p, lang)}</button>)}</div></div></div><div className="section footer-bottom"><span>© 2026 WASL AI</span><span>{session?.features.inference && session.features.billing ? (isAr ? "أسعار النماذج من المصدر؛ الرصيد يُحتسب حسب الاستخدام." : "Model rates from source; credits are charged per use.") : (isAr ? "كتالوج وأسعار نموذجية من المصدر؛ بعض الخدمات المدفوعة لم تُفعّل بعد." : "Source catalog and model rates; some paid services are not activated yet.")}</span><button onClick={() => window.scrollTo({ top: 0, behavior: scrollBehavior() })}>↑ BACK TO TOP</button></div></footer>
  </div>;
}
