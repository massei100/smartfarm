/* SmartFarm Explorer | offline educational simulations, no storage or network access */
(function (global) {
  'use strict';
  const sections = [null,'greenhouse','sensor','water','climate','vertical','outdoor','sorting'];
  const names = ['','스마트 온실','환경 센서','관수 시설','환경 제어','수직농장','스마트 노지','수확·선별'];
  const readings = [25,25.3,25.7,68.4,26.1,26.3];
  const sites = {temp:['온도',34,'°C','24~28°C'], humidity:['습도',65,'%','55~75%'], moisture:['배지 수분',28,'%','40~60%']};
  const fruit = [{id:'A',color:'붉은색',crack:false},{id:'B',color:'녹색',crack:false},{id:'C',color:'붉은색',crack:true}];
  const classify = f => f.crack ? '외관 확인' : f.color==='녹색' ? '후숙 검토' : '정상 외관';
  function defaults() {
    return {greenhouse:{seen:[],selected:[],assessed:false}, sensor:{suspect:-1,rechecked:false,compared:false,verified:false},
      water:{threshold:40,moisture:28,measured:false,active:false,stopped:false,rechecked:false},
      climate:{temp:34,fan:false,minutes:0,history:[34]}, vertical:{output:100,confirmed:false},
      outdoor:{stage:0,moisture:43}, sorting:{running:false,sorted:false,understood:false}};
  }
  const doneIds = state => new Set((Array.isArray(state.completed)?state.completed:[]).map(Number).filter(x=>Number.isInteger(x)&&x>=1&&x<=8));
  function summary(state) {
    const base=defaults(), s=state.sim||{}, c={...base.climate,...s.climate}, w={...base.water,...s.water}, v={...base.vertical,...s.vertical}, n={...base.sensor,...s.sensor};
    return {'온실 온도':`${Number(c.temp).toFixed(1)}°C · 환기 ${c.fan?'ON':'OFF'}`, '토양 수분':`${Number(w.moisture)}% · ${w.active?'관수 중':w.rechecked?'재측정 완료':w.stopped?'안전 정지':w.measured?'측정 완료':'측정 전'}`, 'LED 출력':`${Number(v.output)}% · PPFD ${Number(v.output)*3} · ${Number(v.output)*2} W`, '센서 확인':n.verified?'의심값 교차 확인 완료':n.suspect===3?'의심값 추가 확인 중':'의심값 점검 전', '미션 진행':`${doneIds(state).size} / 8 완료`};
  }
  const clamp=(x,lo,hi,fallback)=>Number.isFinite(x)?Math.max(lo,Math.min(x,hi)):fallback;
  function hydrate(state) {
    const ref=defaults(); if(!state.sim || typeof state.sim!=='object') state.sim={};
    for(const [name,fields] of Object.entries(ref)) {
      let dest=state.sim[name]; if(!dest||typeof dest!=='object'||Array.isArray(dest)) dest=state.sim[name]={};
      for(const [key,value] of Object.entries(fields)) {
        if(Array.isArray(value)?!Array.isArray(dest[key]):typeof dest[key]!==typeof value)dest[key]=value;
      }
    }
    const {greenhouse:g,sensor:n,water:w,climate:c,vertical:v,outdoor:o,sorting:t}=state.sim;
    for(const key of ['seen','selected'])g[key]=[...new Set(g[key].filter(x=>Object.keys(sites).includes(x)))];
    n.suspect=Math.round(clamp(n.suspect,-1,5,-1)); if(n.suspect!==3){n.rechecked=false;n.compared=false;} n.verified=n.rechecked&&n.compared;
    w.threshold=Math.round(clamp(w.threshold,20,44,40)); if(w.active||(!w.stopped&&w.moisture!==28)){Object.assign(w,ref.water,{threshold:w.threshold});} else {w.moisture=w.stopped?48:28;w.rechecked=w.stopped&&w.rechecked;}
    c.temp=clamp(c.temp,24,45,34); c.minutes=Math.floor(clamp(c.minutes,0,1000000,0)); c.history=c.history.filter(Number.isFinite).slice(-10);if(!c.history.length)c.history=[c.temp];
    v.output=Math.round(clamp(v.output,20,100,100)); o.stage=Math.round(clamp(o.stage,0,2,0));o.moisture=o.stage?35:43;
    t.running=false;t.understood=t.sorted&&t.understood;
  }
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn=(action,text,opts={})=>`<button type="button" data-action="${esc(action)}" class="${opts.primary?'btn primary':opts.pressed!==undefined?'choice':'btn secondary'}"${opts.pressed!==undefined?` aria-pressed="${!!opts.pressed}"`:''}${opts.disabled?' disabled':''}>${text}</button>`;
  const row=(...items)=>`<div class="button-row">${items.join('')}</div>`;
  const hint=text=>`<p class="hint">${text}</p>`;
  const step=text=>`<p class="sim-heading">${text}</p>`;
  const metric=(label,value,unit,bind='')=>`<div class="metric"><span class="fs-tag">${label}</span><span class="metric-value"${bind?` data-bind="${bind}"`:''}>${value}</span> <span class="metric-unit">${unit}</span></div>`;
  const metrics=(...items)=>`<div class="metrics">${items.join('')}</div>`;
  const slider=(key,title,min,max,val,disabled)=>`<label class="fs-slider"><span>${title} <b><output data-bind="${key}">${val}</output>%</b></span><input class="range" role="slider" data-slider="${key}" type="range" min="${min}" max="${max}" step="1" value="${val}" aria-label="${title}"${disabled?' disabled':''}><small><span>${min}%</span><span>${max}%</span></small></label>`;
  const statusLight=v=>v*3<180?'목표보다 어둡습니다.':v*3>240?'목표보다 밝습니다.':'목표 광량을 충족합니다.';
  const success=['','온도는 높고 배지 수분은 낮습니다. 두 항목을 관리해야 합니다.','재측정값과 기준 센서를 비교했습니다. 원기록은 보존하고 원인을 조사합니다.','토양 수분을 다시 측정했습니다. 공급 후 결과까지 확인했습니다.','실내 온도가 목표 범위에 들어왔습니다.','목표 하한 180을 충족하는 최소 출력은 60%, 소비전력은 120 W입니다.','예보가 빗나가도 재측정값을 근거로 관수 계획을 바꿀 수 있습니다.','이 분류는 정해진 규칙의 결과입니다. 학습 AI는 데이터로 분류 패턴을 학습합니다.','탐험보고서를 완성했습니다. 아래 수치는 직접 조작한 시설의 현재 상태입니다.'];
  function mount(id, el, ctx) {
    id=Number(id);if(!Number.isInteger(id)||id<1||id>8)throw new RangeError('미션 번호: 1~8');
    const state=ctx.state;const interrupted=!!(state.sim?.water?.active||state.sim?.sorting?.running);
    hydrate(state);const s=state.sim;let alive=true,timer=null,message='',good=false;
    const doc=el.ownerDocument;el.innerHTML='<section class="farm-sim"><div class="fs-body"></div><p class="feedback" role="status" aria-live="polite" aria-atomic="true"></p><div class="fs-foot"></div></section>';
    const body=el.querySelector('.fs-body'),fb=el.querySelector('.feedback'),foot=el.querySelector('.fs-foot');
    const setFeedback=(text,ok=false)=>{message=text;good=ok;fb.textContent=text;fb.classList.toggle('success',ok);};
    const notify=()=>{if(alive)ctx.update();};
    const finish=()=>{setFeedback(success[id],true);if(!doneIds(state).has(id))ctx.complete(id,success[id]);};
    const cancel=()=>{if(timer!==null){clearInterval(timer);timer=null;}};
    const next=()=>[1,2,3,4,5,6,7].find(x=>!doneIds(state).has(x));
    function content(){
      const g=s.greenhouse,n=s.sensor,w=s.water,c=s.climate,v=s.vertical,o=s.outdoor,t=s.sorting;
      switch(id){
        case 1:return step('시작 시점 기록 · 3곳을 눌러 확인하세요.')+`<div class="fs-sites">${Object.entries(sites).map(([k,[name,val,unit,target]])=>btn('read-'+k,`<span>${name}</span><strong>${g.seen.includes(k)?val+unit:'측정'}</strong><small>목표 ${target}</small>`,{pressed:g.seen.includes(k)})).join('')}</div>`+step('목표 범위를 벗어난 항목을 모두 선택하세요.')+row(...Object.entries(sites).map(([k,[label]])=>btn('pick-'+k,label,{pressed:g.selected.includes(k),disabled:g.seen.length<3})))+row(btn('check','점검 결과 확인',{primary:true,disabled:g.seen.length!==3||!g.selected.length}))+hint('목표는 이 앱의 가상 조건입니다. 실제 적정 범위는 작물과 생육 단계에 따라 다릅니다.');
        case 2:return step('연속 측정 기록에서 의심값 하나를 선택하세요.')+`<div class="fs-samples">${readings.map((x,i)=>btn('suspect-'+i,`<small>0${i+1}</small><strong>${x}°C</strong>`,{pressed:n.suspect===i,disabled:n.verified})).join('')}</div>`+row(btn('recheck','같은 곳 재측정',{disabled:n.suspect!==3||n.rechecked}),btn('compare','기준 센서와 비교',{disabled:n.suspect!==3||n.compared}))+((n.rechecked||n.compared)?metrics(...[n.rechecked?metric('재측정','26.0','°C'):'',n.compared?metric('기준 센서','25.9','°C'):'']):'')+hint('튀는 값은 조사할 단서입니다. 한 번의 측정만으로 센서 고장을 확정하거나 기록을 삭제하지 않습니다.');
        case 3:return step('토양 수분을 측정하고 관수 기준을 정하세요.')+metrics(metric(w.active?'공급 중 · 모형 수분':w.stopped&&!w.rechecked?'안전 정지 · 모형 수분':'측정 토양 수분',w.measured?w.moisture:'··','%'))+slider('threshold','이 값 미만이면 공급',20,44,w.threshold,!w.measured||w.stopped||w.active)+row(btn('measure','수분 측정',{disabled:w.measured}),btn('pump',w.active?'관수 중':'자동 관수 실행',{primary:true,disabled:!w.measured||w.stopped||w.active}),btn('after','공급 후 재측정',{disabled:!w.stopped||w.rechecked}))+hint('토양 재배 모형입니다. 시작 기준과 별개로 48%에서 안전 정지합니다. 수경재배의 양액 농도는 제어하지 않습니다.');
        case 4:return step('환기를 바꾸고 1분 뒤 온도를 비교하세요.')+metrics(metric('온실 내부',c.temp.toFixed(1),'°C'),metric('외부','24','°C'))+row(btn('off','환기 OFF',{pressed:!c.fan}),btn('on','환기 ON',{pressed:c.fan}),btn('minute','가상 1분 경과',{primary:true}))+`<div class="fs-trend" aria-label="최근 온실 온도 기록">${c.history.slice(-4).map((x,i,a)=>`<span><small>${c.minutes-a.length+1+i}분</small><b>${x.toFixed(1)}°</b></span>`).join('')}</div>`+hint('목표 24~28°C. 처음에는 실외가 실내보다 낮습니다. 이 선형 모형은 분당 ON −1.8°C(외기 온도가 하한), OFF +0.6°C로 계산합니다.');
        case 5:return step('목표 광량을 유지하며 소비전력을 낮추세요.')+slider('output','LED 출력',20,100,v.output,false)+metrics(metric('가상 광량 · PPFD',v.output*3,'µmol/m²/s','ppfd'),metric('가상 소비전력',v.output*2,'W','watts'))+`<p class="reading">목표 180~240 · <span data-bind="light">${statusLight(v.output)}</span></p>`+row(btn('light','설정 확인',{primary:true}))+hint('모형에서 광량은 출력(%)의 3배, 소비전력은 2배입니다. 광량이 달라져도 작물은 즉시 자라지 않습니다.');
        case 6:return step(o.stage?'2시간 뒤 · 비는 오지 않았습니다.':'현재 · 2시간 뒤의 관수를 계획하세요.')+metrics(metric('측정 토양 수분',o.moisture,'%'),o.stage?metric('관측 강수량',0,'mm'):metric('강수 확률',80,'%'))+hint('이 앱의 토양 수분 목표는 40~60%입니다. 강수 확률은 비가 올 가능성이지 관측 결과가 아닙니다.')+(o.stage===0?row(btn('irrigate-now','즉시 관수'),btn('wait','관수 보류 + 2시간 뒤 재측정',{primary:true}),btn('shutdown','오늘 센서 끄기')):o.stage===1?row(btn('field-water','재측정값에 따라 관수',{primary:true}),btn('wait-more','계속 보류')):`<p class="reading">재판단 기록: 35%를 확인하고 관수를 선택했습니다.</p>`);
        case 7:return step('색과 균열을 읽는 가상 규칙 선별기')+`<div class="fs-belt${t.running?' moving':''}" role="img" aria-label="${t.running?'컨베이어에서 세 토마토를 스캔 중':'컨베이어 위 시료 A, B, C'}"><div class="fs-produce"><i>A</i><i>B</i><i>C</i></div><span class="fs-scanner"></span></div><dl class="fs-list">${fruit.map(f=>`<div><dt>${f.id} · ${f.color} / ${f.crack?'표면 균열':'정상'}</dt><dd>${t.sorted?classify(f):'대기'}</dd></div>`).join('')}</dl>`+row(btn('sort',t.running?'스캔 중':t.sorted?'선별 완료':'자동 선별 실행',{primary:true,disabled:t.running||t.sorted}))+(t.sorted?step('방금 분류 기준은 어떻게 만들어졌나요?')+row(btn('learned','AI가 데이터에서 학습',{disabled:t.understood}),btn('rules','사람이 정한 규칙',{disabled:t.understood})): '')+hint('실제 학습 모델이 아닙니다. 외관 분류는 식품 안전이나 실제 상품 등급 판정이 아닙니다.');
        case 8:{const miss=next();return step('내 조작 기록 · 농장 현황')+`<dl class="fs-list fs-reports">${Object.entries(summary(state)).map(([k,val])=>`<div><dt>${k}</dt><dd>${esc(val)}</dd></div>`).join('')}<div><dt>노지 판단</dt><dd>${o.stage===2?'관수 결정':o.stage===1?'재판단 대기':'계획 전'} · ${o.moisture}%</dd></div><div><dt>선별 기록</dt><dd>${t.sorted?'세 시료 분류 완료':'선별 전'}</dd></div></dl>`+row(btn('report',doneIds(state).has(8)?'탐험보고서 완성됨':'탐험보고서 완성',{primary:true,disabled:!!miss||doneIds(state).has(8)}),miss?btn('next',`다음 미완료: ${String(miss).padStart(2,'0')} ${names[miss]}`):'')+hint('1~7번 미션을 모두 마치면 현재 상태를 묶어 탐험보고서를 완성할 수 있습니다.');}
      }
    }
    function render(){
      if(!alive)return;
      const focus=doc.activeElement?.closest?.('[data-action]');const action=focus&&el.contains(focus)?focus.dataset.action:null;
      body.innerHTML=content();if(action){const target=Array.from(el.querySelectorAll('[data-action]')).find(x=>x.dataset.action===action&&!x.disabled);if(target)target.focus({preventScroll:true});else body.querySelector('button:not(:disabled),input:not(:disabled)')?.focus({preventScroll:true});}
      setFeedback(message,good);
    }
    foot.innerHTML=id===8?'':btn('retry','처음 조건으로 다시 실험');
    function click(e){
      const b=e.target.closest('button[data-action]');if(!alive||!b||!el.contains(b)||b.disabled)return;
      const a=b.dataset.action,g=s.greenhouse,n=s.sensor,w=s.water,c=s.climate,v=s.vertical,o=s.outdoor,t=s.sorting;
      setFeedback('');
      if(a==='retry'&&id!==8){cancel();Object.assign(s[sections[id]],defaults()[sections[id]]);setFeedback('시작 조건으로 돌아왔습니다. 이미 완료한 탐험 기록은 유지됩니다.');}
      else if(id===1){const k=a.split('-')[1];if(a.startsWith('read-')&&sites[k]){if(!g.seen.includes(k))g.seen.push(k);setFeedback(`${sites[k][0]} ${sites[k][1]}${sites[k][2]} 확인 · ${g.seen.length}/3곳`);}else if(a.startsWith('pick-')&&sites[k]&&g.seen.length===3){g.assessed=false;g.selected=g.selected.includes(k)?g.selected.filter(x=>x!==k):[...g.selected,k];}else if(a==='check'&&g.seen.length===3){g.assessed=g.selected.length===2&&g.selected.includes('temp')&&g.selected.includes('moisture');if(g.assessed)finish();else setFeedback('확인한 값과 각 목표 범위를 비교해 보세요. 범위 안의 항목은 제외합니다.');}}
      else if(id===2){if(a.startsWith('suspect-')&&!n.verified){const idx=Number(a.split('-')[1]);if(n.suspect!==idx){n.rechecked=false;n.compared=false;}n.suspect=idx;setFeedback(idx===3?'다른 값과 차이가 큽니다. 재측정과 기준 센서 비교로 확인하세요.':'앞뒤 기록과 비슷한 값입니다. 연속 기록의 흐름을 살펴보세요.');}else if(n.suspect===3&&(a==='recheck'||a==='compare')){if(a==='recheck')n.rechecked=true;else n.compared=true;n.verified=n.rechecked&&n.compared;if(n.verified)finish();else setFeedback(a==='recheck'?'재측정값은 26.0°C입니다. 기준 센서도 확인하세요.':'기준 센서는 25.9°C입니다. 같은 곳을 재측정하세요.');}}
      else if(id===3){if(a==='measure'&&!w.measured){w.measured=true;setFeedback('28%를 측정했습니다. 시작 기준과 비교하세요.');}else if(a==='pump'&&w.measured&&!w.active&&!w.stopped){if(w.moisture>=w.threshold)setFeedback(`${w.moisture}%는 ${w.threshold}% 미만이 아니므로 작동하지 않습니다. 기준을 바꿔 비교하세요.`);else{w.active=true;setFeedback('기준 미만이므로 펌프가 물을 공급합니다.');timer=setInterval(()=>{if(!alive)return;w.moisture=Math.min(48,w.moisture+4);if(w.moisture===48){cancel();w.active=false;w.stopped=true;setFeedback('48%에서 안전 정지했습니다. 센서로 결과를 재측정하세요.');}render();notify();},320);}}else if(a==='after'&&w.stopped){w.rechecked=true;finish();}}
      else if(id===4){if(a==='on'||a==='off'){c.fan=a==='on';setFeedback(`환기가 ${c.fan?'켜졌습니다':'꺼졌습니다'}. 1분 뒤 변화를 확인하세요.`);}else if(a==='minute'){const prev=c.temp;c.minutes++;c.temp=Math.max(24,Math.min(45,Math.round((c.temp+(c.fan?-1.8:0.6))*10)/10));c.history=[...c.history,c.temp].slice(-10);if(c.fan&&c.temp>=24&&c.temp<=28)finish();else setFeedback(`환기 ${c.fan?'ON':'OFF'}: ${prev.toFixed(1)}°C → ${c.temp.toFixed(1)}°C`);}}
      else if(id===5&&a==='light'){v.confirmed=v.output===60;if(v.confirmed)finish();else setFeedback(v.output<60?'목표 광량의 하한에 미치지 못합니다.':v.output<=80?'목표 범위입니다. 더 적은 전력으로도 목표를 유지할 수 있을까요?':'목표 광량을 초과했습니다. 출력을 낮춰 보세요.');}
      else if(id===6){if(a==='wait'&&o.stage===0){o.stage=1;o.moisture=35;setFeedback('2시간 뒤 재측정했습니다. 비가 오지 않아 수분은 35%입니다.');}else if(a==='field-water'&&o.stage===1){o.stage=2;finish();}else setFeedback(a==='irrigate-now'?'현재 43%는 목표 범위입니다. 당장 물이 더 필요할까요?':a==='shutdown'?'센서를 끄면 예보가 빗나갔을 때 재판단할 수 없습니다.':'실제 수분은 목표 아래로 떨어졌습니다. 새 측정값으로 결정하세요.');}
      else if(id===7){if(a==='sort'&&!t.sorted&&!t.running){t.running=true;setFeedback('컨베이어를 따라 세 시료의 색과 균열을 확인합니다.');timer=setInterval(()=>{cancel();if(!alive)return;t.running=false;t.sorted=true;setFeedback('선별 결과를 보고 어떤 방식으로 분류했는지 확인하세요.');render();notify();},1250);}else if(t.sorted&&a==='rules'){t.understood=true;finish();}else if(t.sorted&&a==='learned')setFeedback('이 시연에는 학습 데이터가 없습니다. 색과 균열에 따라 미리 정한 분류 규칙을 적용했습니다.');}
      else if(id===8){if(a==='next'&&next()){ctx.navigate(next());return;}if(a==='report'&&!next())finish();}
      if(alive){render();notify();}
    }
    function input(e){const key=e.target.dataset.slider;if(!alive||e.target.disabled||!key)return;
      if(key==='threshold'&&id===3){s.water.threshold=Math.round(clamp(e.target.valueAsNumber,20,44,40));body.querySelector('[data-bind="threshold"]').textContent=s.water.threshold;setFeedback('');}
      else if(key==='output'&&id===5){const val=Math.round(clamp(e.target.valueAsNumber,20,100,100));s.vertical.output=val;s.vertical.confirmed=false;for(const [k,x]of Object.entries({output:val,ppfd:val*3,watts:val*2,light:statusLight(val)}))body.querySelector(`[data-bind="${k}"]`).textContent=x;setFeedback('');}else return;notify();
    }
    el.addEventListener('click',click);el.addEventListener('input',input);
    if(interrupted)setFeedback('중단된 장치를 안전하게 정지했습니다. 관수나 선별을 다시 실행할 수 있습니다.');
    else if([false,s.greenhouse.assessed,s.sensor.verified,s.water.rechecked,s.climate.minutes>0&&s.climate.temp<=28&&s.climate.fan,s.vertical.confirmed,s.outdoor.stage===2,s.sorting.understood,doneIds(state).has(8)][id])setFeedback(success[id],true);
    render();if(interrupted)notify();
    return ()=>{if(!alive)return;alive=false;cancel();el.removeEventListener('click',click);el.removeEventListener('input',input);
      let changed=false;if(id===3&&s.water.active){Object.assign(s.water,defaults().water,{threshold:s.water.threshold});changed=true;}if(id===7&&s.sorting.running){s.sorting.running=false;changed=true;}if(changed)ctx.update();};
  }
  global.FarmSim={defaults,mount,summary};
})(window);
