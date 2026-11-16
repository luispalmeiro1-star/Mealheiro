import { useState, useEffect, useMemo } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { createClient } from "@supabase/supabase-js";

const SB_URL = "https://ptuqljedrqsywzmersxl.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0dXFsamVkcnFzeXd6bWVyc3hsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1NzM3MTcsImV4cCI6MjEwMjE0OTcxN30.QV4XHYqNT1j2trlqH9iHe-tu_w4KSmFU-3RoXLVEGw4";
const supabase = createClient(SB_URL, SB_KEY);

// Login por utilizador OU email, resolvido no servidor (o email real nunca chega ao browser).
async function entrarNoServidor(identificador, password) {
  try {
    const r = await fetch(`${SB_URL}/functions/v1/entrar`, { method:"POST", headers:{ "Content-Type":"application/json", apikey:SB_KEY }, body: JSON.stringify({ identificador, password }) });
    if (!r.ok) return false;
    const s = await r.json();
    const { error } = await supabase.auth.setSession({ access_token:s.access_token, refresh_token:s.refresh_token });
    return !error;
  } catch { return false; }
}
// As funções de notificação exigem sessão: a casa e o nome vêm sempre do token.
async function chamarFuncao(nome, corpo) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return;
  fetch(`${SB_URL}/functions/v1/${nome}`, { method:"POST", headers:{ "Content-Type":"application/json", Authorization:`Bearer ${token}` }, body: JSON.stringify(corpo) }).catch(()=>{});
}
const VAPID_PUBLIC_KEY = "BKW_ApWBzs6bLipifF8L8xdDyxWbDuLpRGYlTDXZWf-BZ1BfXlzbFQhVqfSht-666Ri-wHMKfbaBLfdL1_DAttU";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function ativarLembretes(username, casaCodigo, userId) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    alert("O teu navegador não suporta notificações.");
    return false;
  }
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") { alert("Não deste permissão para notificações."); return false; }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
  }
  const raw = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert({
    user_id: userId, username, casa_codigo: casaCodigo,
    endpoint: raw.endpoint, p256dh: raw.keys.p256dh, auth: raw.keys.auth,
  }, { onConflict: "endpoint" });
  if (error) { alert("Erro ao ativar lembretes: " + error.message); return false; }
  return true;
}

const CATEGORIAS = {
  receita: ["Salário", "Freelance", "Investimentos", "Rendas", "Outros"],
  despesa: ["Habitação", "Alimentação", "Transporte", "Saúde", "Lazer", "Bebé", "Animais", "Outros"],
};
const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
const CAT_COLORS = ["#F59E0B","#F43F5E","#C084FC","#38BDF8","#34D399","#FB923C","#818CF8","#A78BFA"];
// primary/onPrimary são para botões de ação principal — cor fixa própria (não
// segue "text") para nunca ficarem claro-sobre-claro quando se muda de tema.
const TEMA_CLARO = { bg:"#F7F5F2", surface:"#FFFFFF", border:"#E8E3DC", text:"#1C1917", muted:"#78716C", faint:"#EDE8E3", income:"#22C55E", expense:"#F43F5E", accent:"#F59E0B", primary:"#1C1917", onPrimary:"#FFFFFF" };
const TEMA_ESCURO = { bg:"#16140F", surface:"#211E18", border:"#34302A", text:"#F3EFE8", muted:"#A69C8D", faint:"#2B2721", income:"#34D399", expense:"#FB7185", accent:"#FBBF24", primary:"#F3EFE8", onPrimary:"#16140F" };
// C é o mesmo objeto sempre — mudar de tema só troca os valores lá dentro, sem
// termos de passar a cor por props a cada componente que a usa.
const C = { ...TEMA_CLARO };
function aplicarTema(escuro) { Object.assign(C, escuro ? TEMA_ESCURO : TEMA_CLARO); }
function temaGuardadoEscuro() {
  try { return localStorage.getItem("ml_tema") === "escuro"; } catch { return false; }
}
aplicarTema(temaGuardadoEscuro());

const LISTA_PRODUTOS = {
  "🥛 Lacticínios": ["Leite meio-gordo","Leite magro","Leite gordo","Leite sem lactose","Manteiga","Margarina","Natas","Iogurte natural","Iogurte de frutas","Iogurte grego","Queijo flamengo","Queijo da Serra","Queijo fresco","Cheddar","Requeijão","Mozzarella","Queijo parmesão","Ovos"],
  "🍞 Padaria & Cereais": ["Pão de forma","Pão de mistura","Pão integral","Papo-secos","Croissants","Tostas","Tortilhas trigo","Bolachas de água e sal","Bolachas Maria","Bolachas de aveia","Cereais de pequeno-almoço","Muesli","Aveia","Flocos de milho","Granola"],
  "🥩 Carne": ["Frango inteiro","Peito de frango","Coxas de frango","Asas de frango","Carne picada de vaca","Bife de vaca","Entrecosto","Costeletas de porco","Lombinho de porco","Pernil","Chouriço","Linguiça","Morcela","Farinheira","Alheira","Bacon","Fiambre","Mortadela","Peru fatiado","Salsichas"],
  "🐟 Peixe & Marisco": ["Bacalhau salgado","Bacalhau congelado","Salmão","Pescada","Dourada","Robalo","Atum em lata","Sardinha em lata","Carapau","Cavala","Gambas","Camarão","Lulas","Polvo","Amêijoas","Mexilhão","Berbigão"],
  "🥦 Legumes & Verduras": ["Batatas","Batata-doce","Cebolas","Alho","Cenouras","Tomates","Tomate cherry","Alface","Salada","Espinafres","Couve portuguesa","Couve-flor","Brócolos","Courgette","Beringela","Pimentos","Pepinos","Alho francês","Nabo","Aipo","Ervilhas","Feijão verde","Cogumelos","Abóbora","Salsa","Coentros"],
  "🍎 Frutas": ["Maçãs","Peras","Laranjas","Tangerinas","Limões","Bananas","Uvas","Morangos","Melão","Melancia","Ananás","Kiwis","Pêssegos","Nectarinas","Ameixas","Cerejas","Mirtilos","Manga","Abacate","Romã","Figos"],
  "🥫 Mercearia & Conservas": ["Azeite","Óleo alimentar","Vinagre","Vinagre balsâmico","Sal","Açúcar","Mel","Farinha de trigo","Farinha de milho","Maizena","Fermento","Arroz agulha","Arroz carolino","Massa esparguete","Massa penne","Massa fusilli","Massa lasanha","Feijão enlatado","Grão enlatado","Lentilhas","Tomate triturado","Polpa de tomate","Caldo de galinha","Caldo de carne","Leite de coco","Molho de tomate","Ketchup","Mostarda","Maionese","Molho de soja","Tabasco","Sementes sésamo","Sementes chia"],
  "🧂 Temperos & Especiarias": ["Pimenta preta","Colorau","Cominhos","Canela","Noz-moscada","Orégãos","Tomilho","Louro","Salsa seca","Coentros secos","Piri-piri","Açafrão","Caril","Paprika","Ervas de Provence"],
  "🧃 Bebidas": ["Água (garrafas)","Água com gás","Sumo de laranja","Sumo de maçã","Refrigerante cola","Refrigerante laranja","Refrigerante limão","Cerveja","Vinho tinto","Vinho branco","Vinho verde","Espumante","Café em grão","Café moído","Café cápsulas","Chá verde","Chá preto","Chá de camomila","Leite de aveia","Leite de amêndoa"],
  "🧁 Doces & Snacks": ["Chocolate negro","Chocolate de leite","Chocolate branco","Bolachas chocolate","Biscoitos","Croissants embalados","Batatas fritas","Pipocas","Barras de cereais","Frutos secos","Amêndoas","Nozes","Cajus","Castanhas-do-Brasil","Passas","Gomas","Rebuçados"],
  "🧴 Higiene Pessoal": ["Sabonete","Gel de banho","Champô","Amaciador cabelo","Condicionador","Pasta de dentes","Escova de dentes","Fio dentário","Elixir bucal","Desodorizante","Creme hidratante","Creme de mãos","Protetor solar","Maquinilha de barbear","Espuma de barbear","Creme depilatório","Pensos higiénicos","Tampões","Preservativos","Fraldas","Fraldas Tamanho 2","Toalhetes bebé"],
  "🧹 Limpeza da Casa": ["Detergente roupa líquido","Detergente roupa pó","Amaciador roupa","Detergente louça","Detergente máquina louça","Sal máquina louça","Brilhante máquina louça","Limpador multiusos","Limpador casa banho","Limpador cozinha","Limpador vidros","Lixívia","Desinfetante","Pastilhas sanita","Gel sanita","Ambientador spray","Ambientador elétrico","Sacos do lixo","Esponjas","Esfregão","Pano microfibra","Luvas borracha","Toalhitas superfícies"],
  "🧻 Papel & Descartáveis": ["Papel higiénico","Papel de cozinha","Lenços de papel","Guardanapos","Papel de alumínio","Papel vegetal","Película aderente","Sacos congelar","Sacos para sandes","Copos descartáveis","Pratos descartáveis","Palhinhas","Toalhitas WC"],
  "💊 Farmácia & Saúde": ["Paracetamol","Ibuprofeno","Aspirina","Antigripal","Xarope tosse","Descongestionante nasal","Vitamina C","Vitamina D","Magnésio","Probióticos","Pensos rápidos","Água oxigenada","Álcool 70%","Termómetro","Solução salina nasal","Soro fisiológico","Compressas"],
  "🐾 Animais de Estimação": ["Ração seca cão","Ração húmida cão","Ração seca gato","Ração húmida gato","Areia gato","Snacks cão","Snacks gato","Shampoo animal"],
  "🍳 Congelados": ["Legumes congelados","Ervilhas congeladas","Espinafres congelados","Batata frita congelada","Pizza congelada","Lasanha congelada","Peixe congelado","Camarão congelado","Gelados","Sobremesas congeladas"],
  "➕ Outros": [],
};

function exportarCSV(txs) {
  const linhas = [["Data","Tipo","Categoria","Descrição","Pessoa","Valor (€)"]];
  txs.forEach(t => linhas.push([t.data, t.tipo==="receita"?"Receita":"Despesa", t.categoria, t.descricao||"", t.pessoa||"", String(t.valor).replace(".", ",")]));
  const csv = "﻿" + linhas.map(l => l.map(c => `"${String(c).replace(/"/g,'""')}"`).join(";")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `mealheiro_transacoes_${today()}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
const fmt = n => new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(n || 0);
const monthKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}`; };
const today = () => new Date().toISOString().slice(0, 10);

function Card({ children, style }) { return <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:20, ...style }}>{children}</div>; }
function ProgressBar({ pct, color, height=7 }) { return <div style={{ background:C.faint, borderRadius:99, height, overflow:"hidden" }}><div style={{ width:`${Math.min(pct,100)}%`, height, background:color, borderRadius:99, transition:"width 0.5s" }} /></div>; }
function Spinner() { return <div style={{ width:18, height:18, border:`2px solid ${C.border}`, borderTop:`2px solid ${C.text}`, borderRadius:"50%", animation:"spin 0.7s linear infinite" }} />; }
// Ícone de seta para receita (para cima) / despesa (para baixo) — substitui os emojis 🔴/💚.
function IconTx({ tipo, size=16, cor }) {
  const c = cor || (tipo==="receita" ? C.income : C.expense);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink:0 }}>
      {tipo==="receita"
        ? <path d="M12 19V6M12 6L6 12M12 6l6 6" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        : <path d="M12 5v13M12 18l-6-6M12 18l6-6" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

// ── Ecrã de Login ─────────────────────────────────────────────────────────────
// Login por edge function "entrar" (utilizador ou email) e registo por RPC (registar_utilizador):
// a password nunca é guardada nem comparada em texto simples — quem trata disso é o
// Supabase Auth. Depois de autenticado, o resto da app segue a sessão via onAuthStateChange.
function EcraLogin({ temaEscuro, onAlternarTema }) {
  const [passo, setPasso] = useState("inicio"); // inicio | login | registo | juntar | recuperar
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [codigoCasa, setCodigoCasa] = useState("");
  const [codigoRecup, setCodigoRecup] = useState("");
  const [codigoNovo, setCodigoNovo] = useState("");
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  function ir(p) { setPasso(p); setErro(""); setInfo(""); }

  async function fazerLogin() {
    if (!username.trim() || !password) return setErro("Preenche todos os campos.");
    setLoading(true); setErro("");
    const ok = await entrarNoServidor(username.trim(), password);
    if (!ok) setErro("Utilizador ou password incorretos.");
    setLoading(false);
  }

  async function registar(comCasa) {
    if (!username.trim() || !password) return setErro("Preenche todos os campos.");
    if (password.length < 8) return setErro("A password tem de ter pelo menos 8 caracteres.");
    if (!/^[0-9]{6,12}$/.test(codigoNovo.trim())) return setErro("O código de recuperação tem de ter entre 6 e 12 números.");
    if (comCasa && !codigoCasa.trim()) return setErro("Indica o código de convite.");
    setLoading(true); setErro("");
    const { error } = await supabase.rpc("registar_utilizador", {
      p_username: username.trim(), p_password: password, p_casa_codigo: comCasa ? codigoCasa.trim() : null, p_codigo_recuperacao: codigoNovo.trim(),
    });
    if (error) { setErro(error.message); setLoading(false); return; }
    const ok = await entrarNoServidor(username.trim(), password);
    if (!ok) { setInfo("Conta criada. Agora entra com o teu utilizador e password."); setPasso("login"); }
    setLoading(false);
  }

  async function recuperar() {
    if (!username.trim() || !codigoRecup.trim() || !password) return setErro("Preenche todos os campos.");
    if (password.length < 8) return setErro("A nova password tem de ter pelo menos 8 caracteres.");
    setLoading(true); setErro("");
    const { data, error } = await supabase.rpc("recuperar_password", { p_username: username.trim(), p_codigo: codigoRecup.trim(), p_nova: password });
    setLoading(false);
    if (error) return setErro(error.message);
    const r = data?.[0];
    if (!r?.ok) return setErro(r?.mensagem || "Não foi possível recuperar a password.");
    setPassword(""); setCodigoRecup(""); setPasso("login"); setErro(""); setInfo("Password alterada. Entra com a nova password.");
  }

  const inputStyle = { width:"100%", padding:"12px 14px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:15, outline:"none", boxSizing:"border-box", marginBottom:12 };
  const btnPrimary = { width:"100%", padding:"13px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:15, opacity:loading?0.7:1, marginBottom:8 };
  const btnSecondary = { width:"100%", padding:"13px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontWeight:600, fontSize:15 };
  const msgErro = erro && <p style={{ color:C.expense, fontSize:13, marginBottom:10 }}>{erro}</p>;
  const msgInfo = info && <p style={{ color:C.income, fontSize:13, marginBottom:10, lineHeight:1.5 }}>{info}</p>;

  return (
    <div style={{ minHeight:"100vh", background:C.bg, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", fontFamily:"'Inter',system-ui,sans-serif", padding:24, position:"relative" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <button onClick={onAlternarTema} style={{ position:"absolute", top:20, right:20, background:"none", border:`1px solid ${C.border}`, borderRadius:8, padding:"6px 10px", cursor:"pointer", fontSize:14, color:C.muted }} title="Alternar modo escuro">{temaEscuro?"☀️":"🌙"}</button>
      <div style={{ width:"100%", maxWidth:360 }}>
        <div style={{ textAlign:"center", marginBottom:36 }}>
          <div style={{ fontSize:52, marginBottom:10 }}>🐷</div>
          <h1 style={{ margin:"0 0 6px", fontSize:28, fontWeight:800, color:C.text, letterSpacing:"-0.5px" }}>Mealheiro</h1>
          <p style={{ margin:0, color:C.muted, fontSize:15 }}>Finanças da família</p>
        </div>

        {passo === "inicio" && (
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            <button onClick={()=>ir("login")} style={btnPrimary}>Entrar</button>
            <button onClick={()=>ir("registo")} style={btnSecondary}>Criar conta nova</button>
            <button onClick={()=>ir("juntar")} style={{...btnSecondary, marginTop:4}}>Juntar a uma casa existente</button>
            <p style={{ margin:"8px 0 0", textAlign:"center", fontSize:12.5, color:C.muted, lineHeight:1.5 }}>Primeira vez? <b>Criar conta nova</b> se és o primeiro da casa. Se alguém te convidou, usa <b>Juntar a uma casa existente</b> com o código que te deram. Depois de entrares, mostramos-te como tudo funciona.</p>
          </div>
        )}

        {passo === "login" && (
          <Card>
            <h3 style={{ margin:"0 0 18px", fontSize:18, fontWeight:800 }}>Entrar</h3>
            <input placeholder="Utilizador" value={username} onChange={e=>setUsername(e.target.value)} autoCapitalize="none" style={inputStyle} />
            <input placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} onKeyDown={e=>e.key==="Enter"&&fazerLogin()} style={inputStyle} />
            {msgErro}{msgInfo}
            <button onClick={fazerLogin} disabled={loading} style={btnPrimary}>{loading?"A entrar…":"Entrar"}</button>
            <button onClick={()=>{ setPassword(""); ir("recuperar"); }} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:13, padding:"4px 0 12px", width:"100%", textDecoration:"underline" }}>Esqueci-me da password</button>
            <button onClick={()=>ir("inicio")} style={btnSecondary}>Voltar</button>
          </Card>
        )}

        {passo === "recuperar" && (
          <Card>
            <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800 }}>🔑 Recuperar password</h3>
            <p style={{ margin:"0 0 16px", fontSize:13, color:C.muted }}>Escreve o código de recuperação (só números) que escolheste quando criaste a conta.</p>
            <input placeholder="Utilizador" value={username} onChange={e=>setUsername(e.target.value)} autoCapitalize="none" style={inputStyle} />
            <input placeholder="Código de recuperação" inputMode="numeric" value={codigoRecup} onChange={e=>setCodigoRecup(e.target.value.replace(/[^0-9]/g,""))} style={{...inputStyle, letterSpacing:3, fontWeight:700}} />
            <input placeholder="Nova password (mín. 8 caracteres)" type="password" value={password} onChange={e=>setPassword(e.target.value)} style={inputStyle} />
            {msgErro}
            <button onClick={recuperar} disabled={loading} style={btnPrimary}>{loading?"A verificar…":"Mudar password"}</button>
            <p style={{ margin:"0 0 12px", fontSize:12, color:C.muted, lineHeight:1.5 }}>Perdeste também o código? Se és membro de uma casa, o dono da conta repõe-te a password. Se és o dono, pede ajuda a quem gere a app.</p>
            <button onClick={()=>ir("login")} style={btnSecondary}>Voltar</button>
          </Card>
        )}

        {passo === "registo" && (
          <Card>
            <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800 }}>🏠 Nova conta</h3>
            <p style={{ margin:"0 0 16px", fontSize:13, color:C.muted }}>Cria a tua conta e uma casa só tua. Podes convidar outras pessoas mais tarde.</p>
            <input placeholder="Utilizador (ex: luis)" value={username} onChange={e=>setUsername(e.target.value)} autoCapitalize="none" style={inputStyle} />
            <input placeholder="Password (mín. 8 caracteres)" type="password" value={password} onChange={e=>setPassword(e.target.value)} style={inputStyle} />
            <input placeholder="Código de recuperação (6 a 12 números, escolhe tu)" inputMode="numeric" value={codigoNovo} onChange={e=>setCodigoNovo(e.target.value.replace(/[^0-9]/g,""))} style={{...inputStyle, letterSpacing:3, fontWeight:700, marginBottom:4}} />
            <p style={{ margin:"0 0 12px", fontSize:12, color:C.muted, lineHeight:1.4 }}>Serve para recuperares a password se te esqueceres. Memoriza-o ou guarda-o, e não uses a data de nascimento nem números seguidos.</p>
            {msgErro}
            <button onClick={()=>registar(false)} disabled={loading} style={btnPrimary}>{loading?"A criar…":"Criar conta e casa"}</button>
            <button onClick={()=>ir("inicio")} style={btnSecondary}>Voltar</button>
          </Card>
        )}

        {passo === "juntar" && (
          <Card>
            <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800 }}>🔑 Juntar a uma casa</h3>
            <p style={{ margin:"0 0 16px", fontSize:13, color:C.muted }}>Cria a tua conta e junta-te com o código de convite que o dono da conta te deu.</p>
            <input placeholder="Utilizador (ex: ines)" value={username} onChange={e=>setUsername(e.target.value)} autoCapitalize="none" style={inputStyle} />
            <input placeholder="Password (mín. 8 caracteres)" type="password" value={password} onChange={e=>setPassword(e.target.value)} style={inputStyle} />
            <input placeholder="Código de convite (ex: ABCD-EFGH)" value={codigoCasa} onChange={e=>setCodigoCasa(e.target.value.toUpperCase())} style={{...inputStyle, letterSpacing:2, fontWeight:700}} />
            <input placeholder="Código de recuperação (6 a 12 números, escolhe tu)" inputMode="numeric" value={codigoNovo} onChange={e=>setCodigoNovo(e.target.value.replace(/[^0-9]/g,""))} style={{...inputStyle, letterSpacing:3, fontWeight:700, marginBottom:4}} />
            <p style={{ margin:"0 0 12px", fontSize:12, color:C.muted, lineHeight:1.4 }}>Serve para recuperares a password se te esqueceres. Memoriza-o ou guarda-o, e não uses a data de nascimento nem números seguidos.</p>
            {msgErro}
            <button onClick={()=>registar(true)} disabled={loading} style={btnPrimary}>{loading?"A entrar…":"Criar conta e entrar"}</button>
            <button onClick={()=>ir("inicio")} style={btnSecondary}>Voltar</button>
          </Card>
        )}

      </div>
    </div>
  );
}

