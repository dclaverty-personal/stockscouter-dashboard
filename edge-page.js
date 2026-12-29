/* Shared page code for weak-close.html, qcf-weekly.html, pair.html (#274) and breakout-fills.html (#345). Holds no results: all data comes from the encrypted bundle. */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ok=x=>x!=null&&isFinite(x);
const pct=(x,d=1)=>ok(x)?(x>0?'+':'')+(100*x).toFixed(d)+'%':'–';
const plain=(x,d=1)=>ok(x)?(100*x).toFixed(d)+'%':'–';
const money=(x,d=0)=>ok(x)?(x<0?'-$':'$')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
const short=x=>{const k=x/1000;return '$'+(Math.abs(k-Math.round(k))<.005?Math.round(k):k.toFixed(1))+'k'};
const cls=x=>ok(x)&&x!==0?(x>0?'pos':'neg'):'';
const day=s=>{const p=String(s||'').slice(0,10).split('-');return p.length===3?['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][p[1]-1]+' '+(+p[2])+', '+p[0]:'–'};
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const PASS='ss_dash_pass_v1',PASS_QT='qt_action_pass_v1';
const LOCAL_PREVIEW=location.protocol==='file:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let ENV=null;

const b64=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
async function decrypt(env,pass){
  const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(env.salt),iterations:env.iter,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(env.iv)},key,b64(env.ct))));
}
function lockScreen(msg=''){
  $('app').hidden=true;$('lockBtn').hidden=true;
  $('lock').innerHTML=`<form class="lockbox" id="f"><h2>Unlock this page</h2><p>Use the same passphrase as the main dashboard.</p>
    <input type="password" id="pw" aria-label="Dashboard passphrase" placeholder="Dashboard passphrase" autocomplete="current-password" required>
    <label><input type="checkbox" id="rem" checked> Remember on this device</label>
    <button class="btn primary" id="go">Unlock</button><div class="err" role="alert">${esc(msg)}</div></form>`;
  $('f').onsubmit=async e=>{e.preventDefault();const p=$('pw').value.trim();$('go').disabled=true;$('go').textContent='Unlocking…';
    try{const d=await decrypt(ENV,p);if($('rem').checked)store.set(PASS,p);show(d)}catch{lockScreen('That passphrase didn’t work. Check it and try again.')}};
}
$('lockBtn').onclick=()=>{store.del(PASS);lockScreen()};
async function load(){
  try{
    if(LOCAL_PREVIEW){const r=await fetch('./data/'+PAGE.id+'.json');if(r.ok)return show(await r.json())}
    const r=await fetch('./data/'+PAGE.id+'.enc.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw 0;ENV=await r.json();
  }catch{$('lock').innerHTML='<p class="note">No data has been published for this page yet. It appears after the next dashboard update.</p>';return}
  for(const p of [store.get(PASS),store.get(PASS_QT)])if(p)try{return show(await decrypt(ENV,p))}catch{}
  lockScreen();
}

/* Line chart sized to its container, with a crosshair that also follows touch. series: [{key,name,color}] */
const charts=[];
function chart(id,rows,series,{log=false,fmt=money,tick=short,zero=false}={}){
  const el=$(id);
  const draw=()=>{
    const W=Math.max(300,el.clientWidth),H=W<560?230:290,L=52,R=12,T=10,B=26;
    const vals=rows.flatMap(r=>series.map(s=>r[s.key])).filter(ok);if(!vals.length)return;
    let lo=Math.min(...vals),hi=Math.max(...vals,zero?0:-Infinity);
    if(!log){const p=(hi-lo)*.06||Math.abs(hi)*.01||.01;lo-=p;if(!zero)hi+=p}else{lo*=.94;hi*=1.06}
    const f=log?Math.log:v=>v,t0=+new Date(rows[0].date),t1=+new Date(rows.at(-1).date);
    const x=r=>t1>t0?L+(new Date(r.date)-t0)/(t1-t0)*(W-L-R):L+(W-L-R)/2,y=v=>T+(f(hi)-f(v))/(f(hi)-f(lo))*(H-T-B);
    let ticks=[];
    if(log){for(let e=Math.floor(Math.log10(lo));e<=Math.log10(hi);e++)for(const m of [1,2,5]){const v=m*10**e;if(v>=lo&&v<=hi)ticks.push(v)}
      if(ticks.length<4){ticks=[];for(let e=Math.floor(Math.log10(lo));e<=Math.log10(hi);e++)for(const m of [1,1.5,2,3,4,6]){const v=m*10**e;if(v>=lo&&v<=hi)ticks.push(v)}}}
    else{const raw=(hi-lo)/4,mag=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(k=>k*mag).find(k=>k>=raw);for(let v=Math.ceil(lo/st)*st;v<=hi+1e-12;v+=st)ticks.push(Math.abs(v)<1e-12?0:v)}
    const grid=ticks.map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${tick(v)}</text>`).join('');
    const span=(t1-t0)/864e5,nl=Math.min(rows.length,W<560?4:7),lab=[];
    if(span>900){const a=new Date(t0).getUTCFullYear()+1,b=new Date(t1).getUTCFullYear(),st=Math.ceil((b-a+1)/nl);for(let k=a;k<=b;k+=st)lab.push([L+(Date.UTC(k,0,1)-t0)/(t1-t0)*(W-L-R),k])}
    else for(let k=0;k<nl;k++){const r=rows[nl>1?Math.round(k*(rows.length-1)/(nl-1)):0];lab.push([x(r),day(r.date).split(',')[0]])}
    const xl=lab.map(([px,s],k)=>`<text x="${px}" y="${H-7}" text-anchor="${px>W-R-24?'end':px<L+12?'start':'middle'}">${s}</text>`).join('');
    const paths=[...series].reverse().map(s=>{const p=rows.filter(r=>ok(r[s.key]));return p.length===1?`<circle cx="${x(p[0])}" cy="${y(p[0][s.key])}" r="4.5" fill="${s.color}"/>`:`<polyline points="${p.map(r=>x(r).toFixed(1)+','+y(r[s.key]).toFixed(1)).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`}).join('');
    el.innerHTML=`<svg width="${W}" height="${H}" role="img" aria-label="${esc(el.dataset.label||'')}">${grid}${xl}${paths}<line class="cross" y1="${T}" y2="${H-B}" visibility="hidden"/></svg><div class="tip" hidden></div>`;
    const cross=el.querySelector('.cross'),tip=el.querySelector('.tip'),xs=rows.map(x);
    const move=e=>{const mx=e.clientX-el.getBoundingClientRect().left;let i=0;for(let k=1;k<xs.length;k++)if(Math.abs(xs[k]-mx)<Math.abs(xs[i]-mx))i=k;
      cross.setAttribute('x1',xs[i]);cross.setAttribute('x2',xs[i]);cross.setAttribute('visibility','visible');
      tip.innerHTML=`<b>${day(rows[i].date)}</b>`+series.map(s=>`<div><i style="background:${s.color}"></i>${esc(s.name)}<span>${fmt(rows[i][s.key])}</span></div>`).join('');
      tip.hidden=false;const w=tip.offsetWidth;tip.style.left=Math.max(4,Math.min(W-w-4,xs[i]>W/2?xs[i]-w-12:xs[i]+12))+'px'};
    const off=()=>{cross.setAttribute('visibility','hidden');tip.hidden=true};
    el.onpointermove=move;el.onpointerdown=move;el.onpointerleave=off;
  };
  charts.push(draw);draw();
}
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>charts.forEach(d=>d()),120)});
const legend=s=>`<div class="legend">${s.map(k=>`<span><i style="background:${k.color}"></i>${esc(k.name)}</span>`).join('')}</div>`;
const table=(head,rows)=>rows.length?`<div class="scroll"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>i?`<td>${c}</td>`:`<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`:'';
const tile=(l,v,d='',c='')=>`<div class="tile"><span>${l}</span><b class="${c}">${v}</b><small>${d}</small></div>`;

function show(d){
  charts.length=0;$('lock').innerHTML='';$('app').hidden=false;$('lockBtn').hidden=LOCAL_PREVIEW;
  if(PAGE.render)return PAGE.render(d);
  const bt=d.backtest,S=PAGE.series,k=S.map(s=>s.key),st=bt.stats,years=`${bt.meta.start.slice(0,4)}–${bt.meta.end.slice(0,4)}`;
  const a=st.strategy,b=st.spy;
  $('btTiles').innerHTML=tile('Return per year',plain(a.cagr),`SPY ${plain(b.cagr)}`)+tile('Worst drop',plain(a.max_dd),`SPY ${plain(b.max_dd)}`)
    +tile('$10,000 became',money(a.growth_10k),`SPY ${money(b.growth_10k)}`)+tile('Return for the risk',a.sharpe.toFixed(2),`Sharpe ratio. SPY ${b.sharpe.toFixed(2)}`);
  $('btRange').textContent=`${day(bt.meta.start)} to ${day(bt.meta.end)}`;
  $('lgG').innerHTML=$('lgD').innerHTML=legend(S);
  const n=bt.curve.date.length,rows=Array.from({length:n},(_,i)=>Object.fromEntries([['date',bt.curve.date[i]],...k.flatMap(q=>[[q,bt.curve[q][i]],['dd_'+q,bt.curve['dd_'+q][i]]])]));
  chart('growth',rows,S,{log:true});
  chart('drops',rows,S.map(s=>({...s,key:'dd_'+s.key})),{fmt:v=>plain(v),tick:v=>plain(v,0),zero:true});
  $('basis').textContent=bt.meta.basis+(PAGE.ownCosts?'':` Trading costs of ${bt.meta.cost_bp/100}% a side are taken off the strategy.`);
  const head=['',...S.map(s=>s.name)];
  $('periods').innerHTML=table(['Period',...S.map(s=>s.name)],bt.periods.map(p=>[p.label,...k.map(q=>`${plain(p[q].cagr)}<small>${plain(p[q].max_dd)}</small>`)]));
  $('years').innerHTML=table(['Year',...head.slice(1),'Ahead of SPY'],[...bt.years].reverse().map((y,i)=>{const g=y.strategy-y.spy,part=(i===0||y.year===+bt.meta.start.slice(0,4))?' (part)':'';return [y.year+part,...k.map(q=>`<span class="${cls(y[q])}">${pct(y[q])}</span>`),`<span class="${cls(g)}">${(g>0?'+':'')+(100*g).toFixed(1)} pts</span>`]}));
  const won=bt.years.filter(y=>y.strategy>y.spy).length;$('yearsNote').textContent=`Ahead of SPY in ${won} of ${bt.years.length} calendar years, counting part years.`;
  PAGE.extra(bt,{table,plain,pct});

  const L=d.live,s=(L.summary||[])[0],R=d.real||{};
  $('orders').hidden=!d.real;
  $('gate').innerHTML=d.gate.map(g=>`<li><span class="mark ${g.ok===true?'yes':g.ok===false?'no':''}">${g.ok===true?'✓':g.ok===false?'✕':'•'}</span><div>${esc(g.label)}<small>${esc(g.now)}${g.ok===true?', met':g.ok===false?', not met':g.count?'':', too early to judge'}</small></div></li>`).join('');
  if(!s){$('liveTiles').innerHTML='';$('liveChart').hidden=true;$('liveState').textContent=`Starts ${day(L.start_date)}. The first result appears after that day’s close.`}
  else{
    $('liveState').textContent=PAGE.liveText(L,s,R);
    const gap=s.return-s.spy_return;
    $('liveTiles').innerHTML=tile('Paper value',money(s.value),`${pct(s.return,2)} since ${day(L.start_date)}`)+tile('SPY, same dates',pct(s.spy_return,2),`${(gap>0?'+':'')+(100*gap).toFixed(2)} points vs SPY`,cls(s.spy_return))
      +tile('Drop from peak',pct(s.drawdown,2),'',cls(s.drawdown))+(!d.real?'':R.started?tile('Real paper orders',pct(R.return,2),`${R.fill_count} fills at Interactive Brokers`,cls(R.return)):tile('Real paper orders','–','No fills yet'));
    const real=Object.fromEntries((R.equity||[]).map(e=>[e.date,e.value]));
    const lr=L.equity.map(e=>({...e,real:real[e.date]})),ls=[{key:'value',name:'Model',color:'var(--s1)'},{key:'spy_value',name:'SPY',color:'var(--s2)'}];
    if(lr.length>1){$('lgL').innerHTML=legend(ls);chart('live',lr,ls)}else $('liveChart').hidden=true;
  }
  PAGE.liveExtra(d,{table,money,pct,plain,day,esc,cls});
  $('fills').innerHTML=R.started?table(['Time (ET)','Order','Signal price','Fill price'],R.fills.map(f=>[esc(String(f.signal_time_et||'').slice(0,16)),`${esc(f.side)} ${f.qty} ${esc(f.ticker)}`,money(f.signal_px,2),money(f.fill_px,2)])):'<p class="note">No paper orders have filled yet.</p>';
}
load();
