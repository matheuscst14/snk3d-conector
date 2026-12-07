// SPDX-License-Identifier: AGPL-3.0-or-later
/** Painel local do Conector (uma página, sem dependências). */
export const PAGE = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SNK3D Conector</title>
<style>
:root{--bg:#f3f1ec;--surface:#fbfaf7;--border:#dedad1;--text:#1b1a17;--muted:#6f6a60;--brand:#f0561d;--ok:#2d8a55;--danger:#c23b22;--warn:#c47f0a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:920px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:22px;margin:0}h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:28px 0 10px;font-family:ui-monospace,monospace}
.top{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
.logo{display:flex;align-items:center;gap:10px}.mark{width:28px;height:28px;display:grid;gap:3px}.mark i{display:block;height:6px;border-radius:2px;background:var(--text)}.mark i:first-child{background:var(--brand)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px}
.muted{color:var(--muted)}.small{font-size:13px}
input,select{font:inherit;width:100%;padding:9px 10px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--text)}
label span{display:block;font-size:12px;color:var(--muted);margin-bottom:4px}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
button{font:inherit;font-weight:600;border-radius:8px;border:1px solid var(--text);background:var(--text);color:#fff;padding:9px 14px;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border-color:var(--border)}button.accent{background:var(--brand);border-color:var(--brand)}
button:active{transform:scale(.97)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px 8px;border-top:1px solid var(--border);vertical-align:top}th{font-size:12px;color:var(--muted);border-top:0}
.pill{display:inline-block;border-radius:99px;padding:2px 9px;font-size:12px;font-weight:600;background:#e9e5dc}
.printing{background:#fde4d8;color:#a33a10}.paused{background:#fbefd3;color:#7a5306}.finished{background:#dcefe3;color:var(--ok)}.error{background:#f8dcd6;color:var(--danger)}.offline{background:#ebe8e2;color:var(--muted)}
.bar{height:6px;background:#e9e5dc;border-radius:99px;overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:var(--brand)}
.hint{background:#fff7ef;border:1px solid #f6d5c0;border-radius:8px;padding:10px 12px;font-size:13px}
.err{color:var(--danger);font-size:13px}.okc{color:var(--ok)}
code{font-family:ui-monospace,monospace;font-size:13px}
</style></head><body><main>
<div class="top"><div class="logo"><div class="mark"><i></i><i></i><i></i></div><div><h1>snk3d conector</h1><div class="muted small" id="ver"></div></div></div><div id="conn" class="small"></div></div>

<section id="pairBox" style="display:none"><h2>1. Ligar ao SNK3D</h2><div class="card">
<p style="margin-top:0">No SNK3D, abra <b>Impressoras → Conector</b>, clique em <b>Gerar código</b> e digite aqui:</p>
<div class="row"><input id="code" placeholder="ABCD-EFGH" style="max-width:200px;text-transform:uppercase;font-family:ui-monospace,monospace"><button class="accent" id="pairBtn">Ligar</button></div>
<p class="err" id="pairErr"></p></div></section>

<section><h2>Impressoras na rede</h2>
<div class="card" id="list"></div></section>

<section><h2 id="formTitle">Adicionar impressora</h2><div class="card">
<div class="grid">
<label><span>Marca / sistema</span><select id="kind"></select></label>
<label><span>Nome</span><input id="name" placeholder="Ex.: Kobra X da bancada"></label>
<label><span>IP na rede</span><input id="host" placeholder="192.168.0.50"></label>
<label class="f-serial"><span>Número de série</span><input id="serial" placeholder="01P00A..."></label>
<label class="f-access"><span>Código de acesso LAN</span><input id="accessCode" placeholder="8 dígitos"></label>
<label class="f-user"><span>Usuário</span><input id="user" placeholder="maker"></label>
<label class="f-pass"><span>Senha</span><input id="password" type="password"></label>
<label class="f-key"><span>Chave de API</span><input id="apiKey"></label>
<label class="f-port"><span>Porta (opcional)</span><input id="port" inputmode="numeric"></label>
<label><span>É qual impressora no SNK3D?</span><select id="snk"></select></label>
</div>
<p class="hint" id="help"></p>
<div class="row"><button id="save">Salvar e conectar</button><button class="ghost" id="cancel" style="display:none">Cancelar edição</button><span class="err" id="formErr"></span></div>
</div></section>

<p class="muted small" id="foot"></p>
</main>
<script>
const H={"X-SNK3D":"1","Content-Type":"application/json"};
const HELP={
 bambu:"Na impressora: Configurações → Rede/WLAN → ligue <b>Modo LAN</b> (ou o <b>Modo desenvolvedor</b> nos firmwares novos) e anote o <b>código de acesso</b>. O número de série aparece em Configurações → Dispositivo.",
 anycubic:"Na tela da impressora, ligue o <b>LAN Mode</b> (isso tira a impressora da conta Anycubic na nuvem; dá para religar depois pelo app). Só precisa do IP.",
 moonraker:"Para Klipper (Creality K1/K2 com Moonraker, Elegoo Neptune 4, Sovol, Voron, Anycubic com Rinkhals…). Só o IP. Porta padrão 7125.",
 prusalink:"MK4, MK3.9, Core One, XL, MINI: na impressora, Configurações → Rede → PrusaLink mostra o usuário (<code>maker</code>) e a senha.",
 octoprint:"No OctoPrint: Configurações → Application Keys (ou API) → gere uma chave.",
 elegoo:"Centauri Carbon e outras com SDCP: só o IP (a impressora e o computador precisam estar na mesma rede)."
};
const FIELDS={bambu:["serial","access"],anycubic:[],moonraker:["port","key"],prusalink:["user","pass","key","port"],octoprint:["key","port"],elegoo:[]};
const STATE={idle:"Livre",printing:"Imprimindo",paused:"Pausada",finished:"Terminou",error:"Erro",offline:"Sem conexão"};
let S=null,editing=null;const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function showFields(){const k=$("kind").value;for(const f of ["serial","access","user","pass","key","port"])document.querySelector(".f-"+f).style.display=FIELDS[k].includes(f)?"":"none";$("help").innerHTML=HELP[k];}
async function load(){const r=await fetch("/api/state",{headers:H});S=await r.json();render();}
function render(){
 $("ver").textContent="versão "+S.version;
 $("conn").innerHTML=S.paired?'<span class="okc">● Ligado a <b>'+esc(S.orgName||"SNK3D")+'</b></span> · <button class="ghost" id="unpair" style="padding:4px 8px">Desligar</button>':'<span class="err">● Não ligado ao SNK3D</span>';
 $("pairBox").style.display=S.paired?"none":"";
 if($("unpair"))$("unpair").onclick=async()=>{if(!window.confirm("Desligar este Conector do SNK3D?"))return;await fetch("/api/unpair",{method:"POST",headers:H});load();};
 if(!$("kind").options.length){for(const[k,v] of Object.entries(S.kinds)){const o=document.createElement("option");o.value=k;o.textContent=v;$("kind").appendChild(o);}showFields();}
 const sel=$("snk"),cur=sel.value;sel.innerHTML='<option value="">— escolher —</option>'+S.snkPrinters.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");sel.value=cur;
 const snkName=id=>(S.snkPrinters.find(p=>p.id===id)||{}).name;
 $("list").innerHTML=S.printers.length?'<table><tr><th>Impressora</th><th>Status</th><th>No SNK3D</th><th></th></tr>'+S.printers.map(p=>{const st=p.status||{state:"offline"};
  const prog=st.progress!=null&&(st.state==="printing"||st.state==="paused")?'<div class="bar"><i style="width:'+st.progress+'%"></i></div><div class="small muted">'+st.progress+'%'+(st.remaining_min!=null?' · faltam '+Math.floor(st.remaining_min/60)+'h'+String(st.remaining_min%60).padStart(2,"0"):"")+(st.job_name?' · '+esc(st.job_name):"")+'</div>':"";
  return '<tr><td><b>'+esc(p.name)+'</b><div class="small muted">'+esc(S.kinds[p.kind])+' · '+esc(p.host)+'</div></td><td><span class="pill '+st.state+'">'+STATE[st.state]+'</span>'+prog+(st.message&&st.state!=="printing"?'<div class="small muted">'+esc(st.message)+'</div>':"")+'</td><td class="small">'+(p.snkPrinterId?esc(snkName(p.snkPrinterId)||"—"):'<span class="err">não ligada</span>')+'</td><td class="row" style="justify-content:flex-end"><button class="ghost" data-edit="'+p.id+'">Editar</button><button class="ghost" data-del="'+p.id+'">Remover</button></td></tr>';}).join("")+'</table>':'<p class="muted" style="margin:0">Nenhuma impressora ainda. Adicione abaixo.</p>';
 document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(!window.confirm("Remover esta impressora do Conector?"))return;await fetch("/api/printers/"+b.dataset.del,{method:"DELETE",headers:H});load();});
 document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>edit(S.printers.find(p=>p.id===b.dataset.edit)));
 const lp=S.lastPush;$("foot").innerHTML=(lp?(lp.ok?"Último envio ao SNK3D: "+new Date(lp.at).toLocaleTimeString("pt-BR")+" ("+esc(lp.msg)+")":'<span class="err">Envio ao SNK3D falhou: '+esc(lp.msg)+'</span>'):"")+'<br>Configuração (com as senhas das impressoras) fica só neste computador: <code>'+esc(S.dir)+'</code>. Código aberto (AGPL-3.0).';
}
function edit(p){editing=p.id;$("formTitle").textContent="Editar "+p.name;$("kind").value=p.kind;showFields();for(const f of ["name","host","serial","user","port"])$(f).value=p[f]??"";for(const f of ["accessCode","password","apiKey"]){$(f).value="";$(f).placeholder=p["has"+f[0].toUpperCase()+f.slice(1)]?"(guardado — deixe vazio para manter)":"";}$("snk").value=p.snkPrinterId||"";$("cancel").style.display="";window.scrollTo(0,document.body.scrollHeight);}
function clearForm(){editing=null;$("formTitle").textContent="Adicionar impressora";for(const f of ["name","host","serial","user","port","accessCode","password","apiKey"]){$(f).value="";}$("cancel").style.display="none";$("formErr").textContent="";}
$("kind").onchange=showFields;$("cancel").onclick=clearForm;
$("save").onclick=async()=>{const b={id:editing,kind:$("kind").value,name:$("name").value,host:$("host").value,serial:$("serial").value,accessCode:$("accessCode").value,user:$("user").value,password:$("password").value,apiKey:$("apiKey").value,port:$("port").value,snkPrinterId:$("snk").value};
 const r=await fetch("/api/printers",{method:"POST",headers:H,body:JSON.stringify(b)});const j=await r.json();if(!r.ok){$("formErr").textContent=j.error;return;}clearForm();load();};
$("pairBtn").onclick=async()=>{$("pairErr").textContent="";const r=await fetch("/api/pair",{method:"POST",headers:H,body:JSON.stringify({code:$("code").value})});const j=await r.json();if(!r.ok){$("pairErr").textContent=j.error;return;}load();};
load();setInterval(load,4000);
</script></body></html>`;
