(function () {
"use strict";
const USGS="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
const GEO="https://geocoding-api.open-meteo.com/v1/search";
const WEATHER="https://api.open-meteo.com/v1/forecast";
const SAT_DATA="https://celestrak.org/NORAD/elements/gp.php?GROUP=STATIONS&FORMAT=3LE";
const SAT_CDNS=["https://cdn.jsdelivr.net/npm/satellite.js@6.0.1/dist/satellite.min.js","https://unpkg.com/satellite.js@6.0.1/dist/satellite.min.js"];
const CDNS=["https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js","https://unpkg.com/globe.gl@2.46.2/dist/globe.gl.min.js"];
let root=null, globe=null, quakes=[], active=false, timer=null, libraryPromise=null, satellitePromise=null, satellites=[], satelliteTimer=null;
const layers={earthquakes:{label:"Terremotos",available:true},weather:{label:"Clima",available:true},aircraft:{label:"Aeronaves"},ships:{label:"Embarcações"},satellites:{label:"Satélites",available:true},fires:{label:"Incêndios"}};
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function loadLibrary(){
 if(typeof window.Globe==="function")return Promise.resolve();
 if(libraryPromise)return libraryPromise;
 libraryPromise=(async()=>{
  let lastError=null;
  for(const src of CDNS){
   try{
    await new Promise((resolve,reject)=>{
     const s=document.createElement("script");s.src=src;s.async=true;
     const timeout=setTimeout(()=>{s.remove();reject(new Error("Tempo esgotado ao carregar "+src));},18000);
     s.onload=()=>{clearTimeout(timeout);if(typeof window.Globe==="function")resolve();else reject(new Error("A biblioteca carregou sem disponibilizar Globe."));};
     s.onerror=()=>{clearTimeout(timeout);s.remove();reject(new Error("Falha ao carregar "+src));};
     document.head.appendChild(s);
    });
    return;
   }catch(err){lastError=err;console.warn("God Eyes CDN:",src,err);}
  }
  throw lastError||new Error("Não foi possível carregar a biblioteca 3D.");
 })();
 return libraryPromise;
}
function loadSatelliteLibrary(){
 if(window.satellite&&typeof window.satellite.twoline2satrec==="function")return Promise.resolve();
 if(satellitePromise)return satellitePromise;
 satellitePromise=(async()=>{let lastError=null;for(const src of SAT_CDNS){try{await new Promise((resolve,reject)=>{const el=document.createElement("script");el.src=src;el.async=true;const timeout=setTimeout(()=>{el.remove();reject(new Error("Tempo esgotado ao carregar o propagador orbital."));},15000);el.onload=()=>{clearTimeout(timeout);if(window.satellite&&typeof window.satellite.twoline2satrec==="function")resolve();else reject(new Error("satellite.js carregou sem a API esperada."));};el.onerror=()=>{clearTimeout(timeout);el.remove();reject(new Error("Falha ao carregar satellite.js."));};document.head.appendChild(el);});return;}catch(e){lastError=e;console.warn("God Eyes satellite CDN:",src,e);}}throw lastError||new Error("Propagador orbital indisponível.");})();
 return satellitePromise;
}
function parseThreeLineElements(raw){
 const lines=String(raw||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out=[];
 for(let i=0;i<lines.length-2;i++){if(lines[i+1].startsWith("1 ")&&lines[i+2].startsWith("2 ")){out.push({name:lines[i].replace(/^0\s*/,"").trim()||"Satélite",line1:lines[i+1],line2:lines[i+2]});i+=2;}}
 return out;
}
async function getStationElements(){
 const key="nexaGodEyesStationsV1",now=Date.now();
 try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(saved&&saved.text&&now-saved.time<7200000)return{elements:parseThreeLineElements(saved.text),cached:true};}catch(e){}
 const response=await fetch(SAT_DATA,{cache:"no-store"});if(!response.ok)throw new Error("CelesTrak HTTP "+response.status+". A fonte pode estar limitando consultas; não vou repetir a requisição.");
 const raw=await response.text();if(!raw.includes("\n1 ")&&!raw.startsWith("1 "))throw new Error("A fonte orbital retornou um formato inesperado.");
 try{localStorage.setItem(key,JSON.stringify({time:now,text:raw}));}catch(e){}
 return{elements:parseThreeLineElements(raw),cached:false};
}
function propagateSatellites(){
 if(!globe||!satellites.length||!window.satellite)return;
 const api=window.satellite,now=new Date(),gmst=api.gstime(now),points=[];
 satellites.forEach(item=>{try{const pv=api.propagate(item.satrec,now);if(!pv||!pv.position)return;const geo=api.eciToGeodetic(pv.position,gmst),lat=api.degreesLat(geo.latitude),lng=api.degreesLong(geo.longitude),height=geo.height;if(!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(height))return;points.push({lat,lng,alt:Math.max(.006,height/6371),radius:.22,name:item.name,altitude:Math.round(height),color:"#b99cff"});}catch(e){}});
 globe.pointsData([]).particlesData([{particles:points}]).particlesList("particles").particleLat("lat").particleLng("lng").particleAltitude("alt").particleLabel(p=>p.name+" · "+p.altitude.toLocaleString("pt-BR")+" km").particlesSize(1.8).particlesSizeAttenuation(false).particlesColor("#b99cff");
}
function renderSatellitePanel(cached){
 root.querySelector(".gev-stat-grid .gev-stat:first-child span").textContent="SATÉLITES RASTREADOS";
 root.querySelector(".gev-stat-grid .gev-stat:first-child small").textContent="Grupo público de estações";
 root.querySelector("#gevQuakeCount").textContent=String(satellites.length);
 root.querySelector(".gev-stat-grid .gev-stat:last-child span").textContent="PROPAGAÇÃO ORBITAL";
 root.querySelector(".gev-stat-grid .gev-stat:last-child strong").textContent="SGP4";
 root.querySelector(".gev-stat-grid .gev-stat:last-child small").textContent="Posições calculadas no navegador";
 root.querySelector(".gev-feed-heading span").textContent="OBJETOS EM ÓRBITA";
 root.querySelector(".gev-feed-heading small").textContent="CELESTRAK";
 root.querySelector("#gevFeed").innerHTML=satellites.map(s=>'<div class="gev-feed-item"><span class="gev-magnitude">✦</span><span class="gev-feed-copy"><b>'+esc(s.name)+'</b><small>Catálogo '+esc(s.satrec.satnum)+'</small></span><span class="gev-feed-arrow">●</span></div>').join("")||'<div class="gev-empty">Nenhum satélite válido na fonte.</div>';
 root.querySelector(".gev-data-source span").textContent="FONTE: CELESTRAK · POSIÇÕES SGP4";
 root.querySelector(".gev-data-source a").href="https://celestrak.org/NORAD/documentation/gp-data-formats.php";
 root.querySelector("#gevUpdated").textContent=(cached?"CACHE LOCAL · ":"DADOS RECEBIDOS · ")+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}
async function activateSatellites(){
 status("Carregando elementos orbitais públicos…");
 try{
  await loadSatelliteLibrary();
  const result=await getStationElements();
  satellites=result.elements.map(e=>({name:e.name,satrec:window.satellite.twoline2satrec(e.line1,e.line2)})).filter(x=>x.satrec&&!x.satrec.error);
  if(!satellites.length)throw new Error("A fonte não retornou elementos orbitais válidos.");
  renderSatellitePanel(result.cached);propagateSatellites();
  clearInterval(satelliteTimer);satelliteTimer=setInterval(propagateSatellites,3000);
  status(satellites.length+" objetos orbitais acompanhados. Elementos armazenados por até 2 horas.");
  toast(satellites.length+" satélites/estações carregados de CelesTrak.");
 }catch(e){status("Falha na camada de satélites: "+e.message);toast("Satélites: "+e.message);console.error("God Eyes satellites:",e);}
}
function renderEarthquakePanel(){
 root.querySelector(".gev-stat-grid .gev-stat:first-child span").textContent="EVENTOS SÍSMICOS";
 root.querySelector(".gev-stat-grid .gev-stat:first-child small").textContent="Magnitude 2.5+ · 24h";
 root.querySelector("#gevQuakeCount").textContent=String(quakes.length);
 root.querySelector(".gev-stat-grid .gev-stat:last-child span").textContent="MAIOR MAGNITUDE";
 root.querySelector(".gev-stat-grid .gev-stat:last-child strong").textContent=quakes.length?Math.max(...quakes.map(q=>Number(q.properties.mag)||0)).toFixed(1):"—";
 root.querySelector(".gev-stat-grid .gev-stat:last-child small").textContent="Evento no período";
 root.querySelector(".gev-feed-heading span").textContent="ATIVIDADE RECENTE";
 root.querySelector(".gev-feed-heading small").textContent="USGS";
 root.querySelector(".gev-data-source span").textContent="FONTE: U.S. GEOLOGICAL SURVEY";
 root.querySelector(".gev-data-source a").href="https://earthquake.usgs.gov/earthquakes/feed/";
 renderFeed();
}
function createUI(){
 if(root)return;
 root=document.createElement("section");root.id="godEyesView";root.setAttribute("aria-label","God Eyes View");
 root.innerHTML=
 '<header class="gev-topbar"><div class="gev-brand"><div class="gev-brand-mark"><i></i><i></i><i></i></div><div><strong>GOD EYES VIEW</strong><small>Central de observação global <i></i> NEXA conectada</small></div></div><div class="gev-top-actions"><span class="gev-live"><i></i> DADOS PÚBLICOS</span><button class="gev-icon-btn" data-action="refresh" title="Atualizar">↻</button><button class="gev-exit" data-action="exit">Voltar à NEXA <b>×</b></button></div></header>'+
 '<main class="gev-main"><aside class="gev-panel gev-left"><div class="gev-panel-heading"><span>CAMADAS</span><small>VISUALIZAÇÃO</small><button class="gev-panel-toggle" data-action="toggle-layers" aria-expanded="true" aria-label="Recolher camadas">⌃</button></div><div class="gev-layer-list">'+
 '<button class="gev-layer active" data-layer="earthquakes"><span class="gev-layer-icon">⌁</span><span><b>Terremotos</b><small>Feed sísmico global</small></span><i>AO VIVO</i></button>'+
 '<button class="gev-layer" data-layer="weather"><span class="gev-layer-icon">☼</span><span><b>Clima</b><small>Condições por cidade</small></span><i>CONSULTA</i></button>'+
 '<button class="gev-layer pending" data-layer="aircraft"><span class="gev-layer-icon">✈</span><span><b>Aeronaves</b><small>Fonte não conectada</small></span><i>PENDENTE</i></button>'+
 '<button class="gev-layer pending" data-layer="ships"><span class="gev-layer-icon">⌁</span><span><b>Embarcações</b><small>Fonte não conectada</small></span><i>PENDENTE</i></button>'+
 '<button class="gev-layer" data-layer="satellites"><span class="gev-layer-icon">✦</span><span><b>Satélites</b><small>Órbitas públicas SGP4</small></span><i>DISPONÍVEL</i></button>'+
 '<button class="gev-layer pending" data-layer="fires"><span class="gev-layer-icon">♨</span><span><b>Incêndios</b><small>Fonte não conectada</small></span><i>PENDENTE</i></button></div>'+
 '<div class="gev-panel-note">ⓘ Camadas dependem de fontes públicas. Disponibilidade, precisão e atualização variam conforme o provedor.</div>'+
 '<div class="gev-location-box"><label for="gevSearch">LOCALIZAR REGIÃO</label><div class="gev-search-row"><input id="gevSearch" type="search" placeholder="Cidade ou país"><button data-action="search">⌕</button></div><div class="gev-search-result" id="gevSearchResult">Busque um local para centralizar o globo.</div></div></aside>'+
 '<section class="gev-globe-stage"><div class="gev-grid-overlay"></div><div class="gev-globe" id="gevGlobe"></div><div class="gev-globe-label gev-label-top"><span>VISÃO GLOBAL</span><b>3D / INTERATIVA</b></div><div class="gev-globe-label gev-label-bottom">ARRASTE PARA GIRAR · ROLE PARA APROXIMAR</div><div class="gev-center-readout" id="gevCenterReadout">PLANETA TERRA <i></i> SISTEMA ATIVO</div></section>'+
 '<aside class="gev-panel gev-right"><div class="gev-panel-heading"><span>INTELIGÊNCIA GLOBAL</span><small id="gevUpdated">AGUARDANDO</small></div><div class="gev-stat-grid"><div class="gev-stat"><span>EVENTOS SÍSMICOS</span><strong id="gevQuakeCount">—</strong><small>Magnitude 2.5+ · 24h</small></div><div class="gev-stat"><span>MAIOR MAGNITUDE</span><strong id="gevMaxMagnitude">—</strong><small>Evento no período</small></div></div><div class="gev-feed-heading"><span>ATIVIDADE RECENTE</span><small>USGS</small></div><div class="gev-feed" id="gevFeed"><div class="gev-loading">Conectando ao feed sísmico…</div></div><div class="gev-data-source"><i></i><span>FONTE: U.S. GEOLOGICAL SURVEY</span><a href="https://earthquake.usgs.gov/earthquakes/feed/" target="_blank" rel="noopener noreferrer">DETALHES ↗</a></div></aside></main>'+
 '<footer class="gev-commandbar"><div class="gev-command-orb"><i></i></div><div class="gev-command-copy"><b>NEXA</b><small id="gevStatus">Modo de observação ativo. Envie comandos abaixo.</small></div><form id="gevCommandForm"><input id="gevCommandInput" autocomplete="off" placeholder="Ex.: mostrar terremotos ou localizar Xapuri"><button type="submit">ENVIAR ↗</button></form></footer><div class="gev-toast" id="gevToast" role="status"></div>';
 if(window.matchMedia&&window.matchMedia("(max-width:700px)").matches){root.querySelector(".gev-left").classList.add("is-collapsed");const toggle=root.querySelector(".gev-panel-toggle");toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Expandir camadas");toggle.textContent="⌄";}
 document.body.appendChild(root);
 root.addEventListener("click",e=>{
  const a=e.target.closest("[data-action]");if(a){if(a.dataset.action==="exit")deactivate();if(a.dataset.action==="refresh")refresh(true);if(a.dataset.action==="search")searchLocation();if(a.dataset.action==="toggle-layers"){const panel=root.querySelector(".gev-left"),toggle=root.querySelector(".gev-panel-toggle"),collapsed=panel.classList.toggle("is-collapsed");toggle.setAttribute("aria-expanded",String(!collapsed));toggle.setAttribute("aria-label",collapsed?"Expandir camadas":"Recolher camadas");toggle.textContent=collapsed?"⌄":"⌃";}}
  const l=e.target.closest("[data-layer]");if(l)selectLayer(l.dataset.layer);
  const q=e.target.closest("[data-quake-index]");if(q)focusQuake(Number(q.dataset.quakeIndex));
 });
 root.querySelector("#gevSearch").addEventListener("keydown",e=>{if(e.key==="Enter")searchLocation();});
 root.querySelector("#gevCommandForm").addEventListener("submit",e=>{e.preventDefault();const f=root.querySelector("#gevCommandInput"),v=f.value.trim();if(!v)return;f.value="";handleCommand(v).then(r=>{if(r&&r.reply)status(r.reply);else status("Comando não reconhecido. Tente localizar uma cidade ou mostrar terremotos.");});});
}
function toast(t){if(!root)return;const e=root.querySelector("#gevToast");e.textContent=t;e.classList.add("show");clearTimeout(e._timer);e._timer=setTimeout(()=>e.classList.remove("show"),3200);}
function status(t){if(root)root.querySelector("#gevStatus").textContent=t;}
function initGlobe(){
 const target=root&&root.querySelector("#gevGlobe");
 if(!target)throw new Error("Área do globo não encontrada.");
 if(globe&&typeof globe.pointOfView==="function"){
  const r=target.getBoundingClientRect();if(r.width&&r.height)globe.width(r.width).height(r.height);
  globe.resumeAnimation&&globe.resumeAnimation();return;
 }
 if(typeof window.Globe!=="function")throw new Error("Biblioteca Globe.gl não disponível.");
 // A API atual do Globe.gl recebe o elemento no construtor (new Globe(element)).
 globe=new window.Globe(target,{rendererConfig:{antialias:true,alpha:true}});
 if(!globe||typeof globe.pointOfView!=="function")throw new Error("A biblioteca 3D não criou uma instância válida.");
 const w=Math.max(1,target.clientWidth),h=Math.max(1,target.clientHeight);
 globe.width(w).height(h).backgroundColor("rgba(0,0,0,0)")
  .globeImageUrl("https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg")
  .bumpImageUrl("https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png")
  .showAtmosphere(true).atmosphereColor("#4da6ff").atmosphereAltitude(.19)
  .pointsData([]).pointLat("lat").pointLng("lng").pointAltitude("alt")
  .pointRadius("radius").pointColor("color").pointResolution(12)
  .onPointClick(p=>{if(p&&p.properties)focusQuakeById(p.properties.id);});
 const controls=globe.controls();
 if(controls){controls.autoRotate=true;controls.autoRotateSpeed=.32;controls.enableDamping=true;controls.minDistance=115;controls.maxDistance=520;}
 globe.pointOfView({lat:-14.2,lng:-51.9,altitude:2.15},1000);
 if(!window.__nexaGodEyesResizeBound){
  window.__nexaGodEyesResizeBound=true;
  window.addEventListener("resize",()=>{if(!active||!globe)return;const el=root&&root.querySelector("#gevGlobe"),r=el&&el.getBoundingClientRect();if(r&&r.width&&r.height)globe.width(r.width).height(r.height);});
 }
}
function renderFeed(){
 const feed=root.querySelector("#gevFeed"),max=quakes.reduce((m,q)=>Math.max(m,q.properties.mag||0),0);
 root.querySelector("#gevQuakeCount").textContent=String(quakes.length);root.querySelector("#gevMaxMagnitude").textContent=max?max.toFixed(1):"—";
 if(!quakes.length){feed.innerHTML='<div class="gev-empty">Nenhum evento no feed selecionado.</div>';return;}
 feed.innerHTML=quakes.slice(0,35).map((q,i)=>{const p=q.properties||{},m=Number(p.mag||0),place=esc(p.place||"Local não informado"),date=p.time?new Date(p.time).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"Horário indisponível";return '<button class="gev-feed-item" data-quake-index="'+i+'"><span class="gev-magnitude">'+m.toFixed(1)+'</span><span class="gev-feed-copy"><b>'+place+'</b><small>'+date+'</small></span><span class="gev-feed-arrow">↗</span></button>';}).join("");
}
async function refresh(showToast){
 if(!root)return;const feed=root.querySelector("#gevFeed");if(!quakes.length)feed.innerHTML='<div class="gev-loading">Atualizando dados sísmicos…</div>';
 try{
  const r=await fetch(USGS,{cache:"no-store"});if(!r.ok)throw new Error("USGS HTTP "+r.status);const data=await r.json();
  quakes=(data.features||[]).filter(q=>q.geometry&&q.geometry.coordinates&&Number.isFinite(Number(q.properties&&q.properties.mag))).sort((a,b)=>(b.properties.time||0)-(a.properties.time||0));
  if(globe&&typeof globe.pointsData==="function")globe.pointsData(quakes.map(q=>{const c=q.geometry.coordinates,m=Math.max(0,Number(q.properties.mag||0));return{lat:c[1],lng:c[0],alt:.012+Math.min(m,7)*.006,radius:.12+Math.min(m,7)*.035,color:m>=5?"#ff6b6b":m>=4?"#ffb45f":"#5bc8ff",properties:{id:q.id}};}));
  renderFeed();root.querySelector("#gevUpdated").textContent="ATUALIZADO "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});if(showToast)toast("Feed sísmico atualizado.");
 }catch(err){feed.innerHTML='<div class="gev-empty">Não foi possível carregar o feed do USGS. Tente atualizar.</div>';root.querySelector("#gevUpdated").textContent="FALHA NA CONEXÃO";if(showToast)toast("Falha ao atualizar o feed.");console.error("God Eyes USGS:",err);}
}
function focusQuake(i){const q=quakes[i];if(!q||!globe)return;const c=q.geometry.coordinates;globe.pointOfView({lat:c[1],lng:c[0],altitude:.75},1200);status("Foco em evento sísmico: "+(q.properties.place||"local não informado")+".");}
function focusQuakeById(id){const i=quakes.findIndex(q=>q.id===id);if(i>=0)focusQuake(i);}
async function geocode(query){
 const r=await fetch(GEO+"?name="+encodeURIComponent(query)+"&count=1&language=pt&format=json");if(!r.ok)throw new Error("Serviço de localização indisponível.");const d=await r.json();return d.results&&d.results[0];
}
async function searchLocation(){
 const field=root.querySelector("#gevSearch"),q=field.value.trim();if(!q)return;const box=root.querySelector("#gevSearchResult");box.textContent="Buscando localização…";
 try{const p=await geocode(q);if(!p){box.textContent="Nenhum local encontrado.";return;}if(!globe||typeof globe.pointOfView!=="function"){box.textContent="Local encontrado, mas o globo ainda não está disponível.";return;}globe.pointOfView({lat:p.latitude,lng:p.longitude,altitude:.72},1400);box.textContent=[p.name,p.admin1,p.country].filter(Boolean).join(", ");root.querySelector("#gevCenterReadout").textContent="FOCO: "+p.name.toUpperCase()+" · "+p.latitude.toFixed(2)+" / "+p.longitude.toFixed(2);status("Globo centralizado em "+p.name+", "+p.country+".");}
 catch(e){box.textContent="Falha ao consultar localização.";toast(e.message);}
}
async function weather(query){
 const q=query||root.querySelector("#gevSearch").value.trim();if(!q){root.querySelector("#gevSearchResult").textContent="Digite uma cidade para consultar o clima.";root.querySelector("#gevSearch").focus();return "Informe uma cidade no campo Localizar região.";}
 try{const p=await geocode(q);if(!p)return"Não encontrei esse local.";const r=await fetch(WEATHER+"?latitude="+p.latitude+"&longitude="+p.longitude+"&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto");if(!r.ok)throw new Error("Serviço meteorológico indisponível.");const d=await r.json(),c=d.current||{};if(!globe||typeof globe.pointOfView!=="function")return"Clima consultado, mas o globo ainda não está disponível para centralizar a região.";globe.pointOfView({lat:p.latitude,lng:p.longitude,altitude:.72},1200);root.querySelector("#gevSearch").value=p.name;root.querySelector("#gevSearchResult").textContent=p.name+", "+p.country;root.querySelector("#gevCenterReadout").textContent="CLIMA: "+p.name.toUpperCase();const msg=p.name+": "+c.temperature_2m+"°C, sensação de "+c.apparent_temperature+"°C, umidade "+c.relative_humidity_2m+"% e vento "+c.wind_speed_10m+" km/h.";status(msg);toast(msg);return"Clima consultado. "+msg;}
 catch(e){return"Não consegui consultar o clima: "+e.message;}
}
function selectLayer(name){
 if(!layers[name])return;const info=layers[name];if(!info.available){toast(info.label+": fonte de dados ainda não conectada.");status("A camada "+info.label.toLowerCase()+" ainda precisa de uma fonte de dados.");return;}
 root.querySelectorAll(".gev-layer").forEach(b=>b.classList.toggle("active",b.dataset.layer===name));
 if(name==="earthquakes"){clearInterval(satelliteTimer);satelliteTimer=null;if(globe){globe.particlesData([]);globe.pointsData(quakes.map(q=>{const c=q.geometry.coordinates,m=Math.max(0,Number(q.properties.mag||0));return{lat:c[1],lng:c[0],alt:.012+Math.min(m,7)*.006,radius:.12+Math.min(m,7)*.035,color:m>=5?"#ff6b6b":m>=4?"#ffb45f":"#5bc8ff",properties:{id:q.id}};}));}renderEarthquakePanel();status("Camada de terremotos ativa. "+quakes.length+" eventos recebidos do USGS.");}
 if(name==="weather"){clearInterval(satelliteTimer);satelliteTimer=null;if(globe){globe.pointsData([]);globe.particlesData([]);}status("Camada climática disponível por consulta de cidade.");root.querySelector("#gevSearch").focus();}
 if(name==="satellites")activateSatellites();
}
async function handleCommand(raw){
 const text=String(raw||"").trim(),n=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[.!?]+$/,"");
 if(/^(nexa[, :]*)?(ativar|ativa|abra|abrir|iniciar|inicie)\s+(o\s+)?(modo\s+)?(god eyes view|god eye view|olhos de deus|visao de deus)$/.test(n)){await activate();return{handled:true,reply:"God Eyes View ativado. O globo e as camadas disponíveis estão na tela."};}
 if(/^(nexa[, :]*)?(desativar|fechar|sair|voltar)\s+(o\s+)?(god eyes view|god eye view|modo olhos de deus|olhos de deus)$/.test(n)){deactivate();return{handled:true,reply:"Voltando para a interface principal da NEXA."};}
 if(!active)return{handled:false};
 if(/\b(terremotos|abalos sismicos)\b/.test(n)&&/\b(mostrar|exibir|ativar|ligar|ver)\b/.test(n)){selectLayer("earthquakes");return{handled:true,reply:"Camada de terremotos selecionada. Os dados vêm do feed público do USGS."};}
 if(/\b(clima|tempo)\b/.test(n)&&/\b(mostrar|consultar|ver|como esta|qual esta)\b/.test(n)){const m=text.match(/\b(?:em|de|na|no)\s+(.+)$/i);selectLayer("weather");return{handled:true,reply:await weather(m?m[1].trim():"")};}
 if(/\b(aeronaves|avioes)\b/.test(n))return{handled:true,reply:"A camada de aeronaves está prevista, mas ainda não possui uma fonte de dados conectada."};
 if(/\b(embarcacoes|navios)\b/.test(n))return{handled:true,reply:"A camada de embarcações está prevista, mas ainda não possui uma fonte de dados conectada."};
 if(/\b(satelites)\b/.test(n)){selectLayer("satellites");return{handled:true,reply:"Ativando a camada de satélites. Os elementos orbitais vêm do catálogo público da CelesTrak e as posições são calculadas no navegador com SGP4."};}
 if(/\b(incendios|queimadas)\b/.test(n))return{handled:true,reply:"A camada de incêndios está prevista, mas ainda não possui uma fonte de dados conectada."};
 if(/\b(localizar|foque|focar|centralizar)\b/.test(n)){const q=text.replace(/.*?\b(?:localizar|foque|focar|centralizar)\b/i,"").trim();if(q){root.querySelector("#gevSearch").value=q;await searchLocation();return{handled:true,reply:"Localização pesquisada: "+q+"."};}}
 if(/\b(atualizar|recarregar)\b/.test(n)){await refresh(true);return{handled:true,reply:"Solicitei a atualização dos dados sísmicos."};}
 return{handled:false};
}
async function activate(){
 createUI();active=true;document.body.classList.add("god-eyes-active");
 try{await loadLibrary();if(!active)return;initGlobe();await refresh(false);clearInterval(timer);timer=setInterval(()=>refresh(false),300000);status("Modo de observação ativo. Dados sísmicos atualizados a cada 5 minutos.");}
 catch(e){root.querySelector("#gevGlobe").innerHTML='<div class="gev-globe-error">Não foi possível iniciar o globo 3D.<br><small>'+esc(e.message)+'</small></div>';toast(e.message);}
}
function deactivate(){active=false;document.body.classList.remove("god-eyes-active");clearInterval(timer);timer=null;clearInterval(satelliteTimer);satelliteTimer=null;}
function addEntryButton(){const group=document.querySelector(".topbar-nav-group");if(!group||document.getElementById("godEyesEntryButton"))return;const b=document.createElement("button");b.type="button";b.id="godEyesEntryButton";b.className="god-eyes-entry";b.textContent="◎ God Eyes";b.title="Abrir God Eyes View";b.addEventListener("click",activate);group.insertBefore(b,group.firstChild);}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active)deactivate();});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addEntryButton);else addEntryButton();
window.NEXAGodEyes={activate,deactivate,handleCommand,isActive:()=>active};
})();