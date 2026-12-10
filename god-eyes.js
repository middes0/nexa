(function () {
"use strict";
const USGS="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
const GEO="https://geocoding-api.open-meteo.com/v1/search";
const WEATHER="https://api.open-meteo.com/v1/forecast";
const SAT_DATA="https://celestrak.org/NORAD/elements/gp.php?GROUP=STATIONS&FORMAT=3LE";
const AIRCRAFT_API="https://api.adsb.lol/v2";
const WEATHER_API="https://api.open-meteo.com/v1/forecast";
const FIRES_API="https://eonet.gsfc.nasa.gov/api/v3/events";
const SAT_CDNS=["https://cdn.jsdelivr.net/npm/satellite.js@6.0.1/dist/satellite.min.js","https://unpkg.com/satellite.js@6.0.1/dist/satellite.min.js"];
const CDNS=["https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js","https://unpkg.com/globe.gl@2.46.2/dist/globe.gl.min.js"];
let root=null, globe=null, quakes=[], active=false, timer=null, libraryPromise=null, satellitePromise=null, satellites=[], satelliteTimer=null, activeLayer="earthquakes", layerTimer=null, shipSocket=null, shipVessels=new Map(), weatherCity="";
const layers={earthquakes:{label:"Terremotos",available:true},weather:{label:"Clima",available:true},aircraft:{label:"Aeronaves",available:true},ships:{label:"Embarcações",available:true},satellites:{label:"Satélites",available:true},fires:{label:"Incêndios",available:true}};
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
 if(!globe||!satellites.length||!window.satellite||activeLayer!=="satellites")return;
 const api=window.satellite,now=new Date(),gmst=api.gstime(now),points=[];
 satellites.forEach(item=>{
  try{
   const pv=api.propagate(item.satrec,now);
   if(!pv||!pv.position||!Number.isFinite(pv.position.x)||!Number.isFinite(pv.position.y)||!Number.isFinite(pv.position.z))return;
   const geo=api.eciToGeodetic(pv.position,gmst);
   const lat=api.degreesLat(geo.latitude),lng=api.degreesLong(geo.longitude),height=Number(geo.height);
   if(!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(height)||height<0)return;
   points.push({
    lat,lng,
    alt:Math.max(.008,Math.min(.18,height/6371)),
    radius:1.05,
    name:item.name,
    altitude:Math.round(height),
    color:"#c7a5ff"
   });
  }catch(e){console.warn("God Eyes: falha ao calcular órbita de",item.name,e);}
 });
 globe.pointsData(points)
  .pointLabel(p=>p.name+" · "+p.altitude.toLocaleString("pt-BR")+" km");
 if(root&&activeLayer==="satellites"){
  root.querySelector("#gevQuakeCount").textContent=String(points.length);
  root.querySelector("#gevUpdated").textContent="POSIÇÕES "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
 }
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
 '<button class="gev-layer" data-layer="aircraft"><span class="gev-layer-icon">✈</span><span><b>Aeronaves</b><small>Tráfego ADS-B regional</small></span><i>AO VIVO</i></button>'+
 '<button class="gev-layer" data-layer="ships"><span class="gev-layer-icon">⌁</span><span><b>Embarcações</b><small>Tráfego AIS regional</small></span><i>AO VIVO</i></button>'+
 '<button class="gev-layer" data-layer="satellites"><span class="gev-layer-icon">✦</span><span><b>Satélites</b><small>Órbitas públicas SGP4</small></span><i>DISPONÍVEL</i></button>'+
 '<button class="gev-layer" data-layer="fires"><span class="gev-layer-icon">♨</span><span><b>Incêndios</b><small>Eventos ativos da NASA</small></span><i>AO VIVO</i></button></div>'+
 '<div class="gev-panel-note">ⓘ Camadas dependem de fontes públicas. Disponibilidade, precisão e atualização variam conforme o provedor.</div>'+
 '<div class="gev-location-box"><label for="gevSearch">LOCALIZAR REGIÃO</label><div class="gev-search-row"><input id="gevSearch" type="search" placeholder="Cidade ou país"><button data-action="search">⌕</button></div><div class="gev-search-result" id="gevSearchResult">Busque um local para centralizar o globo.</div></div></aside>'+
 '<section class="gev-globe-stage"><div class="gev-grid-overlay"></div><div class="gev-globe" id="gevGlobe"></div><div class="gev-globe-label gev-label-top"><span>VISÃO GLOBAL</span><b>3D / INTERATIVA</b></div><div class="gev-globe-label gev-label-bottom">ARRASTE PARA GIRAR · ROLE PARA APROXIMAR</div><div class="gev-center-readout" id="gevCenterReadout">PLANETA TERRA <i></i> SISTEMA ATIVO</div></section>'+
 '<aside class="gev-panel gev-right"><div class="gev-panel-heading"><span>INTELIGÊNCIA GLOBAL</span><small id="gevUpdated">AGUARDANDO</small></div><div class="gev-stat-grid"><div class="gev-stat"><span>EVENTOS SÍSMICOS</span><strong id="gevQuakeCount">—</strong><small>Magnitude 2.5+ · 24h</small></div><div class="gev-stat"><span>MAIOR MAGNITUDE</span><strong id="gevMaxMagnitude">—</strong><small>Evento no período</small></div></div><div class="gev-feed-heading"><span>ATIVIDADE RECENTE</span><small>USGS</small></div><div class="gev-feed" id="gevFeed"><div class="gev-loading">Conectando ao feed sísmico…</div></div><div class="gev-data-source"><i></i><span>FONTE: U.S. GEOLOGICAL SURVEY</span><a href="https://earthquake.usgs.gov/earthquakes/feed/" target="_blank" rel="noopener noreferrer">DETALHES ↗</a></div></aside></main>'+
 '<footer class="gev-commandbar"><div class="gev-command-orb"><i></i></div><div class="gev-command-copy"><b>NEXA</b><small id="gevStatus">Modo de observação ativo. Envie comandos abaixo.</small></div><form id="gevCommandForm"><input id="gevCommandInput" autocomplete="off" placeholder="Ex.: mostrar terremotos ou localizar Xapuri"><button type="submit">ENVIAR ↗</button></form></footer><div class="gev-toast" id="gevToast" role="status"></div>';
 if(window.matchMedia&&window.matchMedia("(max-width:700px)").matches){root.querySelector(".gev-left").classList.add("is-collapsed");const toggle=root.querySelector(".gev-panel-toggle");toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Expandir camadas");toggle.textContent="⌄";}
 document.body.appendChild(root);
 root.addEventListener("click",e=>{
  const a=e.target.closest("[data-action]");if(a){if(a.dataset.action==="exit")deactivate();if(a.dataset.action==="refresh")refresh(true);if(a.dataset.action==="search")searchLocation();if(a.dataset.action==="close-weather"){const card=root.querySelector(".gev-weather-card");if(card)card.remove();}if(a.dataset.action==="toggle-layers"){const panel=root.querySelector(".gev-left"),toggle=root.querySelector(".gev-panel-toggle"),collapsed=panel.classList.toggle("is-collapsed");toggle.setAttribute("aria-expanded",String(!collapsed));toggle.setAttribute("aria-label",collapsed?"Expandir camadas":"Recolher camadas");toggle.textContent=collapsed?"⌄":"⌃";}}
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
  .pointsData([]).pointLat("lat").pointLng("lng")
  .pointAltitude(p=>Number.isFinite(Number(p.alt))?Number(p.alt):.0015)
  .pointRadius(p=>Number.isFinite(Number(p.radius))?Number(p.radius):.65)
  .pointColor(p=>p.color||"#5bc8ff").pointResolution(16).pointsTransitionDuration(650)
  .onPointClick(p=>{if(p&&p.properties)focusQuakeById(p.properties.id);});
 const controls=globe.controls();
 if(controls){controls.autoRotate=true;controls.autoRotateSpeed=.32;controls.enableDamping=true;controls.minDistance=115;controls.maxDistance=520;}
 globe.pointOfView({lat:-14.2,lng:-51.9,altitude:2.15},1000);
 if(!window.__nexaGodEyesResizeBound){
  window.__nexaGodEyesResizeBound=true;
  window.addEventListener("resize",()=>{if(!active||!globe)return;const el=root&&root.querySelector("#gevGlobe"),r=el&&el.getBoundingClientRect();if(r&&r.width&&r.height)globe.width(r.width).height(r.height);});
 }
}
function clearLayerActivity(){
 clearInterval(layerTimer);layerTimer=null;clearInterval(satelliteTimer);satelliteTimer=null;
 if(shipSocket){try{shipSocket.close();}catch(e){}shipSocket=null;}
 shipVessels.clear();
}
function currentGlobeCenter(){
 const p=globe&&globe.pointOfView?globe.pointOfView():null;
 return{lat:Number(p&&p.lat)||-14.2,lng:Number(p&&p.lng)||-51.9};
}
function updateLayerPanel(title,subtitle,count,statLabel,statValue,source,url,items){
 root.querySelector(".gev-stat-grid .gev-stat:first-child span").textContent=title;
 root.querySelector(".gev-stat-grid .gev-stat:first-child small").textContent=subtitle;
 root.querySelector("#gevQuakeCount").textContent=String(count);
 root.querySelector(".gev-stat-grid .gev-stat:last-child span").textContent=statLabel;
 root.querySelector(".gev-stat-grid .gev-stat:last-child strong").textContent=String(statValue);
 root.querySelector(".gev-stat-grid .gev-stat:last-child small").textContent="Dados recebidos da fonte";
 root.querySelector(".gev-feed-heading span").textContent="DADOS RECENTES";
 root.querySelector(".gev-feed-heading small").textContent=source;
 root.querySelector(".gev-data-source span").textContent="FONTE: "+source;
 root.querySelector(".gev-data-source a").href=url;
 root.querySelector("#gevFeed").innerHTML=items.length?items.slice(0,35).map(x=>'<div class="gev-feed-item"><span class="gev-magnitude">'+esc(x.badge||"●")+'</span><span class="gev-feed-copy"><b>'+esc(x.title)+'</b><small>'+esc(x.detail||"")+'</small></span><span class="gev-feed-arrow">●</span></div>').join(""):'<div class="gev-empty">Nenhum registro retornado pela fonte nesta região.</div>';
 root.querySelector("#gevUpdated").textContent="ATUALIZADO "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}
async function activateWeather(){
 if(weatherCity){await weather(weatherCity);return;}
 status("Consultando condições meteorológicas em uma grade global…");
 try{
  const coords=[];for(const lat of [-70,-50,-30,-10,10,30,50,70])for(const lng of [-160,-120,-80,-40,0,40,80,120])coords.push([lat,lng]);
  const url=WEATHER_API+"?latitude="+coords.map(p=>p[0]).join(",")+"&longitude="+coords.map(p=>p[1]).join(",")+"&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&timezone=UTC";
  const r=await fetch(url);if(!r.ok)throw new Error("Open-Meteo HTTP "+r.status);
  const d=await r.json(),rows=Array.isArray(d)?d:[d],points=rows.map((v,i)=>{const c=v.current||{},t=Number(c.temperature_2m);return{lat:coords[i][0],lng:coords[i][1],alt:.0005,radius:.78,color:t>=30?"#ff654f":t>=20?"#ffb45f":t>=10?"#7fd6b2":t>=0?"#62b7ef":"#a5a5ff",temperature:t,humidity:c.relative_humidity_2m,rain:c.precipitation};}).filter(p=>Number.isFinite(p.temperature));
  globe.pointsData(points).pointLabel(p=>"Temperatura "+p.temperature+"°C · Umidade "+p.humidity+"% · Chuva "+p.rain+" mm");
  const avg=points.length?(points.reduce((a,p)=>a+p.temperature,0)/points.length).toFixed(1)+"°C":"—";
  updateLayerPanel("PONTOS METEOROLÓGICOS","Grade global · até 64 regiões",points.length,"TEMPERATURA MÉDIA",avg,"OPEN-METEO","https://open-meteo.com/",points.map(p=>({badge:Math.round(p.temperature)+"°",title:"Região "+p.lat+"°, "+p.lng+"°",detail:"Umidade "+p.humidity+"% · chuva "+p.rain+" mm"})));
  status(points.length+" pontos meteorológicos recebidos. Atualização a cada 15 minutos.");
 }catch(e){status("Falha na camada climática: "+e.message);toast("Clima: "+e.message);console.error("God Eyes weather:",e);}
}
async function activateAircraft(){
 const c=currentGlobeCenter();status("Buscando aeronaves ADS-B ao redor do centro do globo…");
 try{
  const r=await fetch(AIRCRAFT_API+"/lat/"+c.lat.toFixed(3)+"/lon/"+c.lng.toFixed(3)+"/dist/250",{cache:"no-store"});
  if(!r.ok)throw new Error("ADSB.lol HTTP "+r.status);
  const d=await r.json(),rows=(d.ac||[]).filter(a=>Number.isFinite(Number(a.lat))&&Number.isFinite(Number(a.lon)));
  const points=rows.map(a=>({lat:Number(a.lat),lng:Number(a.lon),alt:Math.max(.0015,Math.min(.08,Math.max(0,Number(a.alt_baro)||0)*.00000004784)),radius:.58,color:"#5bc8ff",flight:a.flight||a.hex,hex:a.hex,altitude:a.alt_baro,speed:a.gs,track:a.track}));
  globe.pointsData(points).pointLabel(p=>(p.flight||p.hex)+" · "+(p.altitude||"—")+" ft · "+(p.speed||"—")+" kt");
  updateLayerPanel("AERONAVES DETECTADAS","Raio de 250 milhas náuticas",rows.length,"ALTITUDE MÁXIMA",rows.length?Math.round(Math.max(...rows.map(a=>Number(a.alt_baro)||0))*0.3048)+" m":"—","ADSB.LOL","https://www.adsb.lol/",rows.map(a=>({badge:"✈",title:a.flight||a.hex||"Aeronave",detail:(a.t||"Tipo não informado")+" · "+(a.alt_baro||"—")+" ft · "+(a.gs||"—")+" kt"})));
  status(rows.length+" aeronaves recebidas nesta região. Atualização a cada 5 minutos.");
 }catch(e){status("Falha na camada de aeronaves: "+e.message);toast("Aeronaves: "+e.message);console.error("God Eyes aircraft:",e);}
}
function activateShips(){
 const c=currentGlobeCenter(),lat1=Math.max(-85,c.lat-4),lat2=Math.min(85,c.lat+4),lon1=c.lng-4,lon2=c.lng+4;
 status("Conectando ao fluxo AIS público de embarcações…");
 try{
  shipSocket=new WebSocket((location.protocol==="https:"?"wss://":"ws://")+location.host+"/api/ais");
  shipSocket.onopen=()=>{shipSocket.send(JSON.stringify({type:"subscribe",bbox:[[lat1,lon1,lat2,lon2]],snapshot:true}));status("Fluxo AIS conectado. Aguardando posições de embarcações.");};
  shipSocket.onmessage=e=>{
   let m;try{m=JSON.parse(e.data);}catch(_){return;}
   if(m.type==="error"){status("AIS: "+(m.message||"assinatura recusada."));return;}
   if(m.type!=="event"||!Number.isFinite(Number(m.lat))||!Number.isFinite(Number(m.lon)))return;
   shipVessels.set(String(m.mmsi),{lat:Number(m.lat),lng:Number(m.lon),name:m.name||"MMSI "+m.mmsi,speed:m.speed_over_ground,course:m.course_over_ground});
   const list=Array.from(shipVessels.values()).slice(-1000),points=list.map(v=>({lat:v.lat,lng:v.lng,alt:.0005,radius:.72,color:"#f4c46a",name:v.name,speed:v.speed,course:v.course}));
   globe.pointsData(points).pointLabel(p=>p.name+(p.speed!=null?" · "+p.speed+" kn":""));
   updateLayerPanel("EMBARCAÇÕES DETECTADAS","Posições AIS recebidas",list.length,"NAVIOS NA REGIÃO",list.length,"OPEN WATERS AIS","https://openwaters.io/api/ais/",list.map(v=>({badge:"▰",title:v.name,detail:v.speed!=null?"Velocidade "+v.speed+" nós":"Posição AIS recebida"})));
   status(list.length+" embarcações recebidas pelo fluxo AIS.");
  };
  shipSocket.onerror=()=>{status("Não foi possível conectar ao fluxo AIS. Verifique a disponibilidade do provedor.");toast("Falha na conexão AIS.");};
  shipSocket.onclose=()=>{if(active&&activeLayer==="ships")status("Fluxo AIS desconectado.");};
 }catch(e){status("Falha na camada de embarcações: "+e.message);toast("Embarcações: "+e.message);}
}
function wildfirePoint(g){
 if(!g||!Array.isArray(g.coordinates))return null;
 if(g.type==="Point")return{lng:Number(g.coordinates[0]),lat:Number(g.coordinates[1])};
 const ring=g.type==="Polygon"?g.coordinates[0]:g.type==="MultiPolygon"&&g.coordinates[0]?g.coordinates[0][0]:null;
 if(!Array.isArray(ring)||!ring.length)return null;
 const valid=ring.filter(p=>Array.isArray(p)&&Number.isFinite(Number(p[0]))&&Number.isFinite(Number(p[1])));
 return valid.length?{lng:valid.reduce((a,p)=>a+Number(p[0]),0)/valid.length,lat:valid.reduce((a,p)=>a+Number(p[1]),0)/valid.length}:null;
}
async function activateFires(){
 status("Consultando eventos de incêndio ativos da NASA EONET…");
 try{
  const r=await fetch(FIRES_API+"?category=wildfires&status=open&days=30&limit=500",{cache:"no-store"});
  if(!r.ok)throw new Error("NASA EONET HTTP "+r.status);
  const d=await r.json(),events=d.events||[],points=[];
  events.forEach(ev=>{const g=Array.isArray(ev.geometry)?ev.geometry[ev.geometry.length-1]:null,p=wildfirePoint(g);if(p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng))points.push({lat:p.lat,lng:p.lng,alt:.0005,radius:.88,color:"#ff704d",name:ev.title||ev.id,date:g.date});});
  globe.pointsData(points).pointLabel(p=>p.name+(p.date?" · "+new Date(p.date).toLocaleDateString("pt-BR"):""));
  updateLayerPanel("EVENTOS DE INCÊNDIO","Eventos abertos · 30 dias",points.length,"EVENTOS ATIVOS",points.length,"NASA EONET","https://eonet.gsfc.nasa.gov/",events.map(ev=>({badge:"♨",title:ev.title||ev.id,detail:"Evento aberto · "+(ev.categories||[]).map(x=>x.title).join(", ")})));
  status(points.length+" eventos de incêndio recebidos da NASA EONET. Atualização a cada 15 minutos.");
 }catch(e){status("Falha na camada de incêndios: "+e.message);toast("Incêndios: "+e.message);console.error("God Eyes fires:",e);}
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
  if(activeLayer==="earthquakes"){if(globe&&typeof globe.pointsData==="function")globe.pointsData(quakes.map(q=>{const c=q.geometry.coordinates,m=Math.max(0,Number(q.properties.mag||0));return{lat:c[1],lng:c[0],alt:.0005+Math.min(m,7)*.001,radius:.3+Math.min(m,7)*.055,color:m>=5?"#ff6b6b":m>=4?"#ffb45f":"#5bc8ff",properties:{id:q.id}};}));renderFeed();root.querySelector("#gevUpdated").textContent="ATUALIZADO "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});}if(showToast)toast("Feed sísmico atualizado.");
 }catch(err){feed.innerHTML='<div class="gev-empty">Não foi possível carregar o feed do USGS. Tente atualizar.</div>';root.querySelector("#gevUpdated").textContent="FALHA NA CONEXÃO";if(showToast)toast("Falha ao atualizar o feed.");console.error("God Eyes USGS:",err);}
}
function focusQuake(i){const q=quakes[i];if(!q||!globe)return;const c=q.geometry.coordinates;globe.pointOfView({lat:c[1],lng:c[0],altitude:.75},1200);status("Foco em evento sísmico: "+(q.properties.place||"local não informado")+".");}
function focusQuakeById(id){const i=quakes.findIndex(q=>q.id===id);if(i>=0)focusQuake(i);}
async function geocode(query){
 const r=await fetch(GEO+"?name="+encodeURIComponent(query)+"&count=1&language=pt&format=json");if(!r.ok)throw new Error("Serviço de localização indisponível.");const d=await r.json();return d.results&&d.results[0];
}
async function searchLocation(){
 const field=root.querySelector("#gevSearch"),q=field.value.trim();if(!q)return;const box=root.querySelector("#gevSearchResult");box.textContent="Buscando localização…";
 try{if(activeLayer==="weather"){await weather(q);return;}const p=await geocode(q);if(!p){box.textContent="Nenhum local encontrado.";return;}if(!globe||typeof globe.pointOfView!=="function"){box.textContent="Local encontrado, mas o globo ainda não está disponível.";return;}globe.pointOfView({lat:p.latitude,lng:p.longitude,altitude:.72},1400);box.textContent=[p.name,p.admin1,p.country].filter(Boolean).join(", ");root.querySelector("#gevCenterReadout").textContent="FOCO: "+p.name.toUpperCase()+" · "+p.latitude.toFixed(2)+" / "+p.longitude.toFixed(2);status("Globo centralizado em "+p.name+", "+p.country+".");}
 catch(e){box.textContent="Falha ao consultar localização.";toast(e.message);}
}
function weatherDescription(code){
 const map={0:"Céu limpo",1:"Predominantemente limpo",2:"Parcialmente nublado",3:"Nublado",45:"Nevoeiro",48:"Nevoeiro com geada",51:"Garoa fraca",53:"Garoa moderada",55:"Garoa intensa",61:"Chuva fraca",63:"Chuva moderada",65:"Chuva forte",71:"Neve fraca",73:"Neve moderada",75:"Neve forte",80:"Pancadas fracas",81:"Pancadas moderadas",82:"Pancadas fortes",95:"Trovoadas",96:"Trovoadas com granizo",99:"Trovoadas fortes"};
 return map[Number(code)]||"Condição meteorológica atual";
}
function renderWeatherCard(place,current){
 const old=root.querySelector(".gev-weather-card");if(old)old.remove();
 const card=document.createElement("section");card.className="gev-weather-card";card.setAttribute("aria-label","Condições climáticas");
 const value=(v,suffix="")=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?"—":Number(v).toLocaleString("pt-BR",{maximumFractionDigits:1})+suffix;
 card.innerHTML='<button class="gev-weather-close" data-action="close-weather" aria-label="Fechar painel do clima">×</button>'+
 '<div class="gev-weather-kicker">CONDIÇÕES ATUAIS</div><div class="gev-weather-place">'+esc(place.name)+', '+esc(place.country||"")+'</div>'+
 '<div class="gev-weather-main"><strong>'+esc(value(current.temperature_2m,"°"))+'</strong><span>'+esc(weatherDescription(current.weather_code))+'</span></div>'+
 '<div class="gev-weather-metrics">'+
 '<div><small>SENSAÇÃO</small><b>'+esc(value(current.apparent_temperature,"°C"))+'</b></div>'+
 '<div><small>UMIDADE</small><b>'+esc(value(current.relative_humidity_2m,"%"))+'</b></div>'+
 '<div><small>CHUVA</small><b>'+esc(value(current.precipitation," mm"))+'</b></div>'+
 '<div><small>VENTO</small><b>'+esc(value(current.wind_speed_10m," km/h"))+'</b></div></div>'+
 '<div class="gev-weather-updated">Atualizado às '+new Date(current.time||Date.now()).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+' · Open-Meteo</div>';
 root.appendChild(card);
}
async function weather(query){
 const q=query||root.querySelector("#gevSearch").value.trim();if(!q){root.querySelector("#gevSearchResult").textContent="Digite uma cidade para consultar o clima.";root.querySelector("#gevSearch").focus();return "Informe uma cidade no campo Localizar região.";}
 try{const p=await geocode(q);if(!p)return"Não encontrei esse local.";const r=await fetch(WEATHER+"?latitude="+p.latitude+"&longitude="+p.longitude+"&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,precipitation,weather_code&timezone=auto");if(!r.ok)throw new Error("Serviço meteorológico indisponível.");const d=await r.json(),c=d.current||{};if(!globe||typeof globe.pointOfView!=="function")return"Clima consultado, mas o globo ainda não está disponível para centralizar a região.";weatherCity=q;globe.pointOfView({lat:p.latitude,lng:p.longitude,altitude:.72},1200);const temp=Number(c.temperature_2m),color=temp>=30?"#ff654f":temp>=20?"#ffb45f":temp>=10?"#7fd6b2":temp>=0?"#62b7ef":"#a5a5ff";globe.pointsData([{lat:p.latitude,lng:p.longitude,alt:.002,radius:1.05,color,name:p.name,temperature:temp,humidity:c.relative_humidity_2m}]).pointLabel(x=>x.name+" · "+x.temperature+"°C · Umidade "+x.humidity+"%");root.querySelector("#gevSearch").value=p.name;root.querySelector("#gevSearchResult").textContent=p.name+", "+p.country;root.querySelector("#gevCenterReadout").textContent="CLIMA: "+p.name.toUpperCase();updateLayerPanel("CLIMA EM "+p.name.toUpperCase(),p.country||"Condições atuais",1,"TEMPERATURA",c.temperature_2m+"°C","OPEN-METEO","https://open-meteo.com/",[{badge:c.temperature_2m+"°",title:p.name+", "+p.country,detail:"Sensação "+c.apparent_temperature+"°C · umidade "+c.relative_humidity_2m+"% · chuva "+c.precipitation+" mm · vento "+c.wind_speed_10m+" km/h"}]);renderWeatherCard(p,c);const msg=p.name+": "+c.temperature_2m+"°C, sensação de "+c.apparent_temperature+"°C, umidade "+c.relative_humidity_2m+"%, chuva "+c.precipitation+" mm e vento "+c.wind_speed_10m+" km/h.";status("Clima de "+p.name+" carregado. Os detalhes permanecem visíveis no painel.");return"Clima consultado. "+msg;}
 catch(e){return"Não consegui consultar o clima: "+e.message;}
}
function selectLayer(name,query){
 if(!layers[name])return;
 activeLayer=name;clearLayerActivity();const weatherCard=root.querySelector(".gev-weather-card");if(weatherCard)weatherCard.remove();
 if(name==="weather")weatherCity=String(query||"").trim();else weatherCity="";
 root.querySelectorAll(".gev-layer").forEach(b=>b.classList.toggle("active",b.dataset.layer===name));
 if(name==="earthquakes"){if(globe)globe.pointsData(quakes.map(q=>{const c=q.geometry.coordinates,m=Math.max(0,Number(q.properties.mag||0));return{lat:c[1],lng:c[0],alt:.012+Math.min(m,7)*.006,radius:.12+Math.min(m,7)*.035,color:m>=5?"#ff6b6b":m>=4?"#ffb45f":"#5bc8ff",properties:{id:q.id}};}));renderEarthquakePanel();status("Camada de terremotos ativa. "+quakes.length+" eventos recebidos do USGS.");}
 if(name==="weather"){activateWeather();layerTimer=setInterval(activateWeather,900000);}
 if(name==="aircraft"){activateAircraft();layerTimer=setInterval(activateAircraft,300000);}
 if(name==="ships")activateShips();
 if(name==="satellites")activateSatellites();
 if(name==="fires"){activateFires();layerTimer=setInterval(activateFires,900000);}
}
async function handleCommand(raw){
 const text=String(raw||"").trim(),n=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[.!?]+$/,"");
 if(/^(nexa[, :]*)?(ativar|ativa|abra|abrir|iniciar|inicie)\s+(o\s+)?(modo\s+)?(god eyes view|god eye view|olhos de deus|visao de deus)$/.test(n)){await activate();return{handled:true,reply:"God Eyes View ativado. O globo e as camadas disponíveis estão na tela."};}
 if(/^(nexa[, :]*)?(desativar|fechar|sair|voltar)\s+(o\s+)?(god eyes view|god eye view|modo olhos de deus|olhos de deus)$/.test(n)){deactivate();return{handled:true,reply:"Voltando para a interface principal da NEXA."};}
 if(!active)return{handled:false};
 if(/\b(terremotos|abalos sismicos)\b/.test(n)&&/\b(mostrar|exibir|ativar|ligar|ver)\b/.test(n)){selectLayer("earthquakes");return{handled:true,reply:"Camada de terremotos selecionada. Os dados vêm do feed público do USGS."};}
 if(/\b(clima|tempo)\b/.test(n)&&/\b(mostrar|consultar|ver|como esta|qual esta)\b/.test(n)){const m=text.match(/\b(?:em|de|na|no)\s+(.+)$/i),q=m?m[1].trim():"";selectLayer("weather",q);return{handled:true,reply:q?"Consultando as condições atuais de "+q+".":"Camada climática global ativada. Busque uma cidade para consultar o clima local."};}
 if(/\b(aeronaves|avioes)\b/.test(n)){selectLayer("aircraft");return{handled:true,reply:"Camada de aeronaves selecionada. Consultando posições ADS-B na região atual."};}
 if(/\b(embarcacoes|navios)\b/.test(n)){selectLayer("ships");return{handled:true,reply:"Camada de embarcações selecionada. Conectando ao fluxo AIS."};}
 if(/\b(satelites)\b/.test(n)){selectLayer("satellites");return{handled:true,reply:"Ativando a camada de satélites. Os elementos orbitais vêm do catálogo público da CelesTrak e as posições são calculadas no navegador com SGP4."};}
 if(/\b(incendios|queimadas)\b/.test(n)){selectLayer("fires");return{handled:true,reply:"Camada de incêndios selecionada. Consultando eventos abertos da NASA EONET."};}
 if(/\b(localizar|foque|focar|centralizar)\b/.test(n)){const q=text.replace(/.*?\b(?:localizar|foque|focar|centralizar)\b/i,"").trim();if(q){root.querySelector("#gevSearch").value=q;await searchLocation();return{handled:true,reply:"Localização pesquisada: "+q+"."};}}
 if(/\b(atualizar|recarregar)\b/.test(n)){await refresh(true);return{handled:true,reply:"Solicitei a atualização dos dados sísmicos."};}
 return{handled:false};
}
async function activate(){
 createUI();active=true;document.body.classList.add("god-eyes-active");
 try{await loadLibrary();if(!active)return;initGlobe();await refresh(false);clearInterval(timer);timer=setInterval(()=>refresh(false),300000);status("Modo de observação ativo. Dados sísmicos atualizados a cada 5 minutos.");}
 catch(e){root.querySelector("#gevGlobe").innerHTML='<div class="gev-globe-error">Não foi possível iniciar o globo 3D.<br><small>'+esc(e.message)+'</small></div>';toast(e.message);}
}
function deactivate(){active=false;document.body.classList.remove("god-eyes-active");clearInterval(timer);timer=null;clearLayerActivity();}
function addEntryButton(){const group=document.querySelector(".topbar-nav-group");if(!group||document.getElementById("godEyesEntryButton"))return;const b=document.createElement("button");b.type="button";b.id="godEyesEntryButton";b.className="god-eyes-entry";b.textContent="◎ God Eyes";b.title="Abrir God Eyes View";b.addEventListener("click",activate);group.insertBefore(b,group.firstChild);}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active)deactivate();});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addEntryButton);else addEntryButton();
window.NEXAGodEyes={activate,deactivate,handleCommand,isActive:()=>active};
})();