// Definir (ou mudar) o código de recuperação — pede a password atual.
function ModalCodigo({ onFechar, onFeito }) {
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState("");
  const [conf, setConf] = useState("");
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  const [loading, setLoading] = useState(false);
  async function guardar() {
    if (!password) return setErro("Escreve a tua password atual.");
    if (!/^[0-9]{6,12}$/.test(codigo)) return setErro("O código tem de ter entre 6 e 12 números.");
    if (codigo !== conf) return setErro("Os códigos não coincidem.");
    setLoading(true); setErro("");
    const { error } = await supabase.rpc("definir_codigo_recuperacao", { p_password: password, p_codigo: codigo });
    setLoading(false);
    if (error) return setErro(error.message);
    setFeito(true); onFeito();
  }
  const inputStyle = { width:"100%", padding:"12px 14px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:15, outline:"none", boxSizing:"border-box", marginBottom:12 };
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(28,25,23,0.6)", zIndex:300, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
      <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:20, padding:24, width:"100%", maxWidth:380, boxSizing:"border-box" }}>
        <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800, color:C.text }}>🔑 Código de recuperação</h3>
        {!feito ? (<>
          <p style={{ margin:"0 0 14px", fontSize:13, color:C.muted, lineHeight:1.5 }}>Escolhe um código só com números (6 a 12). Com ele recuperas a password se a perderes. Mudar o código anula o anterior.</p>
          <input placeholder="Password atual" type="password" value={password} onChange={e=>setPassword(e.target.value)} style={inputStyle} />
          <input placeholder="Novo código (só números)" inputMode="numeric" value={codigo} onChange={e=>setCodigo(e.target.value.replace(/[^0-9]/g,""))} style={{...inputStyle, letterSpacing:3, fontWeight:700}} />
          <input placeholder="Repete o código" inputMode="numeric" value={conf} onChange={e=>setConf(e.target.value.replace(/[^0-9]/g,""))} onKeyDown={e=>e.key==="Enter"&&guardar()} style={{...inputStyle, letterSpacing:3, fontWeight:700}} />
          {erro && <p style={{ color:C.expense, fontSize:13, margin:"0 0 10px" }}>{erro}</p>}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={onFechar} style={{ flex:1, padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontWeight:600 }}>Cancelar</button>
            <button onClick={guardar} disabled={loading} style={{ flex:2, padding:"12px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700 }}>{loading?"…":"Guardar código"}</button>
          </div>
        </>) : (<>
          <p style={{ margin:"0 0 16px", fontSize:14, color:C.text, lineHeight:1.5 }}>✅ Código guardado. Não o partilhes com ninguém e não te esqueças dele.</p>
          <button onClick={onFechar} style={{ width:"100%", padding:"12px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700 }}>Fechar</button>
        </>)}
      </div>
    </div>
  );
}

// Aviso para quem ainda não tem código de recuperação (contas criadas antes desta funcionalidade).
function AvisoCodigo({ onAbrir }) {
  return (
    <div style={{ maxWidth:860, margin:"16px auto 0", padding:"0 16px" }}>
      <Card style={{ padding:"14px 18px", borderColor:"#FDE68A" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, flexWrap:"wrap" }}>
          <div style={{ flex:"1 1 220px" }}>
            <p style={{ margin:"0 0 4px", fontSize:14, fontWeight:700, color:C.text }}>🔑 Define o teu código de recuperação</p>
            <p style={{ margin:0, fontSize:12.5, color:C.muted }}>Sem ele não consegues recuperar a password se a perderes.</p>
          </div>
          <button onClick={onAbrir} style={{ padding:"9px 16px", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:13 }}>Definir código</button>
        </div>
      </Card>
    </div>
  );
}

// ── Guia de boas-vindas ───────────────────────────────────────────────────────
// Aparece automaticamente na primeira vez que alguém entra e fica sempre
// disponível no menu ⋮ → "Como funciona".
const PASSOS_GUIA = [
  { emoji:"🐷", titulo:"Bem-vindo ao Mealheiro", texto:[
    "Aqui registas receitas e despesas, controlas orçamentos e poupanças e partilhas a lista de compras com quem vive contigo.",
    "A tua conta é privada: só tu e as pessoas que convidares vêem os vossos dados. Mais ninguém.",
  ]},
  { emoji:"📲", titulo:"Instalar no telemóvel", texto:[
    "iPhone (Safari): toca em Partilhar (o quadrado com a seta) → \"Adicionar ao ecrã principal\".",
    "Android (Chrome): toca nos três pontinhos ⋮ → \"Instalar aplicação\" ou \"Adicionar ao ecrã inicial\".",
    "Fica com o ícone do porquinho 🐷 e abre como uma app normal.",
  ]},
  { emoji:"➕", titulo:"Registar uma despesa ou receita", texto:[
    "Toca em \"+ Adicionar\" no topo. Escolhe se é despesa ou receita, o valor, a categoria e a data.",
    "Para o salário, regista uma receita no dia em que o recebes, seja qual for a data.",
    "Em \"Transações\" vês tudo, podes editar, apagar (com opção de desfazer) e exportar para CSV.",
  ]},
  { emoji:"🏠", titulo:"Resumo", texto:[
    "O ecrã inicial mostra o saldo do mês, o que entrou, o que saiu e as contribuições de cada pessoa.",
    "\"Fechar mês\" guarda o período atual no histórico e começa um novo, sem perderes nada.",
    "No topo tens o calendário da casa: toca num dia, adiciona um evento (ex: jantar) e toda a gente da casa vê e recebe aviso.",
    "Aqui também convidas e geres os membros da conta (ver o passo seguinte).",
  ]},
  { emoji:"👥", titulo:"Convidar mais pessoas", texto:[
    "Só o dono da conta (quem a criou) pode convidar. No Resumo, toca em \"Gerar código\".",
    "Dá o código à pessoa: ela escolhe \"Juntar a uma casa existente\" no ecrã inicial. O código vale 48h e só funciona uma vez.",
    "Para remover alguém ou repor-lhe a password, o dono toca no nome da pessoa no Resumo.",
  ]},
  { emoji:"📊", titulo:"Orçamentos, Fixas e Metas", texto:[
    "Orçamentos: define um limite mensal por categoria e vê quanto já gastaste.",
    "Fixas: despesas e receitas que se repetem todos os meses (renda, internet, ordenado). São lançadas sozinhas no dia certo.",
    "Metas: cria objetivos de poupança e vai juntando dinheiro com \"Adicionar €\".",
  ]},
  { emoji:"🛒", titulo:"Compras, Bebé e Quinta", texto:[
    "Compras: escolhe os produtos que faltam, indica as quantidades e todos veem a mesma lista em tempo real. Podes adicionar produtos que não existam.",
    "Bebé: controla o stock (fraldas, leite…). Define tu o mínimo e, quando ficar abaixo, o produto vai automaticamente para as Compras.",
    "Quinta: lista do que é preciso ir buscar à quinta; depois de ires, limpas a lista e fica o histórico do que costumas trazer.",
  ]},
  { emoji:"🍽️", titulo:"Mais separadores", texto:[
    "Cartão Refeição: carregamentos e despesas do cartão.",
    "Empréstimos: dinheiro que emprestaste ou te emprestaram, com opção de marcar como liquidado.",
    "Prendas: ideias de prendas por ocasião. Relatórios: gráficos e comparações por mês e categoria.",
  ]},
  { emoji:"⋮", titulo:"O menu ⋮", texto:[
    "↻ Atualizar: recarrega os dados (a app também atualiza sozinha).",
    "🔔 Lembretes: avisa-te ao meio-dia e às 21h se ainda não registaste nada nesse dia.",
    "🔑 Código de recuperação: escolhe um código só com números (6 a 12) e não o esqueças. É assim que recuperas a password se a perderes.",
    "🌙 Modo escuro/claro, \"Como funciona\" para voltares a ver este guia, e \"Sair\".",
    "Quando outra pessoa mexer em algo, vês um aviso amarelo com as novidades.",
  ]},
];

function Guia({ onFechar }) {
  const [i, setI] = useState(0);
  const p = PASSOS_GUIA[i];
  const ultimo = i === PASSOS_GUIA.length - 1;
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(28,25,23,0.6)", zIndex:300, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
      <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:20, padding:24, width:"100%", maxWidth:400, maxHeight:"90vh", overflowY:"auto", boxSizing:"border-box" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
          <span style={{ fontSize:12, fontWeight:700, color:C.muted }}>{i+1} / {PASSOS_GUIA.length}</span>
          <button onClick={onFechar} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:13, fontWeight:600 }}>Saltar</button>
        </div>
        <div style={{ textAlign:"center", fontSize:46, margin:"6px 0 8px" }}>{p.emoji}</div>
        <h3 style={{ margin:"0 0 14px", fontSize:20, fontWeight:800, textAlign:"center", color:C.text }}>{p.titulo}</h3>
        {p.texto.map((t,k)=><p key={k} style={{ margin:"0 0 10px", fontSize:14, lineHeight:1.5, color:C.text }}>{t}</p>)}
        <div style={{ display:"flex", justifyContent:"center", gap:6, margin:"14px 0 16px" }}>
          {PASSOS_GUIA.map((_,k)=><span key={k} onClick={()=>setI(k)} style={{ width:k===i?18:7, height:7, borderRadius:99, background:k===i?C.primary:C.border, cursor:"pointer", transition:"width 0.2s" }} />)}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          {i>0 && <button onClick={()=>setI(i-1)} style={{ flex:1, padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontWeight:600, fontSize:14 }}>Anterior</button>}
          <button onClick={()=>ultimo?onFechar():setI(i+1)} style={{ flex:2, padding:"12px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:14 }}>{ultimo?"Começar 🚀":"Seguinte"}</button>
        </div>
      </div>
    </div>
  );
}

// Ordenados por uso real (nº de registos em cada tabela) — os mais usados
// no dia a dia ficam à frente, os mais ocasionais ficam no fim.
const TABS = [
  ["Resumo","🏠"], ["Transações","📋"], ["Compras","🛒"], ["Cartão Refeição","🍽️"],
  ["Bebé","👶"], ["Fixas","🔁"], ["Orçamentos","📊"], ["Prendas","🎁"],
  ["Empréstimos","🤝"], ["Quinta","🌾"], ["Metas","🎯"], ["Relatórios","📈"],
];

// Toast simples com opção de desfazer — usado sobretudo a apagar transações,
// para evitar o "ups apaguei a errada" sem precisar de confirmação em tudo.
function Toast({ toast, onUndo, onClose }) {
  if (!toast) return null;
  return (
    <div style={{ position:"fixed", bottom:20, left:"50%", transform:"translateX(-50%)", background:C.text, color:C.bg, borderRadius:12, padding:"12px 16px", display:"flex", alignItems:"center", gap:14, zIndex:300, boxShadow:"0 8px 24px rgba(0,0,0,0.3)", fontSize:13, animation:"toastIn 0.25s ease", maxWidth:"90vw" }}>
      <span>{toast.msg}</span>
      {toast.undo && <button onClick={onUndo} style={{ background:"none", border:"none", color:C.accent, fontWeight:800, cursor:"pointer", fontSize:13, flexShrink:0 }}>Desfazer</button>}
      <button onClick={onClose} style={{ background:"none", border:"none", color:C.bg, opacity:0.55, cursor:"pointer", fontSize:15, flexShrink:0 }}>✕</button>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = ainda não sabemos, null = sem sessão
  const [temCodigo, setTemCodigo] = useState(true);
  const [showModalCodigo, setShowModalCodigo] = useState(false);
  const [user, setUser] = useState(undefined); // undefined = a verificar, null = sem sessão, {..} = autenticado

  const [tab, setTab] = useState("Resumo");
  const [txs, setTxs] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [goals, setGoals] = useState([]);
  const [lista, setLista] = useState([]); // [{produto, quantidade}]
  const [stock, setStock] = useState([]);
  const [desejos, setDesejos] = useState([]);
  const [fixas, setFixas] = useState([]);
  const [listaQuinta, setListaQuinta] = useState([]);
  const [precos, setPrecos] = useState([]);
  const [quintaHistorico, setQuintaHistorico] = useState([]);
  const [emprestimos, setEmprestimos] = useState([]);
  const [fechos, setFechos] = useState([]);
  const [cartaoMov, setCartaoMov] = useState([]);
  const [editando, setEditando] = useState(null); // transação a editar, ou null
  const [customProds, setCustomProds] = useState({}); // { categoria: [produtos] }
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [avisos, setAvisos] = useState([]);
  const [notifOn, setNotifOn] = useState(false);
  const [temaEscuro, setTemaEscuro] = useState(temaGuardadoEscuro());
  const [menuAberto, setMenuAberto] = useState(false);
  const [showGuia, setShowGuia] = useState(false);
  const chaveGuia = user && user.id !== undefined ? `ml_guia_visto_${user.id}` : null;
  useEffect(() => {
    if (!chaveGuia) { setShowGuia(false); return; }
    try { setShowGuia(!localStorage.getItem(chaveGuia)); } catch { setShowGuia(false); }
  }, [chaveGuia]);
  function fecharGuia() { setShowGuia(false); try { if (chaveGuia) localStorage.setItem(chaveGuia, "1"); } catch {} }
  const [toast, setToast] = useState(null);
  const [eventos, setEventos] = useState([]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  function alternarTema() {
    const novo = !temaEscuro;
    aplicarTema(novo);
    try { localStorage.setItem("ml_tema", novo ? "escuro" : "claro"); } catch {}
    setTemaEscuro(novo);
  }

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => setNotifOn(!!sub)).catch(()=>{});
  }, []);

  const casaCodigo = user?.casa_codigo;

  useEffect(() => {
    if (!user || user.id === undefined) return;
    supabase.rpc("tem_codigo_recuperacao").then(({ data }) => setTemCodigo(data !== false));
  }, [user?.id]);

  // Segue a sessão do Supabase Auth — login/registo/logout mexem só na sessão,
  // isto reage e carrega o utilizador da casa correspondente.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => setSession(sess));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setUser(null); return; }
    // Se já temos o utilizador certo carregado (ex: apenas o token foi renovado
    // automaticamente), não voltamos a mostrar o ecrã de loading nem a repetir o pedido.
    if (user && user.id !== undefined && session.user.id === user.auth_id) return;
    setLoading(true);
    supabase.from("utilizadores").select("id,username,casa_codigo,auth_id,papel,auth_email").eq("auth_id", session.user.id).single()
      .then(({ data }) => setUser(data || null));
  }, [session]);

  async function loadAll(isFirstLoad = false) {
    if (!casaCodigo) return;
    setSyncing(true);
    const [tr, br, gr, lr, sr, cr, dr, fr, qr, er, mr, kr, hr, pr, evr] = await Promise.all([
      supabase.from("transacoes").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("orcamentos").select("*").eq("casa_codigo", casaCodigo),
      supabase.from("metas").select("*").eq("casa_codigo", casaCodigo),
      supabase.from("lista_compras").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("stock_bebe").select("*").eq("casa_codigo", casaCodigo),
      supabase.from("custom_produtos").select("*").eq("casa_codigo", casaCodigo),
      supabase.from("desejos").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("despesas_fixas").select("*").eq("casa_codigo", casaCodigo).order("dia_mes", { ascending: true }),
      supabase.from("produtos_quinta").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("emprestimos").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("fechos_mes").select("*").eq("casa_codigo", casaCodigo).order("data_fim", { ascending: false }),
      supabase.from("cartao_refeicao_mov").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("quinta_historico").select("*").eq("casa_codigo", casaCodigo).order("id", { ascending: false }),
      supabase.from("precos_produtos").select("*").eq("casa_codigo", casaCodigo).order("data", { ascending: true }),
      supabase.from("eventos").select("*").eq("casa_codigo", casaCodigo).order("data", { ascending: true }),
    ]);
    const t = tr.data || [], b = br.data || [], g = gr.data || [], l = lr.data || [], s = sr.data || [], c = cr.data || [], d = dr.data || [], f = fr.data || [], q = qr.data || [], e = er.data || [], m = mr.data || [], k = kr.data || [], hq = hr.data || [], pc = pr.data || [], evs = evr.data || [];

    // Detect changes since last visit
    if (isFirstLoad) {
      const lastVisit = localStorage.getItem("ml_last_visit");
      if (lastVisit) {
        const novos = [];
        const txsNovos = t.filter(tx => tx.pessoa !== user.username && new Date(tx.created_at) > new Date(lastVisit));
        txsNovos.forEach(tx => novos.push(`${tx.pessoa} adicionou uma ${tx.tipo === "receita" ? "receita" : "despesa"}: ${tx.descricao || tx.categoria} (${parseFloat(tx.valor).toFixed(2)}€)`));
        const listaNova = l.filter(item => new Date(item.created_at) > new Date(lastVisit) && (!item.adicionado_por || item.adicionado_por !== user.username));
        if (listaNova.length > 0) novos.push(`A lista de compras foi atualizada — ${listaNova.length} produto${listaNova.length>1?"s adicionados":" adicionado"}`);
        if (novos.length > 0) setAvisos(novos);
      }
    }

    const cpMap = {};
    c.forEach(row => { cpMap[row.categoria] = [...(cpMap[row.categoria]||[]), row.produto]; });

    // Save last visit AFTER we've seen everything
    localStorage.setItem("ml_last_visit", new Date().toISOString());
    setTxs(t); setBudgets(b); setGoals(g); setLista(l); setStock(s); setCustomProds(cpMap); setDesejos(d); setFixas(f); setListaQuinta(q); setEmprestimos(e); setFechos(m); setCartaoMov(k); setQuintaHistorico(hq); setPrecos(pc); setEventos(evs);
    setLoading(false); setSyncing(false);
  }

  useEffect(() => { if (user) loadAll(true); }, [casaCodigo]);

  // Ouve alterações feitas por outras pessoas da casa (ex: Luis adiciona, Ines vê logo)
  useEffect(() => {
    if (!casaCodigo) return;
    const tabelas = ["transacoes", "orcamentos", "metas", "lista_compras", "stock_bebe", "custom_produtos", "desejos", "despesas_fixas", "produtos_quinta", "emprestimos", "fechos_mes", "cartao_refeicao_mov", "quinta_historico", "precos_produtos", "eventos"];
    const channel = supabase.channel(`casa-${casaCodigo}`);
    tabelas.forEach(tabela => {
      channel.on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `casa_codigo=eq.${casaCodigo}` }, () => loadAll(false));
    });
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [casaCodigo]);

  // Save last_visit when user leaves the app, e atualiza dados quando volta a ficar visível
  useEffect(() => {
    function handleHide() {
      if (document.hidden) { localStorage.setItem("ml_last_visit", new Date().toISOString()); }
      else if (casaCodigo) { loadAll(false); }
    }
    document.addEventListener("visibilitychange", handleHide);
    return () => document.removeEventListener("visibilitychange", handleHide);
  }, [casaCodigo]);

  async function sair() {
    await supabase.auth.signOut();
    setTxs([]); setBudgets([]); setGoals([]); setLista([]); setStock([]); setCustomProds({}); setDesejos([]); setFixas([]); setListaQuinta([]); setEmprestimos([]); setFechos([]); setCartaoMov([]); setQuintaHistorico([]); setPrecos([]);
  }

  const now = new Date();
  // O "período atual" é desde o último fecho de mês (ou desde sempre, se ainda não
  // fecharam nenhum) — deixou de estar preso ao mês do calendário.
  const ultimoFecho = fechos[0]; // fechos vem ordenado por data_fim desc
  // Compara por instante exato (created_at), não só pela data do dia — uma
  // transação criada no mesmo dia em que se fechou o mês, mas DEPOIS do fecho,
  // já deve contar para o período novo.
  const monthTxs = useMemo(() => {
    // Despesas pagas com o cartão refeição não contam para o Resumo nem para
    // os Orçamentos da família — só aparecem na aba Transações (histórico).
    const semCartao = txs.filter(t => !t.pago_cartao);
    if (!ultimoFecho) return semCartao;
    return semCartao.filter(t => new Date(t.created_at) > new Date(ultimoFecho.created_at));
  }, [txs, ultimoFecho]);
  const receitas = useMemo(() => monthTxs.filter(t=>t.tipo==="receita").reduce((s,t)=>s+parseFloat(t.valor),0), [monthTxs]);
  const despesas = useMemo(() => monthTxs.filter(t=>t.tipo==="despesa").reduce((s,t)=>s+parseFloat(t.valor),0), [monthTxs]);

  async function fecharMes(nome) {
    const dataInicio = ultimoFecho ? new Date(new Date(ultimoFecho.data_fim).getTime()+86400000).toISOString().slice(0,10) : null;
    const dataFim = today();
    const { data, error } = await supabase.from("fechos_mes").insert({
      casa_codigo: casaCodigo, nome, data_inicio: dataInicio, data_fim: dataFim,
      receitas, despesas, saldo: receitas-despesas, criado_por: user.username,
    }).select();
    if (error) { alert("Erro ao fechar o mês: " + error.message); return false; }
    if (data && data[0]) setFechos(p => [data[0], ...p]);
    return true;
  }

  async function addTx(tx) {
    // Uma despesa "paga com cartão refeição" é uma transação normal — aparece
    // nas Transações como qualquer outra — só que fica marcada (pago_cartao)
    // para não entrar nos totais de Resumo/Orçamentos da família.
    const { data, error } = await supabase.from("transacoes").insert({...tx, casa_codigo:casaCodigo, pessoa:user.username}).select();
    if (error) { alert("Erro ao guardar transação: " + error.message); return; }
    if (data && data[0]) setTxs(p=>[data[0],...p]);
    setShowForm(false);
    // Avisa o resto da casa — quem registou não recebe o seu próprio aviso.
    chamarFuncao("notificar-transacao", { casa_codigo: casaCodigo, quem: user.username, tipo: tx.tipo, valor: tx.valor, descricao: tx.descricao, categoria: tx.categoria, pago_cartao: tx.pago_cartao });
  }
  async function carregarCartao(valor, descricao) {
    const { data, error } = await supabase.from("cartao_refeicao_mov").insert({
      casa_codigo: casaCodigo, pessoa: user.username, tipo: "carregamento", valor, descricao: descricao || null,
    }).select();
    if (error) { alert("Erro ao carregar cartão: " + error.message); return false; }
    if (data && data[0]) setCartaoMov(p=>[data[0],...p]);
    return true;
  }
  async function removerMovCartao(id) {
    if (!window.confirm("Remover este movimento do cartão refeição?")) return;
    const { error } = await supabase.from("cartao_refeicao_mov").delete().eq("id", id);
    if (error) { alert("Erro: " + error.message); return; }
    setCartaoMov(p=>p.filter(m=>m.id!==id));
  }
  async function deleteTx(id) {
    const tx = txs.find(t=>t.id===id);
    const { error } = await supabase.from("transacoes").delete().eq("id", id);
    if (error) { alert("Erro ao remover transação: " + error.message); return; }
    setTxs(p=>p.filter(t=>t.id!==id));
    if (tx) {
      const { id:_id, created_at:_ca, ...rest } = tx;
      setToast({ msg:"Transação apagada 🗑️", undo: async () => {
        const { data } = await supabase.from("transacoes").insert(rest).select();
        if (data && data[0]) setTxs(p=>[data[0],...p]);
      }});
    }
  }
  async function updateTx(id, patch) {
    const { error } = await supabase.from("transacoes").update(patch).eq("id", id);
    if (error) { alert("Erro ao editar transação: " + error.message); return; }
    setTxs(p=>p.map(t=>t.id===id?{...t,...patch}:t));
    setEditando(null);
  }
  async function addFixa(f) {
    const { data, error } = await supabase.from("despesas_fixas").insert({...f, casa_codigo:casaCodigo, criado_por:user.username}).select();
    if (error) { alert("Erro ao criar despesa fixa: " + error.message); return; }
    if (data && data[0]) setFixas(p=>[...p,data[0]].sort((a,b)=>a.dia_mes-b.dia_mes));
  }
  async function toggleFixa(id, ativo) {
    const { error } = await supabase.from("despesas_fixas").update({ativo}).eq("id", id);
    if (error) { alert("Erro: " + error.message); return; }
    setFixas(p=>p.map(f=>f.id===id?{...f,ativo}:f));
  }
  async function deleteFixa(id) {
    if (!window.confirm("Remover esta despesa fixa? (as transações já lançadas mantêm-se)")) return;
    const fixa = fixas.find(f=>f.id===id);
    const { error } = await supabase.from("despesas_fixas").delete().eq("id", id);
    if (error) { alert("Erro ao remover: " + error.message); return; }
    setFixas(p=>p.filter(f=>f.id!==id));
    if (fixa) {
      const { id:_id, created_at:_ca, ...rest } = fixa;
      setToast({ msg:"Despesa fixa apagada 🗑️", undo: async () => {
        const { data } = await supabase.from("despesas_fixas").insert(rest).select();
        if (data && data[0]) setFixas(p=>[...p,data[0]].sort((a,b)=>a.dia_mes-b.dia_mes));
      }});
    }
  }
  async function saveBudget(categoria, limite) {
    const { error } = await supabase.from("orcamentos").upsert({categoria, limite, casa_codigo:casaCodigo}, { onConflict: "casa_codigo,categoria" });
    if (error) { alert("Erro ao guardar orçamento: " + error.message); return; }
    setBudgets(p=>{ const ex=p.find(b=>b.categoria===categoria); return ex?p.map(b=>b.categoria===categoria?{...b,limite}:b):[...p,{categoria,limite}]; });
  }
  async function addGoal(g) {
    const { data, error } = await supabase.from("metas").insert({...g, casa_codigo:casaCodigo}).select();
    if (error) { alert("Erro ao criar meta: " + error.message); return; }
    if (data && data[0]) setGoals(p=>[...p,data[0]]);
  }
  async function updateGoal(id, patch) {
    const { error } = await supabase.from("metas").update(patch).eq("id", id);
    if (error) { alert("Erro ao atualizar meta: " + error.message); return; }
    setGoals(p=>p.map(g=>g.id===id?{...g,...patch}:g));
  }
  async function deleteGoal(id) {
    const { error } = await supabase.from("metas").delete().eq("id", id);
    if (error) { alert("Erro ao remover meta: " + error.message); return; }
    setGoals(p=>p.filter(g=>g.id!==id));
  }

  if (session === undefined || user === undefined) return (
    <div style={{ minHeight:"100vh", background:C.bg, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <Spinner />
    </div>
  );

  if (!user) return <EcraLogin temaEscuro={temaEscuro} onAlternarTema={alternarTema} />;

  if (loading) return (
    <div style={{ minHeight:"100vh", background:C.bg, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:16, fontFamily:"system-ui" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ fontSize:44 }}>🐷</div>
      <p style={{ color:C.muted, fontSize:14, margin:0 }}>A carregar…</p>
      <Spinner />
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:C.bg, fontFamily:"'Inter',system-ui,sans-serif", color:C.text }}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes toastIn { from { opacity:0; transform:translate(-50%,10px); } to { opacity:1; transform:translate(-50%,0); } }
        @keyframes fadeIn { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
        .tab-fade { animation: fadeIn 0.22s ease; }
        * { box-sizing: border-box; }
      `}</style>
      <div style={{ background:C.surface, borderBottom:`1px solid ${C.border}`, padding:"0 20px", position:"sticky", top:0, zIndex:10 }}>
        <div style={{ maxWidth:860, margin:"0 auto" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 0 10px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
              <span style={{ fontSize:24, flexShrink:0 }}>🐷</span>
              <div style={{ minWidth:0 }}>
                <h1 style={{ margin:0, fontSize:17, fontWeight:800, letterSpacing:"-0.4px" }}>Mealheiro</h1>
                <p style={{ margin:0, fontSize:11, color:C.muted, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{user.username} · {MESES[now.getMonth()]} {now.getFullYear()}</p>
              </div>
            </div>
            <div style={{ display:"flex", gap:8, alignItems:"center", flexShrink:0 }}>
              <button onClick={()=>setShowForm(true)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:10, padding:"9px 18px", cursor:"pointer", fontWeight:700, fontSize:13 }}>+ Adicionar</button>
              <div style={{ position:"relative" }}>
                <button onClick={()=>setMenuAberto(m=>!m)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:8, padding:"6px 10px", cursor:"pointer", display:"flex", alignItems:"center", fontSize:16, color:C.muted }}>{syncing?<Spinner />:"⋮"}</button>
                {menuAberto && (
                  <>
                    <div onClick={()=>setMenuAberto(false)} style={{ position:"fixed", inset:0, zIndex:19 }} />
                    <div style={{ position:"absolute", right:0, top:"calc(100% + 6px)", background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:"0 8px 24px rgba(0,0,0,0.15)", zIndex:20, minWidth:200, overflow:"hidden" }}>
                      {[
                        { label:"🔑 Código de recuperação", onClick:()=>{ setMenuAberto(false); setShowModalCodigo(true); } },
                        { label:"❓ Como funciona", onClick:()=>{ setMenuAberto(false); setShowGuia(true); } },
                        { label:"↻ Atualizar", onClick:()=>{ loadAll(false); setMenuAberto(false); } },
                        { label:`${notifOn?"🔔":"🔕"} ${notifOn?"Lembretes ativos":"Ativar lembretes"}`, onClick: async()=>{ setMenuAberto(false); if (notifOn) return; const ok = await ativarLembretes(user.username, casaCodigo, user.auth_id); if (ok) { setNotifOn(true); alert("Lembretes ativados! Vais receber uma notificação ao meio-dia e às 21h se ainda não tiveres registado nada nesse dia."); } } },
                        { label:`${temaEscuro?"☀️ Modo claro":"🌙 Modo escuro"}`, onClick:()=>{ alternarTema(); setMenuAberto(false); } },
                        { label:"Sair", onClick:()=>{ setMenuAberto(false); sair(); }, destaque:true },
                      ].map(item=>(
                        <button key={item.label} onClick={item.onClick} style={{ display:"block", width:"100%", textAlign:"left", background:"none", border:"none", borderBottom:`1px solid ${C.faint}`, padding:"11px 14px", cursor:"pointer", fontSize:13, color:item.destaque?C.expense:C.text, fontWeight:item.destaque?600:400 }}>{item.label}</button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:"2px 4px", paddingBottom:6 }}>
            {TABS.map(([t,emoji])=>{
              const ativo = tab===t;
              return <button key={t} onClick={()=>setTab(t)} style={{ background:ativo?C.faint:"none", border:"none", borderRadius:8, color:ativo?C.text:C.muted, padding:"7px 10px", cursor:"pointer", fontWeight:ativo?700:400, fontSize:12.5, whiteSpace:"nowrap", transition:"background 0.15s, color 0.15s" }}>{emoji} {t}{t==="Compras"&&lista.length>0?` (${lista.length})`:""}</button>;
            })}
          </div>
        </div>
      </div>

      {avisos.length > 0 && (
        <div style={{ background:"#FEF3C7", borderBottom:"1px solid #FDE68A", padding:"12px 20px" }}>
          <div style={{ maxWidth:860, margin:"0 auto" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div>
                <p style={{ margin:"0 0 4px", fontSize:12, fontWeight:700, color:"#92400E" }}>🔔 Novidades desde a última vez</p>
                {avisos.map((a,i) => <p key={i} style={{ margin:"2px 0", fontSize:13, color:"#78350F" }}>• {a}</p>)}
              </div>
              <button onClick={()=>setAvisos([])} style={{ background:"none", border:"none", cursor:"pointer", color:"#92400E", fontSize:16, padding:"0 0 0 12px", flexShrink:0 }}>✕</button>
            </div>
          </div>
        </div>
      )}
      {!temCodigo && <AvisoCodigo onAbrir={()=>setShowModalCodigo(true)} />}
      {showModalCodigo && <ModalCodigo onFechar={()=>setShowModalCodigo(false)} onFeito={()=>setTemCodigo(true)} />}
      <div style={{ maxWidth:860, margin:"0 auto", padding:"24px 16px" }} key={tab} className="tab-fade">
        {showGuia && <Guia onFechar={fecharGuia} />}
        {showForm && <TransacaoModal username={user.username} onClose={()=>setShowForm(false)} onSave={addTx} />}
        {editando && <TransacaoModal username={user.username} editing={editando} onClose={()=>setEditando(null)} onSave={patch=>updateTx(editando.id, patch)} />}
        {tab==="Resumo" && <Resumo souDono={user.papel==="dono"} monthTxs={monthTxs} txs={txs} receitas={receitas} despesas={despesas} casaCodigo={casaCodigo} username={user.username} fechos={fechos} ultimoFecho={ultimoFecho} onFechar={fecharMes} fixas={fixas} eventos={eventos} onEventos={()=>loadAll(false)} />}
        {tab==="Transações" && <Transacoes txs={txs} onDelete={deleteTx} onEdit={setEditando} fechos={fechos} ultimoFecho={ultimoFecho} />}
        {tab==="Fixas" && <DespesasFixas fixas={fixas} onAdd={addFixa} onToggle={toggleFixa} onDelete={deleteFixa} />}
        {tab==="Empréstimos" && <Emprestimos emprestimos={emprestimos} setEmprestimos={setEmprestimos} casaCodigo={casaCodigo} username={user.username} onToast={setToast} />}
        {tab==="Cartão Refeição" && <CartaoRefeicao carregamentos={cartaoMov} despesasCartao={txs.filter(t=>t.pago_cartao)} username={user.username} onCarregar={carregarCartao} onRemover={removerMovCartao} onRemoverDespesa={deleteTx} fechos={fechos} ultimoFecho={ultimoFecho} />}
        {tab==="Orçamentos" && <Orcamentos monthTxs={monthTxs} budgets={budgets} onSave={saveBudget} />}
        {tab==="Metas" && <Metas goals={goals} onAdd={addGoal} onUpdate={updateGoal} onDelete={deleteGoal} />}
        {tab==="Compras" && <ListaCompras lista={lista} setLista={setLista} casaCodigo={casaCodigo} username={user.username} customProds={customProds} setCustomProds={setCustomProds} precos={precos} setPrecos={setPrecos} />}
        {tab==="Quinta" && <ListaQuinta lista={listaQuinta} setLista={setListaQuinta} casaCodigo={casaCodigo} username={user.username} historico={quintaHistorico} setHistorico={setQuintaHistorico} />}
        {tab==="Bebé" && <StockBebe stock={stock} setStock={setStock} casaCodigo={casaCodigo} lista={lista} setLista={setLista} username={user.username} onAlerta={msg=>setAvisos(p=>[msg,...p])} />}
        {tab==="Prendas" && <Prendas desejos={desejos} setDesejos={setDesejos} casaCodigo={casaCodigo} username={user.username} />}
        {tab==="Relatórios" && <Relatorios txs={txs} now={now} />}
      </div>
      <Toast toast={toast} onUndo={async()=>{ if (toast?.undo) await toast.undo(); setToast(null); }} onClose={()=>setToast(null)} />
    </div>
  );
}

function TransacaoModal({ username, onClose, onSave, editing }) {
  const [f, setF] = useState(editing
    ? { tipo:editing.tipo, valor:String(editing.valor), categoria:editing.categoria, descricao:editing.descricao||"", data:editing.data }
    : { tipo:"despesa", valor:"", categoria:"Alimentação", descricao:"", data:today() });
  const [pagoCartao, setPagoCartao] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = k => v => setF(p=>({...p,[k]:v}));
  async function save() { if (!f.valor||isNaN(parseFloat(f.valor))) return; setSaving(true); await onSave({tipo:f.tipo,valor:parseFloat(f.valor),categoria:f.categoria,descricao:f.descricao,data:f.data,...(!editing&&f.tipo==="despesa"?{pago_cartao:pagoCartao}:{})}); setSaving(false); }
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(28,25,23,0.55)", zIndex:200, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }} onClick={onClose}>
      <div style={{ background:C.surface, borderRadius:20, padding:28, width:"100%", maxWidth:360, border:`1px solid ${C.border}` }} onClick={e=>e.stopPropagation()}>
        <h3 style={{ margin:"0 0 4px", fontSize:17, fontWeight:800 }}>{editing?"Editar Transação":"Nova Transação"}</h3>
        <p style={{ margin:"0 0 16px", fontSize:12, color:C.muted }}>{editing?<>Registada por <strong>{editing.pessoa}</strong></>:<>A registar como <strong>{username}</strong></>}</p>
        <div style={{ display:"flex", gap:8, marginBottom:16 }}>
          {[["despesa","Despesa"],["receita","Receita"]].map(([val,label])=>(
            <button key={val} onClick={()=>setF(p=>({...p,tipo:val,categoria:CATEGORIAS[val][0]}))} style={{ flex:1, padding:"9px 0", borderRadius:10, border:`1.5px solid ${f.tipo===val?C.primary:C.border}`, background:f.tipo===val?C.primary:"none", color:f.tipo===val?C.onPrimary:C.muted, cursor:"pointer", fontWeight:700, fontSize:13, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}><IconTx tipo={val} size={14} cor={f.tipo===val?C.onPrimary:(val==="receita"?C.income:C.expense)} />{label}</button>
          ))}
        </div>
        {[{l:"Valor (€)",k:"valor",t:"number",ph:"0,00"},{l:"Descrição",k:"descricao",t:"text",ph:"Ex: Supermercado"},{l:"Data",k:"data",t:"date"}].map(({l,k,t,ph})=>(
          <div key={k} style={{ marginBottom:12 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>{l}</label>
            <input type={t} placeholder={ph} value={f[k]} onChange={e=>set(k)(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
        ))}
        <div style={{ marginBottom:18 }}>
          <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Categoria</label>
          <select value={f.categoria} onChange={e=>set("categoria")(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14 }}>
            {CATEGORIAS[f.tipo].map(c=><option key={c}>{c}</option>)}
          </select>
        </div>
        {!editing && f.tipo==="despesa" && (
          <label style={{ display:"flex", alignItems:"center", gap:8, marginBottom:18, cursor:"pointer", padding:"10px 12px", borderRadius:10, border:`1.5px solid ${pagoCartao?C.accent:C.border}`, background:pagoCartao?C.accent+"18":"none" }}>
            <input type="checkbox" checked={pagoCartao} onChange={e=>setPagoCartao(e.target.checked)} style={{ width:16, height:16, cursor:"pointer" }} />
            <span style={{ fontSize:13, color:C.text }}>🍽️ Pagar com o cartão refeição <span style={{ color:C.muted }}>(não entra nas contas da família)</span></span>
          </label>
        )}
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{ flex:1, padding:"11px 0", borderRadius:10, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontWeight:600 }}>Cancelar</button>
          <button onClick={save} disabled={saving} style={{ flex:2, padding:"11px 0", borderRadius:10, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:14, opacity:saving?0.7:1 }}>{saving?"A guardar…":editing?"Guardar alterações":"Guardar"}</button>
        </div>
      </div>
    </div>
  );
}

function Calendario({ eventos, casaCodigo, username, onChanged }) {
  const hoje = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [sel, setSel] = useState(iso(hoje));
  const [form, setForm] = useState(null); // {id?, titulo, hora, nota}
  const [aGuardar, setAGuardar] = useState(false);
  const hojeIso = iso(hoje);
  const porDia = useMemo(() => {
    const m = {};
    (eventos||[]).forEach(e => { (m[e.data] = m[e.data] || []).push(e); });
    Object.values(m).forEach(l => l.sort((a,b)=>(a.hora||"99").localeCompare(b.hora||"99")));
    return m;
  }, [eventos]);
  const proximos = useMemo(() => (eventos||[]).filter(e => e.data >= hojeIso)
    .sort((a,b)=>(a.data+(a.hora||"")).localeCompare(b.data+(b.hora||""))).slice(0,5), [eventos, hojeIso]);
  const primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const offset = (primeiro.getDay() + 6) % 7; // semana a começar na segunda
  const nDias = new Date(mes.getFullYear(), mes.getMonth()+1, 0).getDate();
  const celulas = [...Array(offset).fill(null), ...Array.from({length:nDias}, (_,i)=>i+1)];
  const fmtDia = (s) => { const [y,m,d] = s.split("-"); return `${d}/${m}`; };

  async function guardar() {
    const titulo = (form.titulo||"").trim();
    if (!titulo) return;
    setAGuardar(true);
    const row = { titulo: titulo.slice(0,80), data: sel, hora: form.hora || null, nota: (form.nota||"").trim().slice(0,300) || null };
    let error;
    if (form.id) ({ error } = await supabase.from("eventos").update(row).eq("id", form.id));
    else {
      ({ error } = await supabase.from("eventos").insert({ ...row, casa_codigo: casaCodigo, criado_por: username }));
      if (!error) chamarFuncao("notificar-evento", { titulo: row.titulo, data: row.data, hora: row.hora || "" });
    }
    setAGuardar(false);
    if (error) { alert("Erro ao guardar: " + error.message); return; }
    setForm(null); onChanged();
  }
  async function apagar(e) {
    if (!window.confirm(`Apagar "${e.titulo}"?`)) return;
    const { error } = await supabase.from("eventos").delete().eq("id", e.id);
    if (error) { alert(error.message); return; }
    onChanged();
  }
  const btn = { background:"none", border:`1px solid ${C.border}`, borderRadius:8, padding:"4px 10px", cursor:"pointer", color:C.text, fontSize:14 };
  const inp = { width:"100%", padding:"10px 12px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none", boxSizing:"border-box" };
  const doDia = porDia[sel] || [];
  return (
    <Card>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <button aria-label="Mês anterior" onClick={()=>setMes(new Date(mes.getFullYear(), mes.getMonth()-1, 1))} style={btn}>‹</button>
        <strong style={{ fontSize:15, color:C.text }}>📅 {MESES[mes.getMonth()]} {mes.getFullYear()}</strong>
        <button aria-label="Mês seguinte" onClick={()=>setMes(new Date(mes.getFullYear(), mes.getMonth()+1, 1))} style={btn}>›</button>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:3, textAlign:"center" }}>
        {["S","T","Q","Q","S","S","D"].map((l,i)=><span key={i} style={{ fontSize:11, color:C.muted, fontWeight:700 }}>{l}</span>)}
        {celulas.map((d,i) => {
          if (!d) return <span key={"v"+i} />;
          const k = iso(new Date(mes.getFullYear(), mes.getMonth(), d));
          const tem = porDia[k]?.length > 0, ehSel = k === sel, ehHoje = k === hojeIso;
          return (
            <button key={k} data-dia={k} onClick={()=>{ setSel(k); setForm(null); }}
              style={{ position:"relative", padding:"8px 0", borderRadius:10, cursor:"pointer", fontSize:13, fontWeight:ehHoje?800:500,
                border: ehHoje ? `1.5px solid ${C.primary}` : "1.5px solid transparent",
                background: ehSel ? C.primary : "transparent", color: ehSel ? "#fff" : C.text }}>
              {d}
              {tem && <span style={{ position:"absolute", bottom:2, left:"50%", transform:"translateX(-50%)", width:5, height:5, borderRadius:99, background: ehSel ? "#fff" : C.accent }} />}
            </button>
          );
        })}
      </div>
      <div style={{ marginTop:14, borderTop:`1px solid ${C.border}`, paddingTop:12 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
          <strong style={{ fontSize:13, color:C.text }}>Dia {fmtDia(sel)}</strong>
          {!form && <button onClick={()=>setForm({ titulo:"", hora:"", nota:"" })} style={{ ...btn, background:C.primary, color:"#fff", border:"none", fontWeight:700, fontSize:13 }}>+ Evento</button>}
        </div>
        {doDia.length === 0 && !form && <p style={{ margin:0, fontSize:13, color:C.muted }}>Sem eventos neste dia.</p>}
        {doDia.map(e => (
          <div key={e.id} style={{ display:"flex", justifyContent:"space-between", gap:8, padding:"8px 0", borderBottom:`1px solid ${C.border}` }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:14, fontWeight:700, color:C.text, wordBreak:"break-word" }}>{e.hora ? e.hora.slice(0,5)+" · " : ""}{e.titulo}</div>
              {e.nota && <div style={{ fontSize:12, color:C.muted, wordBreak:"break-word" }}>{e.nota}</div>}
              <div style={{ fontSize:11, color:C.muted }}>por {e.criado_por || "?"}</div>
            </div>
            <div style={{ display:"flex", gap:6, flexShrink:0 }}>
              <button aria-label="Editar evento" onClick={()=>setForm({ id:e.id, titulo:e.titulo, hora:e.hora?e.hora.slice(0,5):"", nota:e.nota||"" })} style={btn}>✏️</button>
              <button aria-label="Apagar evento" onClick={()=>apagar(e)} style={btn}>🗑️</button>
            </div>
          </div>
        ))}
        {form && (
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:8 }}>
            <input placeholder="O que vai acontecer? (ex: Jantar)" maxLength={80} value={form.titulo} onChange={e=>setForm({ ...form, titulo:e.target.value })} style={inp} />
            <input type="time" aria-label="Hora" value={form.hora} onChange={e=>setForm({ ...form, hora:e.target.value })} style={inp} />
            <input placeholder="Nota (opcional)" maxLength={300} value={form.nota} onChange={e=>setForm({ ...form, nota:e.target.value })} style={inp} />
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={()=>setForm(null)} style={{ ...btn, flex:1, padding:"10px" }}>Cancelar</button>
              <button onClick={guardar} disabled={aGuardar || !form.titulo.trim()} style={{ ...btn, flex:2, padding:"10px", background:C.primary, color:"#fff", border:"none", fontWeight:700, opacity:(aGuardar||!form.titulo.trim())?0.5:1 }}>{aGuardar ? "A guardar…" : "Guardar"}</button>
            </div>
          </div>
        )}
      </div>
      {proximos.length > 0 && (
        <div style={{ marginTop:14, borderTop:`1px solid ${C.border}`, paddingTop:12 }}>
          <strong style={{ fontSize:13, color:C.text }}>Próximos eventos</strong>
          {proximos.map(e => (
            <div key={e.id} onClick={()=>{ const [y,m] = e.data.split("-"); setMes(new Date(+y, +m-1, 1)); setSel(e.data); setForm(null); }}
              style={{ display:"flex", gap:10, padding:"6px 0", fontSize:13, color:C.text, cursor:"pointer" }}>
              <span style={{ color:C.muted, minWidth:78 }}>{fmtDia(e.data)}{e.hora ? " "+e.hora.slice(0,5) : ""}</span>
              <span style={{ fontWeight:600 }}>{e.titulo}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Resumo({ souDono, monthTxs, txs, receitas, despesas, casaCodigo, username, fechos, ultimoFecho, onFechar, fixas, eventos, onEventos }) {
  const saldo = receitas - despesas;
  const gastoCartao = useMemo(() => {
    const periodo = txs.filter(t => t.pago_cartao && (!ultimoFecho || new Date(t.created_at) > new Date(ultimoFecho.created_at)));
    return periodo.reduce((s,t)=>s+parseFloat(t.valor),0);
  }, [txs, ultimoFecho]);
  // Previsão: soma as despesas/receitas fixas ativas cujo dia ainda não chegou
  // este mês (ainda não foram lançadas) para estimar o saldo no fim do mês.
  const previsao = useMemo(() => {
    const hoje = new Date().getDate();
    const porLancar = (fixas||[]).filter(f => f.ativo && f.dia_mes > hoje);
    const falta = porLancar.reduce((s,f) => s + (f.tipo==="receita" ? parseFloat(f.valor) : -parseFloat(f.valor)), 0);
    return { falta, itens: porLancar };
  }, [fixas]);
  const [membros, setMembros] = useState([]);
  const [convite, setConvite] = useState(null);
  const [aGerar, setAGerar] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [membroSel, setMembroSel] = useState(null);
  const [tempPw, setTempPw] = useState("");
  const [aProcessar, setAProcessar] = useState(false);
  async function reporPassword() {
    setAProcessar(true);
    const { data, error } = await supabase.rpc("repor_password_membro", { p_utilizador_id: membroSel.id });
    setAProcessar(false);
    if (error) { alert(error.message); return; }
    setTempPw(data);
  }
  async function removerSel() {
    if (!window.confirm(`Remover o membro "${membroSel.username}"? Esta ação não pode ser desfeita.`)) return;
    setAProcessar(true);
    const { error } = await supabase.rpc("remover_membro", { p_utilizador_id: membroSel.id });
    setAProcessar(false);
    if (error) { alert("Erro ao remover membro: " + error.message); return; }
    setMembros(prev => prev.filter(x => x.id !== membroSel.id));
    setMembroSel(null);
  }
  function mensagemConvite() {
    return `🐷 Convite para o Mealheiro\n\n${username} convidou-te para a conta dele no Mealheiro (finanças e compras em família).\n\n1️⃣ Abre: ${window.location.origin}\n2️⃣ Toca em "Juntar a uma casa existente"\n3️⃣ Escolhe um utilizador e uma password e usa este código de convite:\n\n🔑 ${convite}\n\n⏳ Válido durante 48h e só pode ser usado uma vez.\n\n📲 Dica: no iPhone (Safari) toca em Partilhar → "Adicionar ao ecrã principal". No Android (Chrome) toca em ⋮ → "Instalar aplicação".`;
  }
  function partilharWhatsApp() { window.open(`https://wa.me/?text=${encodeURIComponent(mensagemConvite())}`, "_blank", "noopener"); }
  async function copiarConvite() {
    try { await navigator.clipboard.writeText(mensagemConvite()); setCopiado(true); setTimeout(()=>setCopiado(false), 2000); }
    catch { alert(mensagemConvite()); }
  }
  async function partilharNativo() { try { await navigator.share({ title:"Convite Mealheiro", text:mensagemConvite() }); } catch {} }
  async function gerarConvite() {
    setAGerar(true);
    const { data, error } = await supabase.rpc("novo_convite");
    setAGerar(false);
    if (error) { alert(error.message); return; }
    setConvite(data);
  }
  const [showFechar, setShowFechar] = useState(false);
  const [nomeFecho, setNomeFecho] = useState("");
  const [fechando, setFechando] = useState(false);
  const [mostrarHistoricoFechos, setMostrarHistoricoFechos] = useState(false);

  const inicioLabel = ultimoFecho
    ? new Date(ultimoFecho.created_at).toLocaleString("pt-PT", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" })
    : null;
  const nomeFechoSugerido = `Até ${new Date().toLocaleDateString("pt-PT")}`;

  async function confirmarFechar() {
    setFechando(true);
    const ok = await onFechar(nomeFecho.trim() || nomeFechoSugerido);
    setFechando(false);
    if (ok) { setShowFechar(false); setNomeFecho(""); }
  }
  const [valoresVisiveis, setValoresVisiveis] = useState(() => {
    try { return localStorage.getItem("ml_valores_visiveis") === "sim"; } catch { return false; }
  });
  function alternarValores() {
    setValoresVisiveis(v => {
      const novo = !v;
      try { localStorage.setItem("ml_valores_visiveis", novo ? "sim" : "nao"); } catch {}
      return novo;
    });
  }
  const mostrar = v => valoresVisiveis ? fmt(v) : "•••••";

  useEffect(() => {
    if (!casaCodigo) return;
    function carregar() {
      supabase.from("utilizadores").select("*").eq("casa_codigo", casaCodigo).then(({ data }) => setMembros(data || []));
    }
    carregar();
    const channel = supabase.channel(`membros-${casaCodigo}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "utilizadores", filter: `casa_codigo=eq.${casaCodigo}` }, carregar)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [casaCodigo]);

  const contrib = useMemo(() => {
    const m = {};
    membros.forEach(mb => { m[mb.username] = monthTxs.filter(t=>t.tipo==="receita"&&t.pessoa===mb.username).reduce((s,t)=>s+parseFloat(t.valor),0); });
    return m;
  }, [monthTxs, membros]);
  const totalContrib = Object.values(contrib).reduce((s,v)=>s+v,0);

  const expByCat = useMemo(() => {
    const m={};
    monthTxs.filter(t=>t.tipo==="despesa").forEach(t=>{m[t.categoria]=(m[t.categoria]||0)+parseFloat(t.valor);});
    return Object.entries(m).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
  }, [monthTxs]);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
      <Calendario eventos={eventos} casaCodigo={casaCodigo} username={username} onChanged={onEventos} />
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:8 }}>
        <p style={{ margin:0, fontSize:12, color:C.muted }}>
          {inicioLabel ? <>Período atual: desde <strong>{inicioLabel}</strong></> : <>Período atual: desde o início</>}
        </p>
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={()=>setShowFechar(true)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:8, padding:"5px 10px", cursor:"pointer", fontSize:12, color:C.text, fontWeight:600 }}>📁 Fechar mês</button>
          <button onClick={alternarValores} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:8, padding:"5px 10px", cursor:"pointer", fontSize:12, color:C.muted, display:"flex", alignItems:"center", gap:5 }}>
            {valoresVisiveis ? "🙈 Esconder valores" : "👁 Mostrar valores"}
          </button>
        </div>
      </div>

      {showFechar && (
        <div style={{ position:"fixed", inset:0, background:"rgba(28,25,23,0.55)", zIndex:200, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }} onClick={()=>setShowFechar(false)}>
          <div style={{ background:C.surface, borderRadius:20, padding:28, width:"100%", maxWidth:360, border:`1px solid ${C.border}` }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:"0 0 4px", fontSize:17, fontWeight:800 }}>Fechar o período atual</h3>
            <p style={{ margin:"0 0 16px", fontSize:12, color:C.muted }}>Guarda o resumo de {inicioLabel?`${inicioLabel} até hoje`:"até hoje"} e começa um período novo, do zero.</p>
            <div style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderTop:`1px solid ${C.faint}`, borderBottom:`1px solid ${C.faint}`, marginBottom:16, fontSize:14 }}>
              <span style={{ color:C.income, fontWeight:700 }}>+{fmt(receitas)}</span>
              <span style={{ color:C.expense, fontWeight:700 }}>-{fmt(despesas)}</span>
              <span style={{ color:saldo>=0?C.income:C.expense, fontWeight:800 }}>= {fmt(saldo)}</span>
            </div>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Nome deste período (opcional)</label>
            <input value={nomeFecho} onChange={e=>setNomeFecho(e.target.value)} placeholder={nomeFechoSugerido} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none", marginBottom:18 }} />
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={()=>setShowFechar(false)} style={{ flex:1, padding:"11px 0", borderRadius:10, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontWeight:600 }}>Cancelar</button>
              <button onClick={confirmarFechar} disabled={fechando} style={{ flex:2, padding:"11px 0", borderRadius:10, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:14, opacity:fechando?0.7:1 }}>{fechando?"A fechar…":"Fechar e guardar"}</button>
            </div>
          </div>
        </div>
      )}

      <Card style={{ padding:"22px 20px", textAlign:"center", cursor:"pointer", background:saldo>=0?C.income+"14":C.expense+"14", border:`1.5px solid ${saldo>=0?C.income:C.expense}40` }} onClick={alternarValores}>
        <p style={{ margin:"0 0 6px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>💰 Saldo do período {saldo>=0?"🎉":"😅"}</p>
        <p style={{ margin:0, fontSize:36, fontWeight:800, color:saldo>=0?C.income:C.expense, letterSpacing:"-1px" }}>{mostrar(saldo)}</p>
      </Card>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        {[{l:"Receitas",v:receitas,c:C.income,icon:"↑"},{l:"Despesas",v:despesas,c:C.expense,icon:"↓"}].map(({l,v,c,icon})=>(
          <Card key={l} style={{ padding:"14px 16px", cursor:"pointer" }} onClick={alternarValores}>
            <p style={{ margin:"0 0 4px", fontSize:10, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>{icon} {l}</p>
            <p style={{ margin:0, fontSize:18, fontWeight:800, color:c, letterSpacing:"-0.5px" }}>{mostrar(v)}</p>
          </Card>
        ))}
      </div>

      {gastoCartao > 0 && (
        <Card style={{ padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <span style={{ fontSize:13, color:C.muted }}>🍽️ Gasto no cartão refeição este período</span>
          <span style={{ fontWeight:700, fontSize:14, color:C.accent }}>{mostrar(gastoCartao)}</span>
        </Card>
      )}

      {previsao.itens.length > 0 && (
        <Card style={{ padding:"14px 16px" }}>
          <p style={{ margin:"0 0 4px", fontSize:12, color:C.muted }}>
            🔮 Com as {previsao.itens.length} despesa{previsao.itens.length>1?"s":""}/receita{previsao.itens.length>1?"s":""} fixa{previsao.itens.length>1?"s":""} que ainda falta{previsao.itens.length>1?"m":""} lançar este mês, prevês ficar com
          </p>
          <p style={{ margin:0, fontSize:20, fontWeight:800, color:(saldo+previsao.falta)>=0?C.income:C.expense }}>{mostrar(saldo+previsao.falta)}</p>
        </Card>
      )}

      <Card style={{ padding:"12px 18px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}>
          <div>
            <p style={{ margin:0, fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Convidar membro</p>
            {!souDono ? <p style={{ margin:"4px 0 0", fontSize:13, color:C.muted }}>Só o dono da conta pode convidar pessoas.</p>
              : convite ? <><p style={{ margin:"4px 0 0", fontSize:20, fontWeight:800, letterSpacing:3, color:C.text }}>{convite}</p><p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>Válido 48h e só serve uma vez.</p><div style={{ display:"flex", flexWrap:"wrap", gap:6, marginTop:10 }}><button onClick={partilharWhatsApp} style={{ padding:"7px 12px", borderRadius:9, border:"none", background:"#25D366", color:"#fff", cursor:"pointer", fontSize:12.5, fontWeight:700 }}>💬 Enviar por WhatsApp</button>{typeof navigator!=="undefined" && navigator.share && <button onClick={partilharNativo} style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontSize:12.5, fontWeight:600 }}>↗ Partilhar</button>}<button onClick={copiarConvite} style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontSize:12.5, fontWeight:600 }}>{copiado?"✓ Copiado":"📋 Copiar mensagem"}</button></div></>
              : <p style={{ margin:"4px 0 0", fontSize:13, color:C.muted }}>Gera um código de convite para adicionar alguém à tua conta.</p>}
          </div>
          {souDono && <button onClick={gerarConvite} disabled={aGerar} style={{ padding:"7px 14px", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontSize:13, fontWeight:600 }}>{aGerar?"…":convite?"Novo código":"Gerar código"}</button>}
        </div>
        {membros.length > 0 && (
          <div style={{ marginTop:8, display:"flex", flexWrap:"wrap", gap:6 }}>
            {membros.map(m => (
              <span key={m.id} onClick={() => { if (!souDono || m.username === username) return; setTempPw(""); setMembroSel(m); }} style={{ fontSize:12, color:C.muted, background:C.faint, borderRadius:99, padding:"3px 10px", cursor: (!souDono||m.username===username)?"default":"pointer", border:`1px solid ${C.border}` }}>
                👤 {m.username}{souDono && m.username !== username ? " ⋯" : ""}
              </span>
            ))}
            {membroSel && (
              <div style={{ position:"fixed", inset:0, background:"rgba(28,25,23,0.6)", zIndex:300, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
                <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:20, padding:24, width:"100%", maxWidth:380, boxSizing:"border-box" }}>
                  <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800, color:C.text }}>👤 {membroSel.username}</h3>
                  {!tempPw ? (<>
                    <p style={{ margin:"0 0 14px", fontSize:13, color:C.muted, lineHeight:1.5 }}>Se esta pessoa perdeu a password, gera uma temporária e dá-lha. Ela deve mudá-la depois com o código de recuperação.</p>
                    <button onClick={reporPassword} disabled={aProcessar} style={{ width:"100%", padding:"12px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, marginBottom:8 }}>{aProcessar?"…":"🔑 Repor password"}</button>
                    <button onClick={removerSel} disabled={aProcessar} style={{ width:"100%", padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.expense}`, background:"none", color:C.expense, cursor:"pointer", fontWeight:600, marginBottom:8 }}>Remover da conta</button>
                    <button onClick={()=>setMembroSel(null)} style={{ width:"100%", padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontWeight:600 }}>Cancelar</button>
                  </>) : (<>
                    <p style={{ margin:"0 0 6px", fontSize:13, color:C.muted, lineHeight:1.5 }}>Password temporária de {membroSel.username} (aparece só agora). Todas as sessões dessa pessoa foram terminadas.</p>
                    <div style={{ fontSize:24, fontWeight:800, letterSpacing:2, textAlign:"center", color:C.text, background:C.faint, borderRadius:12, padding:"14px 8px", margin:"10px 0 14px", userSelect:"all" }}>{tempPw}</div>
                    <button onClick={()=>{ try { navigator.clipboard.writeText(tempPw); } catch {} }} style={{ width:"100%", padding:"11px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.text, cursor:"pointer", fontWeight:600, marginBottom:8 }}>📋 Copiar</button>
                    <button onClick={()=>{ setTempPw(""); setMembroSel(null); }} style={{ width:"100%", padding:"12px 0", borderRadius:12, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700 }}>Fechar</button>
                  </>)}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {membros.length > 1 && (
        <Card>
          <p style={{ margin:"0 0 12px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Contribuições este mês</p>
          {membros.map((mb,i)=>{
            const v=contrib[mb.username]||0;
            const pct=totalContrib>0?(v/totalContrib)*100:0;
            const color=CAT_COLORS[i%CAT_COLORS.length];
            return (
              <div key={mb.username} style={{ marginBottom:10 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <div style={{ width:24, height:24, borderRadius:"50%", background:color+"22", border:`2px solid ${color}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color }}>{mb.username[0].toUpperCase()}</div>
                    <span style={{ fontSize:14, fontWeight:600 }}>{mb.username}</span>
                    {mb.username===username && <span style={{ fontSize:10, fontWeight:700, background:color+"22", color, borderRadius:6, padding:"1px 6px" }}>Tu</span>}
                  </div>
                  <span style={{ fontSize:14, fontWeight:700, color }}>{mostrar(v)}</span>
                </div>
                <ProgressBar pct={pct} color={color} height={5} />
              </div>
            );
          })}
          {totalContrib===0 && <p style={{ color:C.muted, fontSize:13, textAlign:"center" }}>Nenhuma receita este mês.</p>}
        </Card>
      )}

      {expByCat.length > 0 && (
        <Card>
          <p style={{ margin:"0 0 14px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Despesas por categoria</p>
          <div style={{ display:"flex", gap:16, alignItems:"center" }}>
            <ResponsiveContainer width={130} height={130}>
              <PieChart><Pie data={expByCat} cx="50%" cy="50%" innerRadius={35} outerRadius={62} paddingAngle={2} dataKey="value" strokeWidth={0}>{expByCat.map((_,i)=><Cell key={i} fill={CAT_COLORS[i%CAT_COLORS.length]} />)}</Pie></PieChart>
            </ResponsiveContainer>
            <div style={{ flex:1 }}>
              {expByCat.map((item,i)=>(
                <div key={item.name} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:7 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                    <div style={{ width:8, height:8, borderRadius:"50%", background:CAT_COLORS[i%CAT_COLORS.length] }} />
                    <span style={{ fontSize:13, color:C.muted }}>{item.name}</span>
                  </div>
                  <span style={{ fontSize:13, fontWeight:700 }}>{fmt(item.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <Card>
        <p style={{ margin:"0 0 12px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Últimas transações</p>
        {monthTxs.length===0
          ? <p style={{ color:C.muted, fontSize:13, textAlign:"center", padding:"16px 0" }}>Nenhuma transação neste período.</p>
          : monthTxs.slice(0,6).map(t=>(
            <div key={t.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 0", borderBottom:`1px solid ${C.faint}` }}>
              <div style={{ width:36, height:36, borderRadius:10, background:t.tipo==="receita"?C.income+"18":C.expense+"18", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><IconTx tipo={t.tipo} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <p style={{ margin:0, fontSize:14, fontWeight:500, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{t.descricao||t.categoria}</p>
                <p style={{ margin:"1px 0 0", fontSize:11, color:C.muted }}>{t.categoria} · {t.data} · <strong>{t.pessoa||""}</strong></p>
              </div>
              <span style={{ fontWeight:800, fontSize:14, color:t.tipo==="receita"?C.income:C.expense, flexShrink:0 }}>{t.tipo==="receita"?"+":"-"}{fmt(t.valor)}</span>
            </div>
          ))
        }
      </Card>

      {fechos.length > 0 && (
        <>
          <button onClick={()=>setMostrarHistoricoFechos(s=>!s)} style={{ width:"100%", padding:"10px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13, fontWeight:600 }}>
            {mostrarHistoricoFechos ? "Esconder meses fechados" : `Ver meses fechados (${fechos.length})`}
          </button>
          {mostrarHistoricoFechos && (
            <Card>
              {fechos.map(f => (
                <div key={f.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:`1px solid ${C.faint}` }}>
                  <div>
                    <p style={{ margin:0, fontSize:14, fontWeight:600 }}>{f.nome}</p>
                    <p style={{ margin:"1px 0 0", fontSize:11, color:C.muted }}>{f.data_inicio ? `${new Date(f.data_inicio).toLocaleDateString("pt-PT")} — ` : "até "}{new Date(f.data_fim).toLocaleDateString("pt-PT")} · fechado por {f.criado_por}</p>
                  </div>
                  <span style={{ fontWeight:800, fontSize:14, color:parseFloat(f.saldo)>=0?C.income:C.expense }}>{fmt(f.saldo)}</span>
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Transacoes({ txs, onDelete, onEdit, fechos, ultimoFecho }) {
  // Por omissão só mostra o período atual (desde o último "fechar mês") — os
  // meses fechados ficam acessíveis aqui, mas escolhidos explicitamente.
  const [periodo, setPeriodo] = useState("atual");
  const [filtro, setFiltro] = useState("todos");
  const [categoria, setCategoria] = useState("todas");
  const [pessoa, setPessoa] = useState("todas");
  const [search, setSearch] = useState("");

  const txsPeriodo = useMemo(() => {
    if (periodo === "todos") return txs;
    // Compara por instante exato (created_at) — não só pela data do dia — para
    // uma transação criada no mesmo dia de um fecho cair no lado certo do corte.
    if (periodo === "atual") return ultimoFecho ? txs.filter(t => new Date(t.created_at) > new Date(ultimoFecho.created_at)) : txs;
    const i = fechos.findIndex(f => String(f.id) === periodo);
    if (i === -1) return txs;
    const f = fechos[i];
    const anterior = fechos[i+1]; // fechos vem ordenado do mais recente para o mais antigo
    return txs.filter(t => new Date(t.created_at) <= new Date(f.created_at) && (!anterior || new Date(t.created_at) > new Date(anterior.created_at)));
  }, [txs, periodo, ultimoFecho, fechos]);

  const categorias = useMemo(() => [...new Set(txs.map(t=>t.categoria))].sort(), [txs]);
  const pessoas = useMemo(() => [...new Set(txs.map(t=>t.pessoa).filter(Boolean))].sort(), [txs]);

  const lista = txsPeriodo.filter(t =>
    (filtro==="todos"||t.tipo===filtro) &&
    (categoria==="todas"||t.categoria===categoria) &&
    (pessoa==="todas"||t.pessoa===pessoa) &&
    (!search||(t.descricao+t.categoria).toLowerCase().includes(search.toLowerCase()))
  );
  const selectStyle = { padding:"7px 10px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:12, cursor:"pointer" };

  return (
    <Card>
      {fechos.length > 0 && (
        <div style={{ marginBottom:10 }}>
          <select value={periodo} onChange={e=>setPeriodo(e.target.value)} style={{ ...selectStyle, width:"100%", fontWeight:600 }}>
            <option value="atual">📁 Período atual</option>
            <option value="todos">Todo o histórico</option>
            {fechos.map(f=><option key={f.id} value={String(f.id)}>{f.nome}</option>)}
          </select>
        </div>
      )}
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:10 }}>
        <button onClick={()=>exportarCSV(lista)} disabled={lista.length===0} style={{ background:"none", border:`1.5px solid ${C.border}`, borderRadius:9, padding:"6px 12px", cursor:lista.length===0?"default":"pointer", fontSize:12, color:C.muted, fontWeight:600, opacity:lista.length===0?0.5:1 }}>⬇️ Exportar CSV</button>
      </div>
      <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar…" style={{ flex:1, minWidth:140, padding:"8px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
        {["todos","receita","despesa"].map(f=>(
          <button key={f} onClick={()=>setFiltro(f)} style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${filtro===f?C.primary:C.border}`, background:filtro===f?C.primary:"none", color:filtro===f?C.onPrimary:C.muted, cursor:"pointer", fontSize:12, fontWeight:600 }}>{f==="todos"?"Todos":f==="receita"?"Receitas":"Despesas"}</button>
        ))}
      </div>
      <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap" }}>
        <select value={categoria} onChange={e=>setCategoria(e.target.value)} style={selectStyle}>
          <option value="todas">Todas as categorias</option>
          {categorias.map(c=><option key={c} value={c}>{c}</option>)}
        </select>
        {pessoas.length > 1 && (
          <select value={pessoa} onChange={e=>setPessoa(e.target.value)} style={selectStyle}>
            <option value="todas">Todos</option>
            {pessoas.map(p=><option key={p} value={p}>{p}</option>)}
          </select>
        )}
        {(categoria!=="todas"||pessoa!=="todas"||filtro!=="todos") && (
          <button onClick={()=>{setCategoria("todas");setPessoa("todas");setFiltro("todos");}} style={{ ...selectStyle, color:C.muted, cursor:"pointer" }}>Limpar filtros</button>
        )}
      </div>
      {lista.length===0
        ? <p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Nenhuma transação encontrada.</p>
        : lista.map(t=>(
          <div key={t.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:`1px solid ${C.faint}` }}>
            <div style={{ width:36, height:36, borderRadius:10, background:t.tipo==="receita"?C.income+"18":C.expense+"18", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><IconTx tipo={t.tipo} /></div>
            <div style={{ flex:1, minWidth:0 }}>
              <p style={{ margin:0, fontSize:14, fontWeight:500 }}>{t.descricao||t.categoria}{t.fixa_id&&<span title="Lançada automaticamente (despesa fixa)" style={{marginLeft:5}}>🔁</span>}{t.pago_cartao&&<span title="Paga com o cartão refeição — não conta para as contas da família" style={{marginLeft:5}}>🍽️</span>}</p>
              <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>{t.categoria} · {t.data} · <strong>{t.pessoa||""}</strong>{t.pago_cartao&&<span style={{color:C.accent}}> · cartão refeição</span>}</p>
            </div>
            <span style={{ fontWeight:800, fontSize:14, color:t.tipo==="receita"?C.income:C.expense, marginRight:8, flexShrink:0 }}>{t.tipo==="receita"?"+":"-"}{fmt(t.valor)}</span>
            <button onClick={()=>onEdit(t)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12, flexShrink:0 }}>✎</button>
            <button onClick={()=>onDelete(t.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12, flexShrink:0, marginLeft:4 }}>✕</button>
          </div>
        ))
      }
    </Card>
  );
}

function Orcamentos({ monthTxs, budgets, onSave }) {
  const getLimit = cat => { const b=budgets.find(b=>b.categoria===cat); return b?parseFloat(b.limite):0; };
  const [locals, setLocals] = useState({});
  // Se outra pessoa mudar um orçamento, esquece o valor que estava a ser editado
  // localmente para o input voltar a refletir o que está guardado.
  useEffect(() => { setLocals({}); }, [budgets]);
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
      <p style={{ margin:"0 0 8px", color:C.muted, fontSize:13 }}>Define limites mensais por categoria.</p>
      {CATEGORIAS.despesa.map((cat,i)=>{
        const spent=monthTxs.filter(t=>t.tipo==="despesa"&&t.categoria===cat).reduce((s,t)=>s+parseFloat(t.valor),0);
        const limit=locals[cat]!==undefined?locals[cat]:getLimit(cat);
        const pct=limit>0?(spent/limit)*100:0;
        const over=limit>0&&spent>limit;
        const color=over?C.expense:CAT_COLORS[i%CAT_COLORS.length];
        return (
          <Card key={cat} style={{ padding:"14px 18px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
              <span style={{ fontSize:14, fontWeight:600 }}>{cat}</span>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                <span style={{ fontSize:13, color:over?C.expense:C.muted }}>{fmt(spent)}</span>
                <span style={{ color:C.border }}>/</span>
                <input type="number" value={limit||""} placeholder="sem limite" onChange={e=>setLocals(l=>({...l,[cat]:parseFloat(e.target.value)||0}))} onBlur={()=>{if(locals[cat]!==undefined)onSave(cat,locals[cat]);}} style={{ width:85, padding:"5px 8px", borderRadius:8, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, textAlign:"right", outline:"none" }} />
                <span style={{ fontSize:12, color:C.muted }}>€</span>
              </div>
            </div>
            <ProgressBar pct={pct} color={color} />
            {over&&<p style={{ margin:"5px 0 0", fontSize:11, color:C.expense, fontWeight:600 }}>⚠ Excedido em {fmt(spent-limit)}</p>}
          </Card>
        );
      })}
    </div>
  );
}

function DespesasFixas({ fixas, onAdd, onToggle, onDelete }) {
  const [showAdd, setShowAdd] = useState(false);
  const [f, setF] = useState({ tipo:"despesa", valor:"", categoria:"Habitação", descricao:"", diaMes:"1", pessoa:"" });
  const [saving, setSaving] = useState(false);

  async function guardar() {
    if (!f.valor || isNaN(parseFloat(f.valor)) || !f.diaMes) return;
    setSaving(true);
    await onAdd({
      tipo: f.tipo, valor: parseFloat(f.valor), categoria: f.categoria,
      descricao: f.descricao || null, dia_mes: Math.min(28, Math.max(1, parseInt(f.diaMes) || 1)),
      pessoa: f.pessoa.trim() || null,
    });
    setF({ tipo:"despesa", valor:"", categoria:"Habitação", descricao:"", diaMes:"1", pessoa:"" });
    setShowAdd(false);
    setSaving(false);
  }

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <p style={{ margin:0, color:C.muted, fontSize:13 }}>Despesas e receitas que se repetem todo o mês — lançam-se sozinhas.</p>
        <button onClick={()=>setShowAdd(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13 }}>+ Nova</button>
      </div>

      {showAdd && (
        <Card style={{ marginBottom:16 }}>
          <h4 style={{ margin:"0 0 14px", fontSize:15, fontWeight:700 }}>Nova despesa/receita fixa</h4>
          <div style={{ display:"flex", gap:8, marginBottom:12 }}>
            {[["despesa","Despesa"],["receita","Receita"]].map(([val,label])=>(
              <button key={val} onClick={()=>setF(p=>({...p,tipo:val,categoria:CATEGORIAS[val][0]}))} style={{ flex:1, padding:"9px 0", borderRadius:10, border:`1.5px solid ${f.tipo===val?C.primary:C.border}`, background:f.tipo===val?C.primary:"none", color:f.tipo===val?C.onPrimary:C.muted, cursor:"pointer", fontWeight:700, fontSize:13, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}><IconTx tipo={val} size={14} cor={f.tipo===val?C.onPrimary:(val==="receita"?C.income:C.expense)} />{label}</button>
            ))}
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Descrição</label>
            <input value={f.descricao} onChange={e=>setF(p=>({...p,descricao:e.target.value}))} placeholder="Ex: Renda da casa" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8, marginBottom:12 }}>
            <div style={{ flex:1 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Valor (€)</label>
              <input type="number" value={f.valor} onChange={e=>setF(p=>({...p,valor:e.target.value}))} placeholder="0,00" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
            </div>
            <div style={{ width:110 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Dia do mês</label>
              <input type="number" min="1" max="28" value={f.diaMes} onChange={e=>setF(p=>({...p,diaMes:e.target.value}))} style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
            </div>
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Categoria</label>
            <select value={f.categoria} onChange={e=>setF(p=>({...p,categoria:e.target.value}))} style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14 }}>
              {CATEGORIAS[f.tipo].map(c=><option key={c}>{c}</option>)}
            </select>
          </div>
          <div style={{ marginBottom:16 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Pessoa (opcional)</label>
            <input value={f.pessoa} onChange={e=>setF(p=>({...p,pessoa:e.target.value}))} placeholder="Ex: Luis" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowAdd(false)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={guardar} disabled={saving} style={{ flex:2, padding:"9px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, opacity:saving?0.7:1 }}>{saving?"A guardar…":"Guardar"}</button>
          </div>
        </Card>
      )}

      {fixas.length===0 && !showAdd && <p style={{ color:C.muted, textAlign:"center", padding:"30px 0", fontSize:13 }}>Nenhuma despesa fixa ainda.</p>}
      {fixas.map(fx=>{
        const hoje = new Date().getDate();
        let diasProximos = fx.dia_mes - hoje;
        if (diasProximos < 0) diasProximos += 30;
        const proximaLabel = diasProximos===0 ? "📅 hoje" : diasProximos===1 ? "📅 amanhã" : `📅 em ${diasProximos} dias`;
        return (
        <Card key={fx.id} style={{ marginBottom:10, padding:"14px 18px", opacity:fx.ativo?1:0.5 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div>
              <p style={{ margin:0, fontSize:14, fontWeight:700 }}>{fx.descricao||fx.categoria}</p>
              <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>{fx.categoria} · dia {fx.dia_mes} · {fx.pessoa||"qualquer um"}{!fx.ativo&&" · pausada"}{fx.ativo&&<span style={{ marginLeft:6, color:diasProximos<=2?C.accent:C.muted, fontWeight:diasProximos<=2?700:400 }}>· {proximaLabel}</span>}</p>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontWeight:800, fontSize:14, color:fx.tipo==="receita"?C.income:C.expense }}>{fx.tipo==="receita"?"+":"-"}{fmt(fx.valor)}</span>
              <button onClick={()=>onToggle(fx.id,!fx.ativo)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12 }}>{fx.ativo?"Pausar":"Retomar"}</button>
              <button onClick={()=>onDelete(fx.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12 }}>✕</button>
            </div>
          </div>
        </Card>
        );
      })}
    </div>
  );
}

function Metas({ goals, onAdd, onUpdate, onDelete }) {
  const [showAdd, setShowAdd] = useState(false);
  const [f, setF] = useState({nome:"",objetivo:"",atual:"",prazo:""});
  const [deposits, setDeposits] = useState({});
  const [saving, setSaving] = useState(false);
  async function addGoal() { if(!f.nome||!f.objetivo) return; setSaving(true); await onAdd({nome:f.nome,objetivo:parseFloat(f.objetivo),atual:parseFloat(f.atual)||0,prazo:f.prazo||null}); setF({nome:"",objetivo:"",atual:"",prazo:""}); setShowAdd(false); setSaving(false); }
  async function deposit(goal) { const amt=parseFloat(deposits[goal.id]); if(!amt) return; const novo=Math.min(parseFloat(goal.atual)+amt,parseFloat(goal.objetivo)); await onUpdate(goal.id,{atual:novo}); setDeposits(d=>({...d,[goal.id]:""})); }
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <p style={{ margin:0, color:C.muted, fontSize:13 }}>Metas de poupança da família.</p>
        <button onClick={()=>setShowAdd(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13 }}>+ Nova Meta</button>
      </div>
      {showAdd && (
        <Card style={{ marginBottom:16 }}>
          <h4 style={{ margin:"0 0 14px", fontSize:15, fontWeight:700 }}>Nova Meta de Poupança</h4>
          {[{l:"Nome",k:"nome",t:"text",ph:"Ex: Férias no Algarve"},{l:"Objetivo (€)",k:"objetivo",t:"number",ph:"3000"},{l:"Já poupado (€)",k:"atual",t:"number",ph:"0"},{l:"Prazo",k:"prazo",t:"date"}].map(({l,k,t,ph})=>(
            <div key={k} style={{ marginBottom:12 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>{l}</label>
              <input type={t} placeholder={ph} value={f[k]} onChange={e=>setF(p=>({...p,[k]:e.target.value}))} style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
            </div>
          ))}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowAdd(false)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={addGoal} disabled={saving} style={{ flex:2, padding:"9px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, opacity:saving?0.7:1 }}>{saving?"A guardar…":"Guardar"}</button>
          </div>
        </Card>
      )}
      {goals.length===0&&!showAdd&&<p style={{ color:C.muted, textAlign:"center", padding:"30px 0", fontSize:13 }}>Nenhuma meta ainda.</p>}
      {goals.map((goal,i)=>{
        const pct=Math.round((parseFloat(goal.atual)/parseFloat(goal.objetivo))*100);
        const done=pct>=100;
        const color=done?C.income:CAT_COLORS[i%CAT_COLORS.length];
        return (
          <Card key={goal.id} style={{ marginBottom:12 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
              <div><p style={{ margin:0, fontSize:15, fontWeight:700 }}>{goal.nome}</p>{goal.prazo&&<p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>Prazo: {goal.prazo}</p>}</div>
              <div style={{ textAlign:"right" }}><p style={{ margin:0, fontSize:16, fontWeight:800, color }}>{pct}%</p><p style={{ margin:"1px 0 0", fontSize:11, color:C.muted }}>{fmt(goal.atual)} / {fmt(goal.objetivo)}</p></div>
            </div>
            <ProgressBar pct={pct} color={color} height={8} />
            {done?<p style={{ margin:"10px 0 0", fontSize:13, color:C.income, fontWeight:700 }}>🎉 Meta atingida!</p>:(
              <div style={{ display:"flex", gap:8, marginTop:12 }}>
                <input type="number" placeholder="Adicionar €" value={deposits[goal.id]||""} onChange={e=>setDeposits(d=>({...d,[goal.id]:e.target.value}))} style={{ flex:1, padding:"8px 10px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
                <button onClick={()=>deposit(goal)} style={{ padding:"8px 16px", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:600, fontSize:13 }}>+ Poupar</button>
                <button onClick={()=>onDelete(goal.id)} style={{ padding:"8px 10px", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:12 }}>✕</button>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function ListaCompras({ lista, setLista, casaCodigo, username, customProds, setCustomProds, precos, setPrecos }) {
  const [view, setView] = useState("selecionar");
  const [search, setSearch] = useState("");
  const [catAberta, setCatAberta] = useState(null);
  const [addingTo, setAddingTo] = useState(null);
  const [novoNome, setNovoNome] = useState("");

  const listaAtiva = lista.map(r => r.produto);
  const qtdMap = useMemo(() => { const m={}; lista.forEach(r=>{ if(r.quantidade) m[r.produto]=r.quantidade; }); return m; }, [lista]);

  // Histórico de preços por produto, do mais antigo para o mais recente (já
  // vem ordenado por data da query) — usado para mostrar o último preço e
  // se subiu/desceu desde a vez anterior que foi registado.
  const precosPorProduto = useMemo(() => {
    const m = {};
    (precos||[]).forEach(p => { m[p.produto] = [...(m[p.produto]||[]), p]; });
    return m;
  }, [precos]);
  function infoPreco(produto) {
    const hist = precosPorProduto[produto];
    if (!hist || hist.length === 0) return null;
    const ultimo = parseFloat(hist[hist.length-1].preco);
    const anterior = hist.length > 1 ? parseFloat(hist[hist.length-2].preco) : null;
    const seta = anterior===null ? null : ultimo>anterior ? "↑" : ultimo<anterior ? "↓" : null;
    const cor = seta==="↑" ? C.expense : seta==="↓" ? C.income : C.muted;
    return { ultimo, seta, cor };
  }
  async function registarPreco(produto, valorStr) {
    const preco = parseFloat(String(valorStr).replace(",", "."));
    if (!preco || isNaN(preco)) return;
    const { data, error } = await supabase.from("precos_produtos").insert({ casa_codigo: casaCodigo, produto, preco, pessoa: username }).select();
    if (error) { alert("Erro ao registar preço: " + error.message); return; }
    if (data && data[0]) setPrecos(p => [...p, data[0]]);
  }

  const catalogoCompleto = useMemo(()=>{
    const base={...LISTA_PRODUTOS};
    Object.entries(customProds).forEach(([cat,prods])=>{ base[cat]=[...(base[cat]||[]),...prods]; });
    // Add any lista items not in any category to "Outros"
    const todosNosCats = Object.values(base).flat();
    const foraDosCats = listaAtiva.filter(p => !todosNosCats.includes(p));
    if (foraDosCats.length > 0) base["➕ Outros"] = [...(base["➕ Outros"]||[]), ...foraDosCats];
    return base;
  },[customProds, listaAtiva]);

  async function toggle(p) {
    if (listaAtiva.includes(p)) {
      const { error } = await supabase.from("lista_compras").delete().eq("casa_codigo", casaCodigo).eq("produto", p);
      if (error) { alert("Erro: " + error.message); return; }
      setLista(l=>l.filter(r=>r.produto!==p));
    } else {
      const { data, error } = await supabase.from("lista_compras").insert({casa_codigo:casaCodigo, produto:p, quantidade:null, adicionado_por:username}).select();
      if (error) { alert("Erro: " + error.message); return; }
      if (data && data[0]) setLista(l=>[...l, data[0]]);
    }
  }

  async function comprado(p) {
    const { error } = await supabase.from("lista_compras").delete().eq("casa_codigo", casaCodigo).eq("produto", p);
    if (error) { alert("Erro: " + error.message); return; }
    setLista(l=>l.filter(r=>r.produto!==p));
  }

  async function limpar() {
    if (window.confirm("Limpar toda a lista?")) {
      const { error } = await supabase.from("lista_compras").delete().eq("casa_codigo", casaCodigo);
      if (error) { alert("Erro: " + error.message); return; }
      setLista([]);
    }
  }

  async function atualizarQtd(p, qtd) {
    const { error } = await supabase.from("lista_compras").update({quantidade:qtd}).eq("casa_codigo", casaCodigo).eq("produto", p);
    if (error) { alert("Erro: " + error.message); return; }
    setLista(l=>l.map(r=>r.produto===p?{...r,quantidade:qtd}:r));
  }

  async function adicionarProduto(cat) {
    const n=novoNome.trim(); if(!n) return;
    const { error: erroCustom } = await supabase.from("custom_produtos").insert({casa_codigo:casaCodigo, categoria:cat, produto:n});
    if (erroCustom) { alert("Erro ao adicionar produto: " + erroCustom.message); return; }
    setCustomProds(prev=>({...prev,[cat]:[...(prev[cat]||[]),n]}));
    const { data, error } = await supabase.from("lista_compras").insert({casa_codigo:casaCodigo, produto:n, quantidade:null, adicionado_por:username}).select();
    if (error) { alert("Erro ao adicionar à lista: " + error.message); return; }
    if (data && data[0]) setLista(l=>[...l,data[0]]);
    setNovoNome(""); setAddingTo(null);
  }

  async function removerCustom(cat, prod) {
    const { error } = await supabase.from("custom_produtos").delete().eq("casa_codigo", casaCodigo).eq("categoria", cat).eq("produto", prod);
    if (error) { alert("Erro ao remover produto: " + error.message); return; }
    setCustomProds(prev=>({...prev,[cat]:(prev[cat]||[]).filter(p=>p!==prod)}));
    comprado(prod);
  }

  const produtosFiltrados = search ? Object.entries(catalogoCompleto).reduce((acc,[cat,prods])=>{ const f=prods.filter(p=>p.toLowerCase().includes(search.toLowerCase())); if(f.length) acc[cat]=f; return acc; },{}) : catalogoCompleto;

  if (view==="ir_compras") {
    const porCat = Object.entries(catalogoCompleto).reduce((acc,[cat,prods])=>{ const ativos=prods.filter(p=>listaAtiva.includes(p)); if(ativos.length) acc[cat]=ativos; return acc; },{});
    return (
      <div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <div><h2 style={{ margin:0, fontSize:17, fontWeight:800 }}>🛒 Lista de Compras</h2><p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>{lista.length} produto{lista.length!==1?"s":""} para comprar</p></div>
          <button onClick={()=>setView("selecionar")} style={{ background:"none", border:`1.5px solid ${C.border}`, borderRadius:9, padding:"7px 14px", cursor:"pointer", fontSize:13, color:C.muted, fontWeight:600 }}>← Editar</button>
        </div>
        {lista.length===0?<Card><p style={{ color:C.muted, textAlign:"center", padding:"20px 0" }}>Lista vazia!</p></Card>:Object.entries(porCat).map(([cat,prods])=>(
          <Card key={cat} style={{ marginBottom:12, padding:"14px 18px" }}>
            <p style={{ margin:"0 0 10px", fontSize:13, fontWeight:700, color:C.muted }}>{cat}</p>
            {prods.map(p=>{
              const info = infoPreco(p);
              return (
              <div key={p} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 0", borderBottom:`1px solid ${C.faint}` }}>
                <div onClick={()=>comprado(p)} style={{ width:22, height:22, borderRadius:6, border:`2px solid ${C.border}`, background:C.bg, flexShrink:0, cursor:"pointer" }} />
                <span onClick={()=>comprado(p)} style={{ fontSize:15, flex:1, cursor:"pointer" }}>{p}</span>
                {qtdMap[p] && <span style={{ fontSize:13, fontWeight:700, color:C.muted, background:C.faint, borderRadius:6, padding:"3px 10px", flexShrink:0 }}>{qtdMap[p]}</span>}
                {info && <span style={{ fontSize:12, fontWeight:700, color:info.cor, flexShrink:0 }}>{fmt(info.ultimo)}{info.seta?` ${info.seta}`:""}</span>}
                <input type="number" step="0.01" placeholder="€" onKeyDown={e=>{if(e.key==="Enter"){registarPreco(p,e.target.value);e.target.value="";e.target.blur();}}} onBlur={e=>{if(e.target.value){registarPreco(p,e.target.value);e.target.value="";}}} style={{ width:48, padding:"5px 6px", borderRadius:6, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:12, outline:"none", textAlign:"center", flexShrink:0 }} />
              </div>
              );
            })}
          </Card>
        ))}
        {lista.length>0&&<button onClick={limpar} style={{ width:"100%", marginTop:8, padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:14, fontWeight:600 }}>🗑 Limpar lista (já comprei tudo)</button>}
      </div>
    );
  }

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
        <div><h2 style={{ margin:0, fontSize:17, fontWeight:800 }}>O que está a faltar?</h2><p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>{lista.length} produto{lista.length!==1?"s":""} selecionado{lista.length!==1?"s":""}</p></div>
        {lista.length>0&&<button onClick={()=>setView("ir_compras")} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:10, padding:"10px 18px", cursor:"pointer", fontWeight:700, fontSize:13 }}>🛒 Ir às compras</button>}
      </div>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Pesquisar produto…" style={{ width:"100%", padding:"11px 14px", borderRadius:12, border:`1.5px solid ${C.border}`, background:C.surface, color:C.text, fontSize:14, marginBottom:14, outline:"none" }} />
      {Object.entries(produtosFiltrados).map(([cat,prods])=>{
        const aberta=catAberta===cat||!!search;
        const selecionados=prods.filter(p=>listaAtiva.includes(p)).length;
        return (
          <Card key={cat} style={{ marginBottom:10, padding:"0" }}>
            <div onClick={()=>!search&&setCatAberta(aberta&&!search?null:cat)} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 18px", cursor:search?"default":"pointer" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <span style={{ fontSize:16 }}>{cat.split(" ")[0]}</span>
                <span style={{ fontSize:14, fontWeight:700 }}>{cat.substring(cat.indexOf(" ")+1)}</span>
                {selecionados>0&&<span style={{ background:C.primary, color:C.onPrimary, borderRadius:99, padding:"1px 8px", fontSize:11, fontWeight:700 }}>{selecionados}</span>}
              </div>
              {!search&&<span style={{ color:C.muted, fontSize:16 }}>{aberta?"▲":"▼"}</span>}
            </div>
            {aberta&&(
              <div style={{ padding:"0 18px 14px", borderTop:`1px solid ${C.faint}` }}>
                <div style={{ display:"flex", flexWrap:"wrap", gap:8, paddingTop:12 }}>
                  {prods.map(p=>{
                    const sel=listaAtiva.includes(p);
                    const isCustom=(customProds[cat]||[]).includes(p);
                    const info=infoPreco(p);
                    return (
                      <div key={p} style={{ display:"inline-flex", alignItems:"center", gap:4 }}>
                        <div style={{ position:"relative", display:"inline-flex", alignItems:"center" }}>
                          <button onClick={()=>toggle(p)} style={{ display:"flex", flexDirection:"column", alignItems:"center", lineHeight:1.3, padding:info?"5px 13px 6px":"7px 13px", borderRadius:99, border:`1.5px solid ${sel?C.primary:C.border}`, background:sel?C.primary:C.bg, color:sel?C.onPrimary:C.text, cursor:"pointer", fontSize:13, fontWeight:sel?600:400, paddingRight:isCustom?28:13 }}>
                            <span>{sel?"✓ ":""}{p}</span>
                            {info && <span style={{ fontSize:10, fontWeight:700, color:sel?C.onPrimary+"cc":info.cor }}>{fmt(info.ultimo)}{info.seta?` ${info.seta}`:""}</span>}
                          </button>
                          {isCustom&&<button onClick={e=>{e.stopPropagation();removerCustom(cat,p);}} style={{ position:"absolute", right:6, top:"50%", transform:"translateY(-50%)", background:"none", border:"none", cursor:"pointer", color:sel?C.onPrimary+"88":C.muted, fontSize:11, padding:0 }}>✕</button>}
                        </div>
                        {sel&&<input type="text" placeholder="qtd" defaultValue={qtdMap[p]||""} onBlur={e=>atualizarQtd(p,e.target.value)} style={{ width:52, padding:"5px 7px", borderRadius:99, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:12, outline:"none", textAlign:"center" }} />}
                      </div>
                    );
                  })}
                  {addingTo===cat?(
                    <div style={{ display:"flex", gap:6, alignItems:"center", width:"100%", marginTop:4 }}>
                      <input autoFocus value={novoNome} onChange={e=>setNovoNome(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")adicionarProduto(cat);if(e.key==="Escape"){setAddingTo(null);setNovoNome("");}}} placeholder="Nome do produto…" style={{ flex:1, padding:"7px 11px", borderRadius:99, border:`1.5px solid ${C.text}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
                      <button onClick={()=>adicionarProduto(cat)} style={{ padding:"7px 14px", borderRadius:99, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontSize:13, fontWeight:700 }}>Adicionar</button>
                      <button onClick={()=>{setAddingTo(null);setNovoNome("");}} style={{ padding:"7px 10px", borderRadius:99, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13 }}>✕</button>
                    </div>
                  ):<button onClick={()=>{setAddingTo(cat);setNovoNome("");}} style={{ padding:"7px 13px", borderRadius:99, border:`1.5px dashed ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13 }}>+ produto</button>}
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ── Lista da Quinta ─────────────────────────────────────────────────────────
const PRODUTOS_QUINTA_SUGERIDOS = {
  "🥬 Hortícolas": ["Alface","Tomate","Cebola","Batatas","Cenouras","Courgette","Pepino","Pimentos","Couve","Grelos","Nabiças","Feijão verde","Ervilhas","Abóbora","Alho","Espinafres","Beterraba","Rabanetes"],
  "🍊 Frutas": ["Laranjas","Limões","Maçãs","Peras","Figos","Uvas","Ameixas","Dióspiros","Nêsperas","Romãs","Marmelos","Nozes","Amêndoas","Castanhas"],
  "🥚 Ovos & Laticínios": ["Ovos caseiros","Queijo fresco","Requeijão","Leite de cabra"],
  "🐓 Carne & Aves": ["Frango caseiro","Coelho","Peru"],
  "🌿 Ervas & Temperos": ["Salsa","Coentros","Hortelã","Alecrim","Louro"],
  "🍯 Outros": ["Mel","Azeite","Vinho caseiro","Compota caseira","Aguardente"],
};

function ListaQuinta({ lista, setLista, casaCodigo, username, historico, setHistorico }) {
  const [nome, setNome] = useState("");
  const [qtd, setQtd] = useState("");
  const [saving, setSaving] = useState(false);
  const [catAberta, setCatAberta] = useState(null);

  const listaAtiva = lista.map(r => r.produto);

  async function adicionar(nomeProduto, quantidade) {
    const n = (nomeProduto ?? nome).trim(); if (!n) return;
    setSaving(true);
    const { data, error } = await supabase.from("produtos_quinta").insert({
      casa_codigo: casaCodigo, produto: n, quantidade: (quantidade ?? qtd).trim() || null, adicionado_por: username,
    }).select();
    if (error) { alert("Erro ao adicionar: " + error.message); setSaving(false); return; }
    if (data && data[0]) setLista(l => [data[0], ...l]);
    setNome(""); setQtd(""); setSaving(false);
  }

  async function jaFui(id) {
    const item = lista.find(r => r.id === id);
    const { error } = await supabase.from("produtos_quinta").delete().eq("id", id);
    if (error) { alert("Erro: " + error.message); return; }
    setLista(l => l.filter(r => r.id !== id));
    if (item) {
      const { data } = await supabase.from("quinta_historico").insert({
        casa_codigo: casaCodigo, produto: item.produto, quantidade: item.quantidade, pessoa: username,
      }).select();
      if (data && data[0]) setHistorico(h => [data[0], ...h]);
    }
  }

  async function removerPorNome(produto) {
    const { error } = await supabase.from("produtos_quinta").delete().eq("casa_codigo", casaCodigo).eq("produto", produto);
    if (error) { alert("Erro: " + error.message); return; }
    setLista(l => l.filter(r => r.produto !== produto));
  }

  async function toggle(produto) {
    if (listaAtiva.includes(produto)) removerPorNome(produto);
    else adicionar(produto, "");
  }

  async function limpar() {
    if (!window.confirm("Limpar toda a lista da quinta?")) return;
    const { error } = await supabase.from("produtos_quinta").delete().eq("casa_codigo", casaCodigo);
    if (error) { alert("Erro: " + error.message); return; }
    setLista([]);
  }

  const [mostrarTendencia, setMostrarTendencia] = useState(false);
  const tendencia = useMemo(() => {
    const now = new Date();
    return Array.from({length:6}, (_,i) => {
      const d = new Date(now.getFullYear(), now.getMonth()-5+i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
      const n = (historico||[]).filter(h => monthKey(h.created_at)===key).length;
      return { name: MESES[d.getMonth()], idas:n };
    });
  }, [historico]);
  const topProdutos = useMemo(() => {
    const m = {};
    (historico||[]).forEach(h => { m[h.produto] = (m[h.produto]||0)+1; });
    return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5);
  }, [historico]);

  return (
    <div>
      <div style={{ marginBottom:16 }}>
        <h2 style={{ margin:0, fontSize:17, fontWeight:800 }}>🌾 Ir à Quinta</h2>
        <p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>{lista.length} produto{lista.length!==1?"s":""} para ir buscar</p>
      </div>

      {historico && historico.length > 0 && (
        <>
          <button onClick={()=>setMostrarTendencia(s=>!s)} style={{ width:"100%", marginBottom:16, padding:"10px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13, fontWeight:600 }}>
            {mostrarTendencia ? "Esconder tendência" : "📈 Ver tendência das idas à quinta"}
          </button>
          {mostrarTendencia && (
            <Card style={{ marginBottom:16 }}>
              <p style={{ margin:"0 0 12px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Produtos trazidos por mês</p>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={tendencia} barCategoryGap="35%">
                  <XAxis dataKey="name" tick={{fill:C.muted,fontSize:12}} axisLine={false} tickLine={false} />
                  <YAxis tick={{fill:C.muted,fontSize:11}} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, color:C.text, fontSize:12 }} />
                  <Bar dataKey="idas" name="Produtos" fill={C.accent} radius={[5,5,0,0]} />
                </BarChart>
              </ResponsiveContainer>
              {topProdutos.length > 0 && (
                <div style={{ marginTop:14 }}>
                  <p style={{ margin:"0 0 8px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Mais trazidos</p>
                  {topProdutos.map(([produto,n]) => (
                    <div key={produto} style={{ display:"flex", justifyContent:"space-between", padding:"4px 0", fontSize:13 }}>
                      <span>{produto}</span><span style={{ color:C.muted, fontWeight:600 }}>{n}×</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Card style={{ marginBottom:16 }}>
        <div style={{ display:"flex", gap:8 }}>
          <input value={nome} onChange={e=>setNome(e.target.value)} onKeyDown={e=>e.key==="Enter"&&adicionar()} placeholder="Outro produto…" style={{ flex:2, padding:"10px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          <input value={qtd} onChange={e=>setQtd(e.target.value)} onKeyDown={e=>e.key==="Enter"&&adicionar()} placeholder="qtd (opcional)" style={{ flex:1, padding:"10px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          <button onClick={()=>adicionar()} disabled={saving} style={{ padding:"10px 16px", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, fontSize:13, opacity:saving?0.7:1 }}>+</button>
        </div>
      </Card>

      <p style={{ margin:"0 0 8px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Produtos típicos da quinta</p>
      {Object.entries(PRODUTOS_QUINTA_SUGERIDOS).map(([cat, prods]) => {
        const aberta = catAberta === cat;
        const selecionados = prods.filter(p => listaAtiva.includes(p)).length;
        return (
          <Card key={cat} style={{ marginBottom:10, padding:"0" }}>
            <div onClick={()=>setCatAberta(aberta?null:cat)} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 18px", cursor:"pointer" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <span style={{ fontSize:16 }}>{cat.split(" ")[0]}</span>
                <span style={{ fontSize:14, fontWeight:700 }}>{cat.substring(cat.indexOf(" ")+1)}</span>
                {selecionados>0 && <span style={{ background:C.primary, color:C.onPrimary, borderRadius:99, padding:"1px 8px", fontSize:11, fontWeight:700 }}>{selecionados}</span>}
              </div>
              <span style={{ color:C.muted, fontSize:16 }}>{aberta?"▲":"▼"}</span>
            </div>
            {aberta && (
              <div style={{ padding:"0 18px 14px", borderTop:`1px solid ${C.faint}` }}>
                <div style={{ display:"flex", flexWrap:"wrap", gap:8, paddingTop:12 }}>
                  {prods.map(p => {
                    const sel = listaAtiva.includes(p);
                    return (
                      <button key={p} onClick={()=>toggle(p)} style={{ padding:"7px 13px", borderRadius:99, border:`1.5px solid ${sel?C.primary:C.border}`, background:sel?C.primary:C.bg, color:sel?C.onPrimary:C.text, cursor:"pointer", fontSize:13, fontWeight:sel?600:400 }}>{sel?"✓ ":""}{p}</button>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>
        );
      })}

      <p style={{ margin:"16px 0 8px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>A tua lista</p>
      {lista.length===0
        ? <Card><p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Nada para ir buscar à quinta, por agora 🌱</p></Card>
        : (
          <Card>
            {lista.map(item => (
              <div key={item.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 0", borderBottom:`1px solid ${C.faint}` }}>
                <div onClick={()=>jaFui(item.id)} style={{ width:22, height:22, borderRadius:6, border:`2px solid ${C.border}`, background:C.bg, flexShrink:0, cursor:"pointer" }} title="Já fui buscar" />
                <div style={{ flex:1, minWidth:0 }} onClick={()=>jaFui(item.id)}>
                  <p style={{ margin:0, fontSize:15, cursor:"pointer" }}>{item.produto}</p>
                  <p style={{ margin:"1px 0 0", fontSize:11, color:C.muted }}>adicionado por {item.adicionado_por}</p>
                </div>
                {item.quantidade && <span style={{ fontSize:13, fontWeight:700, color:C.muted, background:C.faint, borderRadius:6, padding:"3px 10px", flexShrink:0 }}>{item.quantidade}</span>}
              </div>
            ))}
          </Card>
        )
      }
      {lista.length>0 && <button onClick={limpar} style={{ width:"100%", marginTop:12, padding:"12px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:14, fontWeight:600 }}>🗑 Limpar lista (já fui buscar tudo)</button>}
    </div>
  );
}

// ── Empréstimos à conta comum ───────────────────────────────────────────────
// ── Cartão Refeição ──────────────────────────────────────────────────────────
// Movimentos pessoais (cada um só vê e gere o seu próprio cartão), fora das
// contas da família — despesas pagas com ele nunca entram em "transacoes".
function CartaoRefeicao({ carregamentos, despesasCartao, username, onCarregar, onRemover, onRemoverDespesa, fechos, ultimoFecho }) {
  const [showCarregar, setShowCarregar] = useState(false);
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [saving, setSaving] = useState(false);
  // "Fechar o mês" também fecha o cartão refeição — por omissão só mostra os
  // movimentos desde o último fecho, tal como acontece nas Transações.
  const [periodo, setPeriodo] = useState("atual");

  // O cartão refeição é um só, partilhado por toda a casa — carregamentos e
  // despesas de qualquer pessoa da família entram no mesmo saldo único.
  const todos = useMemo(() => {
    const todosCarregamentos = carregamentos.map(m => ({ ...m, origem:"carregamento" }));
    const todasDespesas = despesasCartao.map(t => ({ ...t, tipo:"despesa", origem:"despesa" }));
    return [...todosCarregamentos, ...todasDespesas].sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  }, [carregamentos, despesasCartao]);

  const meus = useMemo(() => {
    if (periodo === "todos") return todos;
    if (periodo === "atual") return ultimoFecho ? todos.filter(m => new Date(m.created_at) > new Date(ultimoFecho.created_at)) : todos;
    const i = fechos.findIndex(f => String(f.id) === periodo);
    if (i === -1) return todos;
    const f = fechos[i];
    const anterior = fechos[i+1];
    return todos.filter(m => new Date(m.created_at) <= new Date(f.created_at) && (!anterior || new Date(m.created_at) > new Date(anterior.created_at)));
  }, [todos, periodo, ultimoFecho, fechos]);
  const saldo = useMemo(() => meus.reduce((s,m) => s + (m.tipo==="carregamento" ? parseFloat(m.valor) : -parseFloat(m.valor)), 0), [meus]);

  async function guardarCarregamento() {
    if (!valor || isNaN(parseFloat(valor))) return;
    setSaving(true);
    const ok = await onCarregar(parseFloat(valor), descricao);
    setSaving(false);
    if (ok) { setValor(""); setDescricao(""); setShowCarregar(false); }
  }

  return (
    <div>
      {fechos.length > 0 && (
        <div style={{ marginBottom:12 }}>
          <select value={periodo} onChange={e=>setPeriodo(e.target.value)} style={{ width:"100%", padding:"7px 10px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:12, fontWeight:600, cursor:"pointer" }}>
            <option value="atual">📁 Período atual</option>
            <option value="todos">Todo o histórico</option>
            {fechos.map(f=><option key={f.id} value={String(f.id)}>{f.nome}</option>)}
          </select>
        </div>
      )}
      <Card style={{ padding:"18px 20px", marginBottom:16 }}>
        <p style={{ margin:"0 0 4px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>🍽️ Saldo do cartão refeição da família</p>
        <p style={{ margin:0, fontSize:28, fontWeight:800, color:saldo>=0?C.income:C.expense, letterSpacing:"-0.5px" }}>{fmt(saldo)}</p>
      </Card>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <p style={{ margin:0, color:C.muted, fontSize:13 }}>Despesas pagas com o cartão não contam para as contas da família.</p>
        <button onClick={()=>setShowCarregar(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13, whiteSpace:"nowrap" }}>+ Carregar</button>
      </div>

      {showCarregar && (
        <Card style={{ marginBottom:16 }}>
          <h4 style={{ margin:"0 0 14px", fontSize:15, fontWeight:700 }}>Carregar cartão refeição</h4>
          <div style={{ marginBottom:12 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Valor (€)</label>
            <input type="number" value={valor} onChange={e=>setValor(e.target.value)} placeholder="0,00" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ marginBottom:16 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Nota (opcional)</label>
            <input value={descricao} onChange={e=>setDescricao(e.target.value)} placeholder="Ex: Carregamento de setembro" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowCarregar(false)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={guardarCarregamento} disabled={saving} style={{ flex:2, padding:"9px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, opacity:saving?0.7:1 }}>{saving?"A guardar…":"Guardar"}</button>
          </div>
        </Card>
      )}

      {meus.length===0
        ? <Card><p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Ainda não há movimentos no cartão.</p></Card>
        : meus.map(m => (
          <Card key={m.id} style={{ marginBottom:10, padding:"12px 18px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <p style={{ margin:0, fontSize:14, fontWeight:600 }}>{m.descricao || (m.tipo==="carregamento"?"Carregamento":m.categoria)}</p>
                <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>{m.tipo==="carregamento"?"Carregamento":m.categoria} · {m.data} · <strong>{m.pessoa}</strong></p>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontWeight:800, fontSize:14, color:m.tipo==="carregamento"?C.income:C.expense }}>{m.tipo==="carregamento"?"+":"-"}{fmt(m.valor)}</span>
                <button onClick={()=>m.origem==="carregamento"?onRemover(m.id):onRemoverDespesa(m.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12 }}>✕</button>
              </div>
            </div>
          </Card>
        ))
      }
    </div>
  );
}

function Emprestimos({ emprestimos, setEmprestimos, casaCodigo, username, onToast }) {
  const [showAdd, setShowAdd] = useState(false);
  const [f, setF] = useState({ valor:"", descricao:"", data:today() });
  const [saving, setSaving] = useState(false);
  const [mostrarHistorico, setMostrarHistorico] = useState(false);

  async function guardar() {
    if (!f.valor || isNaN(parseFloat(f.valor))) return;
    setSaving(true);
    const { data, error } = await supabase.from("emprestimos").insert({
      casa_codigo: casaCodigo, pessoa: username, valor: parseFloat(f.valor),
      descricao: f.descricao.trim() || null, data: f.data,
    }).select();
    if (error) { alert("Erro ao guardar: " + error.message); setSaving(false); return; }
    if (data && data[0]) setEmprestimos(p => [data[0], ...p]);
    setF({ valor:"", descricao:"", data:today() });
    setShowAdd(false); setSaving(false);
  }

  async function acertar(id) {
    if (!window.confirm("Marcar este valor como já acertado/devolvido?")) return;
    const { error } = await supabase.from("emprestimos").update({ liquidado:true, liquidado_em:new Date().toISOString() }).eq("id", id);
    if (error) { alert("Erro: " + error.message); return; }
    setEmprestimos(p => p.map(e => e.id===id ? {...e, liquidado:true} : e));
  }

  async function remover(id) {
    if (!window.confirm("Remover este registo?")) return;
    const emp = emprestimos.find(e=>e.id===id);
    const { error } = await supabase.from("emprestimos").delete().eq("id", id);
    if (error) { alert("Erro: " + error.message); return; }
    setEmprestimos(p => p.filter(e => e.id !== id));
    if (emp) {
      const { id:_id, created_at:_ca, ...rest } = emp;
      onToast?.({ msg:"Empréstimo apagado 🗑️", undo: async () => {
        const { data } = await supabase.from("emprestimos").insert(rest).select();
        if (data && data[0]) setEmprestimos(p=>[data[0],...p]);
      }});
    }
  }

  const pendentes = emprestimos.filter(e => !e.liquidado);
  const historico = emprestimos.filter(e => e.liquidado);
  const porPessoa = useMemo(() => {
    const m = {};
    pendentes.forEach(e => { m[e.pessoa] = (m[e.pessoa]||0) + parseFloat(e.valor); });
    return m;
  }, [pendentes]);

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <p style={{ margin:0, color:C.muted, fontSize:13 }}>Dinheiro que emprestaram à conta comum, para acertar mais tarde.</p>
        <button onClick={()=>setShowAdd(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13, whiteSpace:"nowrap" }}>+ Empréstimo</button>
      </div>

      {showAdd && (
        <Card style={{ marginBottom:16 }}>
          <h4 style={{ margin:"0 0 14px", fontSize:15, fontWeight:700 }}>Novo empréstimo</h4>
          <p style={{ margin:"0 0 12px", fontSize:12, color:C.muted }}>Vai ficar registado como emprestado por <strong>{username}</strong></p>
          <div style={{ display:"flex", gap:8, marginBottom:12 }}>
            <div style={{ flex:1 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Valor (€)</label>
              <input type="number" value={f.valor} onChange={e=>setF(p=>({...p,valor:e.target.value}))} placeholder="0,00" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
            </div>
            <div style={{ flex:1 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Data</label>
              <input type="date" value={f.data} onChange={e=>setF(p=>({...p,data:e.target.value}))} style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
            </div>
          </div>
          <div style={{ marginBottom:16 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Motivo (opcional)</label>
            <input value={f.descricao} onChange={e=>setF(p=>({...p,descricao:e.target.value}))} placeholder="Ex: Faltava para o supermercado" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowAdd(false)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={guardar} disabled={saving} style={{ flex:2, padding:"9px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, opacity:saving?0.7:1 }}>{saving?"A guardar…":"Guardar"}</button>
          </div>
        </Card>
      )}

      {Object.keys(porPessoa).length > 0 && (
        <div style={{ display:"grid", gridTemplateColumns:`repeat(${Object.keys(porPessoa).length}, 1fr)`, gap:10, marginBottom:16 }}>
          {Object.entries(porPessoa).map(([pessoa, total]) => (
            <Card key={pessoa} style={{ padding:"14px 16px" }}>
              <p style={{ margin:"0 0 4px", fontSize:10, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>A conta deve a {pessoa}</p>
              <p style={{ margin:0, fontSize:18, fontWeight:800, color:C.expense, letterSpacing:"-0.5px" }}>{fmt(total)}</p>
            </Card>
          ))}
        </div>
      )}

      {pendentes.length===0
        ? <Card><p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Nada por acertar — tudo em dia! 🎉</p></Card>
        : pendentes.map(e => (
          <Card key={e.id} style={{ marginBottom:10, padding:"14px 18px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <p style={{ margin:0, fontSize:14, fontWeight:700 }}>{e.descricao || "Empréstimo"}</p>
                <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>{e.pessoa} · {e.data}</p>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontWeight:800, fontSize:14, color:C.expense }}>{fmt(e.valor)}</span>
                <button onClick={()=>acertar(e.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.income, cursor:"pointer", padding:"5px 9px", fontSize:12, fontWeight:600 }}>Acertado ✓</button>
                <button onClick={()=>remover(e.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12 }}>✕</button>
              </div>
            </div>
          </Card>
        ))
      }

      {historico.length > 0 && (
        <>
          <button onClick={()=>setMostrarHistorico(s=>!s)} style={{ width:"100%", marginTop:8, padding:"10px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13, fontWeight:600 }}>
            {mostrarHistorico ? "Esconder histórico" : `Ver histórico de acertados (${historico.length})`}
          </button>
          {mostrarHistorico && historico.map(e => (
            <Card key={e.id} style={{ marginTop:10, padding:"12px 18px", opacity:0.6 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div>
                  <p style={{ margin:0, fontSize:14, fontWeight:600, textDecoration:"line-through" }}>{e.descricao || "Empréstimo"}</p>
                  <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>{e.pessoa} · {e.data}</p>
                </div>
                <span style={{ fontWeight:700, fontSize:13, color:C.muted }}>{fmt(e.valor)}</span>
              </div>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

function Relatorios({ txs, now }) {
  const last6 = useMemo(()=>{
    return Array.from({length:6},(_,i)=>{
      const d=new Date(now.getFullYear(),now.getMonth()-5+i,1);
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
      const mt=txs.filter(t=>monthKey(t.data)===key);
      return { name:MESES[d.getMonth()], receitas:mt.filter(t=>t.tipo==="receita").reduce((s,t)=>s+parseFloat(t.valor),0), despesas:mt.filter(t=>t.tipo==="despesa").reduce((s,t)=>s+parseFloat(t.valor),0) };
    });
  },[txs,now]);
  const tooltip = { background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, color:C.text, fontSize:12 };
  const atual = last6[5], anterior = last6[4];
  const difDespesas = atual.despesas - anterior.despesas;
  const pctDif = anterior.despesas > 0 ? (difDespesas/anterior.despesas)*100 : null;
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      <Card style={{ display:"flex", alignItems:"center", gap:14 }}>
        <span style={{ fontSize:30 }}>{difDespesas<=0?"🎉":"📈"}</span>
        <div>
          <p style={{ margin:0, fontSize:14, fontWeight:700 }}>
            {difDespesas<=0
              ? `Gastaste ${fmt(Math.abs(difDespesas))} menos do que em ${anterior.name}!`
              : `Gastaste ${fmt(difDespesas)} mais do que em ${anterior.name}.`}
          </p>
          {pctDif!==null && <p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>{difDespesas<=0?"↓":"↑"} {Math.abs(pctDif).toFixed(0)}% em relação ao mês anterior</p>}
        </div>
      </Card>
      <Card>
        <p style={{ margin:"0 0 16px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Receitas vs Despesas (6 meses)</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={last6} barCategoryGap="35%">
            <XAxis dataKey="name" tick={{fill:C.muted,fontSize:12}} axisLine={false} tickLine={false} />
            <YAxis tick={{fill:C.muted,fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>v>=1000?`${(v/1000).toFixed(0)}k`:v} />
            <Tooltip formatter={v=>fmt(v)} contentStyle={tooltip} />
            <Bar dataKey="receitas" name="Receitas" fill={C.income} radius={[5,5,0,0]} />
            <Bar dataKey="despesas" name="Despesas" fill={C.expense} radius={[5,5,0,0]} />
          </BarChart>
        </ResponsiveContainer>
        <div style={{ display:"flex", gap:16, justifyContent:"center", marginTop:8 }}>
          {[["Receitas",C.income],["Despesas",C.expense]].map(([n,c])=>(
            <div key={n} style={{ display:"flex", alignItems:"center", gap:6, fontSize:12 }}>
              <div style={{ width:10, height:10, borderRadius:3, background:c }} /><span style={{ color:C.muted }}>{n}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <p style={{ margin:"0 0 16px", fontSize:12, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:0.8 }}>Saldo mensal</p>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={last6.map(m=>({...m,saldo:m.receitas-m.despesas}))}>
            <XAxis dataKey="name" tick={{fill:C.muted,fontSize:12}} axisLine={false} tickLine={false} />
            <YAxis tick={{fill:C.muted,fontSize:11}} axisLine={false} tickLine={false} />
            <Tooltip formatter={v=>fmt(v)} contentStyle={tooltip} />
            <Line type="monotone" dataKey="saldo" name="Saldo" stroke={C.accent} strokeWidth={2.5} dot={{fill:C.accent,r:4,strokeWidth:0}} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

// ── Stock Bebé ────────────────────────────────────────────────────────────────
const PRODUTOS_BEBE = [
  { nome: "Fraldas RN", unidade: "unid" },
  { nome: "Fraldas Tamanho 1", unidade: "unid" },
  { nome: "Fraldas Tamanho 2", unidade: "unid" },
  { nome: "Fraldas Tamanho 3", unidade: "unid" },
  { nome: "Toalhetes húmidos", unidade: "pacotes" },
  { nome: "Leite em pó / fórmula", unidade: "latas" },
  { nome: "Creme para assaduras", unidade: "unid" },
  { nome: "Gel de banho bebé", unidade: "unid" },
  { nome: "Champô bebé", unidade: "unid" },
  { nome: "Chupetas", unidade: "unid" },
  { nome: "Sacos para fraldas", unidade: "rolos" },
  { nome: "Algodão", unidade: "pacotes" },
  { nome: "Soro fisiológico", unidade: "unid" },
  { nome: "Paracetamol bebé", unidade: "unid" },
];

function StockBebe({ stock, setStock, casaCodigo, lista, setLista, username, onAlerta }) {
  const [editando, setEditando] = useState(null); // id do produto a editar
  const [showAdicionar, setShowAdicionar] = useState(false);
  const [novoProduto, setNovoProduto] = useState("");
  const [novaUnidade, setNovaUnidade] = useState("unid");
  const [saving, setSaving] = useState(false);
  const [pendingIds, setPendingIds] = useState(() => new Set()); // itens com um +/- em curso, para evitar cliques rápidos a perderem-se

  const listaAtiva = lista.map(r => r.produto);

  async function adicionarProduto(nome, unidade) {
    if (!nome.trim()) return;
    setSaving(true);
    const { data, error } = await supabase.from("stock_bebe").insert({ casa_codigo: casaCodigo, produto: nome.trim(), quantidade: 0, minimo: 0, unidade }).select();
    if (error) { alert("Erro ao adicionar produto: " + error.message); setSaving(false); return; }
    if (data && data[0]) setStock(p => [...p, data[0]]);
    setNovoProduto(""); setNovaUnidade("unid"); setShowAdicionar(false);
    setSaving(false);
  }

  async function adicionarProdutoBase(prod) {
    const existe = stock.find(s => s.produto === prod.nome);
    if (existe) return;
    const { data, error } = await supabase.from("stock_bebe").insert({ casa_codigo: casaCodigo, produto: prod.nome, quantidade: 0, minimo: 0, unidade: prod.unidade }).select();
    if (error) { alert("Erro ao adicionar produto: " + error.message); return; }
    if (data && data[0]) setStock(p => [...p, data[0]]);
  }

  async function atualizarQtd(id, delta) {
    if (pendingIds.has(id)) return; // já há um pedido em curso para este item — ignora cliques repetidos
    const item = stock.find(s => s.id === id);
    if (!item) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      const novaQtd = Math.max(0, item.quantidade + delta);
      const { error } = await supabase.from("stock_bebe").update({ quantidade: novaQtd }).eq("id", id);
      if (error) { alert("Erro ao atualizar quantidade: " + error.message); return; }
      const atualizado = { ...item, quantidade: novaQtd };
      setStock(p => p.map(s => s.id === id ? atualizado : s));

      // Auto-add to lista de compras if below minimum
      if (novaQtd <= item.minimo && item.minimo > 0 && !listaAtiva.includes(item.produto)) {
        const { data } = await supabase.from("lista_compras").insert({ casa_codigo: casaCodigo, produto: item.produto, quantidade: null, adicionado_por: username }).select();
        if (data && data[0]) setLista(l => [...l, data[0]]);
        const msg = novaQtd <= 0
          ? `${item.produto} acabou! Adicionado à lista de compras.`
          : `${item.produto} está a acabar (${novaQtd} ${item.unidade}) — adicionado à lista de compras.`;
        onAlerta?.(msg);
        chamarFuncao("notificar-stock-baixo", { casa_codigo: casaCodigo, produto: item.produto, quantidade: novaQtd, unidade: item.unidade, quem: username });
      }
      // Remove from lista if above minimum
      if (novaQtd > item.minimo && listaAtiva.includes(item.produto)) {
        const { error: erroLista } = await supabase.from("lista_compras").delete().eq("casa_codigo", casaCodigo).eq("produto", item.produto);
        if (!erroLista) setLista(l => l.filter(r => r.produto !== item.produto));
      }
    } finally {
      setPendingIds(prev => { const n = new Set(prev); n.delete(id); return n; });
    }
  }

  async function atualizarMinimo(id, minimo) {
    const novoMinimo = parseInt(minimo) || 0;
    const { error } = await supabase.from("stock_bebe").update({ minimo: novoMinimo }).eq("id", id);
    if (error) { alert("Erro ao atualizar mínimo: " + error.message); return; }
    setStock(p => p.map(s => s.id === id ? { ...s, minimo: novoMinimo } : s));
    setEditando(null);

    const item = stock.find(s => s.id === id);
    if (item && novoMinimo > 0 && item.quantidade <= novoMinimo && !listaAtiva.includes(item.produto)) {
      const { data } = await supabase.from("lista_compras").insert({ casa_codigo: casaCodigo, produto: item.produto, quantidade: null, adicionado_por: username }).select();
      if (data && data[0]) setLista(l => [...l, data[0]]);
      onAlerta?.(`${item.produto} está abaixo do mínimo (${item.quantidade} ${item.unidade}) — adicionado à lista de compras.`);
      chamarFuncao("notificar-stock-baixo", { casa_codigo: casaCodigo, produto: item.produto, quantidade: item.quantidade, unidade: item.unidade, quem: username });
    }
  }

  async function removerProduto(id) {
    if (!window.confirm("Remover este produto do stock?")) return;
    const { error } = await supabase.from("stock_bebe").delete().eq("id", id);
    if (error) { alert("Erro ao remover produto: " + error.message); return; }
    setStock(p => p.filter(s => s.id !== id));
  }

  const emFalta = stock.filter(s => s.minimo > 0 && s.quantidade <= s.minimo);

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div>
          <h2 style={{ margin:0, fontSize:17, fontWeight:800 }}>👶 Stock do Bebé</h2>
          {emFalta.length > 0 && <p style={{ margin:"4px 0 0", fontSize:12, color:C.expense, fontWeight:600 }}>⚠ {emFalta.length} produto{emFalta.length>1?"s":""} a acabar — adicionado{emFalta.length>1?"s":""} à lista de compras</p>}
        </div>
        <button onClick={()=>setShowAdicionar(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13 }}>+ Produto</button>
      </div>

      {/* Adicionar produto personalizado */}
      {showAdicionar && (
        <Card style={{ marginBottom:14 }}>
          <h4 style={{ margin:"0 0 12px", fontSize:14, fontWeight:700 }}>Novo produto</h4>
          <div style={{ display:"flex", gap:8, marginBottom:10 }}>
            <input value={novoProduto} onChange={e=>setNovoProduto(e.target.value)} placeholder="Nome do produto" style={{ flex:2, padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
            <input value={novaUnidade} onChange={e=>setNovaUnidade(e.target.value)} placeholder="unid" style={{ flex:1, padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowAdicionar(false)} style={{ flex:1, padding:"8px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={()=>adicionarProduto(novoProduto, novaUnidade)} disabled={saving} style={{ flex:2, padding:"8px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700 }}>Adicionar</button>
          </div>
          {/* Produtos sugeridos não adicionados */}
          <div style={{ marginTop:14, borderTop:`1px solid ${C.faint}`, paddingTop:12 }}>
            <p style={{ margin:"0 0 8px", fontSize:12, color:C.muted, fontWeight:600 }}>Sugestões</p>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {PRODUTOS_BEBE.filter(p=>!stock.find(s=>s.produto===p.nome)).map(p=>(
                <button key={p.nome} onClick={()=>adicionarProdutoBase(p)} style={{ padding:"5px 11px", borderRadius:99, border:`1.5px dashed ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:12 }}>+ {p.nome}</button>
              ))}
            </div>
          </div>
        </Card>
      )}

      {stock.length === 0 && !showAdicionar && (
        <Card>
          <p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Nenhum produto ainda. Adiciona o primeiro!</p>
        </Card>
      )}

      {stock.map(item => {
        const emFalta = item.minimo > 0 && item.quantidade <= item.minimo;
        const naLista = listaAtiva.includes(item.produto);
        return (
          <Card key={item.id} style={{ marginBottom:10, padding:"14px 18px", borderLeft: emFalta ? `3px solid ${C.expense}` : `3px solid ${C.border}` }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div style={{ flex:1 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <p style={{ margin:0, fontSize:14, fontWeight:700 }}>{item.produto}</p>
                  {emFalta && <span style={{ fontSize:10, fontWeight:700, background:C.expense+"18", color:C.expense, borderRadius:6, padding:"1px 6px" }}>A acabar</span>}
                  {naLista && <span style={{ fontSize:10, fontWeight:700, background:C.income+"18", color:C.income, borderRadius:6, padding:"1px 6px" }}>Na lista</span>}
                </div>
                {editando === item.id ? (
                  <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:6 }}>
                    <span style={{ fontSize:12, color:C.muted }}>Mínimo:</span>
                    <input type="number" defaultValue={item.minimo} onBlur={e=>atualizarMinimo(item.id, e.target.value)} autoFocus style={{ width:60, padding:"3px 7px", borderRadius:7, border:`1.5px solid ${C.text}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
                    <span style={{ fontSize:12, color:C.muted }}>{item.unidade}</span>
                    <button onClick={()=>setEditando(null)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:12 }}>✕</button>
                  </div>
                ) : (
                  <p onClick={()=>setEditando(item.id)} style={{ margin:"3px 0 0", fontSize:12, color:C.muted, cursor:"pointer" }}>
                    Mínimo: {item.minimo} {item.unidade} · <span style={{ color:C.accent }}>editar</span>
                  </p>
                )}
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <button disabled={pendingIds.has(item.id)} onClick={()=>atualizarQtd(item.id,-1)} style={{ width:32, height:32, borderRadius:"50%", border:`1.5px solid ${C.border}`, background:"none", cursor:pendingIds.has(item.id)?"default":"pointer", opacity:pendingIds.has(item.id)?0.5:1, fontSize:18, display:"flex", alignItems:"center", justifyContent:"center", color:C.text }}>−</button>
                <div style={{ textAlign:"center", minWidth:36 }}>
                  <p style={{ margin:0, fontSize:20, fontWeight:800, color: emFalta?C.expense:C.text }}>{item.quantidade}</p>
                  <p style={{ margin:0, fontSize:10, color:C.muted }}>{item.unidade}</p>
                </div>
                <button disabled={pendingIds.has(item.id)} onClick={()=>atualizarQtd(item.id,1)} style={{ width:32, height:32, borderRadius:"50%", border:`1.5px solid ${C.border}`, background:"none", cursor:pendingIds.has(item.id)?"default":"pointer", opacity:pendingIds.has(item.id)?0.5:1, fontSize:18, display:"flex", alignItems:"center", justifyContent:"center", color:C.text }}>+</button>
                <button onClick={()=>removerProduto(item.id)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:14, marginLeft:4 }}>🗑</button>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

// ── Prendas / Lista de desejos ──────────────────────────────────────────────
const OCASIOES_SUGERIDAS = ["🎄 Natal", "🎂 Aniversário", "🎁 Outro"];

function Prendas({ desejos, setDesejos, casaCodigo, username }) {
  const [showAdd, setShowAdd] = useState(false);
  const [f, setF] = useState({ ocasiao: OCASIOES_SUGERIDAS[0], titulo: "", paraQuem: "", link: "", preco: "" });
  const [saving, setSaving] = useState(false);
  const [mostrarComprados, setMostrarComprados] = useState(false);

  async function addDesejo() {
    if (!f.titulo.trim()) return;
    setSaving(true);
    const { data, error } = await supabase.from("desejos").insert({
      casa_codigo: casaCodigo,
      ocasiao: f.ocasiao,
      titulo: f.titulo.trim(),
      para_quem: f.paraQuem.trim() || null,
      link: f.link.trim() || null,
      preco: f.preco ? parseFloat(f.preco) : null,
      adicionado_por: username,
    }).select();
    if (error) { alert("Erro ao adicionar: " + error.message); setSaving(false); return; }
    if (data && data[0]) setDesejos(p => [data[0], ...p]);
    setF({ ocasiao: f.ocasiao, titulo: "", paraQuem: "", link: "", preco: "" });
    setShowAdd(false);
    setSaving(false);
  }

  async function toggleComprado(item) {
    const novoValor = !item.comprado;
    const { error } = await supabase.from("desejos").update({ comprado: novoValor, comprado_por: novoValor ? username : null }).eq("id", item.id);
    if (error) { alert("Erro: " + error.message); return; }
    setDesejos(p => p.map(d => d.id === item.id ? { ...d, comprado: novoValor, comprado_por: novoValor ? username : null } : d));
  }

  async function remover(id) {
    if (!window.confirm("Remover esta ideia da lista?")) return;
    const { error } = await supabase.from("desejos").delete().eq("id", id);
    if (error) { alert("Erro ao remover: " + error.message); return; }
    setDesejos(p => p.filter(d => d.id !== id));
  }

  const porOcasiao = useMemo(() => {
    const m = {};
    desejos.filter(d => mostrarComprados || !d.comprado).forEach(d => { m[d.ocasiao] = [...(m[d.ocasiao] || []), d]; });
    return m;
  }, [desejos, mostrarComprados]);

  const totalPendentes = desejos.filter(d => !d.comprado).length;

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div>
          <h2 style={{ margin:0, fontSize:17, fontWeight:800 }}>🎁 Prendas & Desejos</h2>
          <p style={{ margin:"2px 0 0", fontSize:12, color:C.muted }}>{totalPendentes} ideia{totalPendentes!==1?"s":""} por comprar</p>
        </div>
        <button onClick={()=>setShowAdd(s=>!s)} style={{ background:C.primary, color:C.onPrimary, border:"none", borderRadius:9, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:13 }}>+ Ideia</button>
      </div>

      {showAdd && (
        <Card style={{ marginBottom:14 }}>
          <h4 style={{ margin:"0 0 12px", fontSize:14, fontWeight:700 }}>Nova ideia de prenda</h4>
          <div style={{ marginBottom:10 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Ocasião</label>
            <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
              {OCASIOES_SUGERIDAS.map(o => (
                <button key={o} onClick={()=>setF(p=>({...p,ocasiao:o}))} style={{ padding:"6px 12px", borderRadius:99, border:`1.5px solid ${f.ocasiao===o?C.primary:C.border}`, background:f.ocasiao===o?C.primary:"none", color:f.ocasiao===o?C.onPrimary:C.text, cursor:"pointer", fontSize:12, fontWeight:600 }}>{o}</button>
              ))}
              <input value={OCASIOES_SUGERIDAS.includes(f.ocasiao)?"":f.ocasiao} onChange={e=>setF(p=>({...p,ocasiao:e.target.value}))} placeholder="Outra ocasião…" style={{ padding:"6px 12px", borderRadius:99, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:12, outline:"none", minWidth:110 }} />
            </div>
          </div>
          <div style={{ marginBottom:10 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>O quê</label>
            <input value={f.titulo} onChange={e=>setF(p=>({...p,titulo:e.target.value}))} placeholder="Ex: Livro de receitas" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:14, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8, marginBottom:10 }}>
            <div style={{ flex:1 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Para quem</label>
              <input value={f.paraQuem} onChange={e=>setF(p=>({...p,paraQuem:e.target.value}))} placeholder="Ex: Ines" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
            </div>
            <div style={{ width:100 }}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Preço (€)</label>
              <input type="number" value={f.preco} onChange={e=>setF(p=>({...p,preco:e.target.value}))} placeholder="0" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
            </div>
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:C.muted, marginBottom:4 }}>Link (opcional)</label>
            <input value={f.link} onChange={e=>setF(p=>({...p,link:e.target.value}))} placeholder="https://…" style={{ width:"100%", padding:"9px 12px", borderRadius:9, border:`1.5px solid ${C.border}`, background:C.bg, color:C.text, fontSize:13, outline:"none" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=>setShowAdd(false)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer" }}>Cancelar</button>
            <button onClick={addDesejo} disabled={saving} style={{ flex:2, padding:"9px 0", borderRadius:9, border:"none", background:C.primary, color:C.onPrimary, cursor:"pointer", fontWeight:700, opacity:saving?0.7:1 }}>{saving?"A guardar…":"Guardar"}</button>
          </div>
        </Card>
      )}

      {desejos.length === 0 && !showAdd && (
        <Card><p style={{ color:C.muted, textAlign:"center", padding:"20px 0", fontSize:13 }}>Ainda não há nenhuma ideia. Adiciona a primeira!</p></Card>
      )}

      {Object.entries(porOcasiao).map(([ocasiao, itens]) => (
        <div key={ocasiao} style={{ marginBottom:18 }}>
          <p style={{ margin:"0 0 8px", fontSize:13, fontWeight:700, color:C.muted }}>{ocasiao}</p>
          {itens.map(item => (
            <Card key={item.id} style={{ marginBottom:8, padding:"12px 16px", opacity:item.comprado?0.55:1 }}>
              <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
                <div onClick={()=>toggleComprado(item)} style={{ width:22, height:22, borderRadius:6, border:`2px solid ${item.comprado?C.income:C.border}`, background:item.comprado?C.income:C.bg, flexShrink:0, cursor:"pointer", marginTop:2, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:13 }}>{item.comprado?"✓":""}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <p style={{ margin:0, fontSize:14, fontWeight:600, textDecoration:item.comprado?"line-through":"none" }}>{item.titulo}</p>
                  <p style={{ margin:"2px 0 0", fontSize:11, color:C.muted }}>
                    {item.para_quem && <>Para <strong>{item.para_quem}</strong> · </>}
                    {item.preco!=null && <>{fmt(item.preco)} · </>}
                    {item.link && <a href={item.link} target="_blank" rel="noreferrer" style={{ color:C.accent }}>ver link</a>}
                    {!item.link && <span>adicionado por {item.adicionado_por}</span>}
                  </p>
                  {item.comprado && <p style={{ margin:"2px 0 0", fontSize:11, color:C.income }}>✓ Comprado por {item.comprado_por}</p>}
                </div>
                <button onClick={()=>remover(item.id)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:7, color:C.muted, cursor:"pointer", padding:"5px 9px", fontSize:12, flexShrink:0 }}>✕</button>
              </div>
            </Card>
          ))}
        </div>
      ))}

      {desejos.some(d=>d.comprado) && (
        <button onClick={()=>setMostrarComprados(s=>!s)} style={{ width:"100%", padding:"10px 0", borderRadius:12, border:`1.5px solid ${C.border}`, background:"none", color:C.muted, cursor:"pointer", fontSize:13, fontWeight:600 }}>
          {mostrarComprados ? "Esconder já comprados" : `Mostrar já comprados (${desejos.filter(d=>d.comprado).length})`}
        </button>
      )}
    </div>
  );
}
