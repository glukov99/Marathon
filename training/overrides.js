/* Skip, move and away days (2 Nov 2026, Georgi's ask).
   One source for the Training page, the home page and the watch (garmin_push.py).
   Needs plan.js, holidays-data.js and shared/travel.js loaded first.
   In the saved training state:
     skips: {key: reason}          the session is not done, on purpose
     moves: {key: 'YYYY-MM-DD'}    the session happens on another day
     away:  [{from, to, n}]         days away from home; runs stay, gym becomes bodyweight
     noRun: [{from, to}]            running paused, to '' = still paused; runs become swims, the rest stays
   A test that falls on an away day moves by itself to the first gym day after the trip.
   Key = 'w<week>-<day>-<index>', the same key as the ticks and logs. */
const OV=(()=>{
  const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const fromIso=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
  const key=(w,d,i)=>`w${w+1}-${d}-${i}`;
  const parse=k=>{const m=/^w(\d+)-(\d)-(\d+)$/.exec(k);return m?[+m[1]-1,+m[2],+m[3]]:null};
  const item=k=>{const p=parse(k);return p&&W[p[0]]&&W[p[0]].days[p[1]][p[2]]||null};
  const wd=date=>{const n=Math.round((date-START)/864e5);return [Math.floor(n/7),((n%7)+7)%7]};
  const dateOf=k=>{const p=parse(k);return dayDate(p[0],p[1])};
  const reasons=['Holiday','Ill or injured','Life got in the way','Weather','Other'];
  let st={};
  /* Away days from the Training page join the Holidays page trips for Travel.tripOn. */
  function set(s){st=s||{};Travel.setExtra(()=>(st.away||[]).filter(a=>a&&a.from&&a.to).map((a,i)=>({id:'away'+i,kind:'away',n:a.n||'Away',from:a.from,to:a.to<a.from?a.from:a.to,dest:''})))}
  const outdoorTest=x=>/10k|5k|time trial/i.test(x.t);
  /* A test on an away day: to the first day after the trip that has a gym session (7 days at most). */
  function autoTo(x,date){
    if(!x.test||outdoorTest(x))return '';
    const trip=Travel.tripOn(date); if(!trip)return '';
    const end=fromIso(trip.to);
    for(let j=1;j<=7;j++){const c=new Date(end);c.setDate(c.getDate()+j);
      if(Travel.tripOn(c))continue;
      const [cw,cd]=wd(c), its=W[cw]?W[cw].days[cd]:[];
      if(its.some(y=>y.z==='gym')||j===7)return iso(c);}
    return '';
  }
  /* Where a session happens: '' = its own day. */
  function target(k){
    if(st.skips&&st.skips[k])return '';
    if(st.moves&&st.moves[k])return st.moves[k];
    const x=item(k);return x?autoTo(x,dateOf(k)):'';
  }
  /* Running paused (28 Dec 2026, Georgi's ask): only the runs change. Walks stay. */
  const noRunOn=date=>{const s=iso(date);return (st.noRun||[]).some(f=>s>=f.from&&(!f.to||s<=f.to))};
  function noRunToggle(list,today){
    const a=(list||[]).map(f=>({...f})), on=a.find(f=>!f.to);
    if(!on)return a.concat({from:today,to:''});
    const y=fromIso(today);y.setDate(y.getDate()-1);on.to=iso(y);
    return a.filter(f=>!f.to||f.to>=f.from);
  }
  const isRun=x=>['easy','rec','st','hard','mp','vert'].includes(x.z)&&!/^(Walk|Hilly walk)/.test(x.t);
  function noRun(x){
    if(x.race)return {...x,d:'Running is paused: race only if a doctor has cleared you. '+x.d};
    if(!isRun(x))return x;
    const m=x.m>=60?40:30;
    return S('swim',`Swim ${m} min`,`Running is paused. Easy, any stroke. Instead of: ${x.t}.`,m,{forRun:1});
  }
  /* Back after a pause of more than 3 days: missed runs are never made up. The weekly limit in minutes starts from
     what he really ran in the 4 weeks before, cut by the length of the pause, 75 at least; it grows by 55 min
     (about 8 km) a week, by 15% above 250 (35 km). A week of the plan that fits under it is the plan as written.
     From a low start the first week is run-walks on Monday, Wednesday and Friday.
     null, or {n: week back, cap, walk, part: share of the planned minutes, 1 = all}. */
  function back(date){
    if(noRunOn(date))return null;
    const s=iso(date), days=f=>Math.round((fromIso(f.to)-fromIso(f.from))/864e5)+1;
    const p=(st.noRun||[]).filter(f=>f.to&&f.to<s&&days(f)>3).pop(); if(!p)return null;
    const start=fromIso(p.to);start.setDate(start.getDate()+1);
    const w0=wd(start)[0], wi=wd(date)[0], n=wi-w0+1; if(n>12||!W[wi])return null;
    const from=wd(fromIso(p.from))[0], ran=[1,2,3,4].map(j=>((st.runKm||{})[from-j]||{}).min||0).reduce((a,b)=>a+b,0)/4;
    const first=Math.max(75,ran*(days(p)<=7?.8:days(p)<=14?.6:days(p)<=28?.4:.3)), walk=n===1&&first<=100;
    const planned=i=>W[i].days.flatMap((xs,d)=>dayDate(i,d)<start?[]:xs.filter(isRun)).reduce((a,x)=>a+x.m,0);
    let cap=first,top=first; // the limit grows from the most he was given so far, so a lighter week does not feed it
    for(let i=w0;i<wi;i++){top=Math.max(top,Math.min(cap,planned(i)));cap=top<250?top+55:top*1.15}
    const plan=planned(wi), part=plan?Math.min(1,cap/plan):1;
    return part<1||walk?{n,cap:Math.round(cap),walk,part}:null;
  }
  function comeback(x,b,d){
    if(!isRun(x))return x;
    if(b.walk){
      if(d%2||d>4)return {...noRun(x),d:`Back to running: no run today, a day between the first ones. Instead of: ${x.t}.`};
      const m=Math.min(25,x.m), reps=Math.floor((m-7)/3);
      const y=E(m,'5 min walk, then 2 min easy, 1 min walk. Stop if the pain comes back.',[['warmup',300,null,'Walk'],
        ['repeat',reps,[['run',120,'hr:125-160','Easy'],['recovery',60,null,'Walk']]],['cooldown',(m-5-reps*3)*60,null,'Walk']]);
      return {...y,t:`Run-walk ${m} min`};
    }
    return E(Math.max(15,Math.floor(x.m*b.part/5)*5),`Building back up, week ${b.n}. ${EZR}`);
  }
  /* A past session with no tick, no skip and no move (28 Dec 2026, Georgi's ask). Worked out, never saved, so a late
     Garmin sync or his own tick still turns it into done. */
  const missed=(r,date,today,checks)=>date<today&&!r.skip&&!r.out&&r.x.z!=='rest'&&!(checks||{})[r.k];
  /* One day as shown: [{k, x, skip, out, auto, from}]. x is adapted to that day's trip and lighter week.
     skip = reason; out = date it moved to (shown faded); from = its own date, when it moved in. */
  function day(wi,d){
    const date=dayDate(wi,d), s=iso(date), lt=!!(st.lighter&&st.lighter[wi]), trip=Travel.tripOn(date);
    const paused=noRunOn(date), bk=back(date), ad=x=>{const y=Travel.adapt(x,trip,lt);return paused?noRun(y):bk?comeback(y,bk,d):y};
    const own=W[wi].days[d].map((x,i)=>{const k=key(wi,d,i);
      if(st.skips&&st.skips[k])return {k,x:ad(x),skip:st.skips[k]};
      const to=target(k);
      if(to&&to!==s)return {k,x,out:to,auto:!(st.moves&&st.moves[k])};
      return {k,x:ad(x)}});
    const inc=[];
    W.forEach((w,wj)=>w.days.forEach((xs,dj)=>xs.forEach((x,i)=>{
      if(wj===wi&&dj===d)return;
      const k=key(wj,dj,i);
      if(target(k)===s)inc.push({k,x:ad(x),from:iso(dayDate(wj,dj)),auto:!(st.moves&&st.moves[k])});
    })));
    /* A moved-in session takes its natural place, as if planned there (Georgi, 8 Nov 2026), in the order
       of his day: up to week 8 gym and tests first, then the run; from week 9 (21 Dec 2026) the run first, gym
       and tests in the afternoon strength block. Then swim, rest, the yoga last. */
    const run=x=>['easy','rec','st','hard','mp','vert','race'].includes(x.z)||(x.z==='test'&&/10k|5k|time trial/i.test(x.t));
    const rank=x=>run(x)||x.forRun?1:x.z==='test'||x.z==='gym'?(wi<8?0:1.5):x.z==='swim'?2:x.z==='rest'?3:x.z==='yoga'?4:2;
    return own.concat(inc).map((r,i)=>[r,i]).sort((a,b)=>rank(a[0].x)-rank(b[0].x)||a[1]-b[1]).map(p=>p[0]);
  }
  const label=s=>{const d=fromIso(s);return DN[(d.getDay()+6)%7]+' '+fd(d)};
  return {set,day,noRunOn,noRunToggle,back,missed,key,item,iso,fromIso,label,reasons,wd};
})();
