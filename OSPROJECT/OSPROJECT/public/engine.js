// Scheduling engine. The same file runs in the browser (global "Engine") and on the
// server (require). The server uses it for POST /api/simulate; the browser uses it
// only as a fallback when the server cannot be reached.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ALGORITHMS = ['FCFS', 'SJF', 'SRTF', 'LJF', 'LRTF', 'RR', 'PRIOR', 'PPRIOR', 'PRR', 'AGING', 'EDF', 'RM'];
  const PERIODIC = ['EDF', 'RM'];
  // limits keep one request from using too much server time
  const MAX_TOTAL_BURST = 5000;
  const MAX_JOBS = 500;

  // periodic tasks -> jobs (one per release) up to the hyperperiod (capped at 48)
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function expandJobs(tasks){
    const H=Math.min(48,tasks.reduce((l,p)=>l/gcd(l,p.per)*p.per,1)),jobs=[];
    tasks.forEach(p=>{
      for(let k=0;;k++){
        const r=p.at+k*p.per;
        if(k>0&&r>=H)break;
        jobs.push({...p,name:p.name+'#'+(k+1),at:r,rem:p.bt,start:null,ct:0,dl:r+p.per});
      }
    });
    return {jobs,H};
  }
  // returns timeline: array of {pid, start, end}; pid=-1 for idle
  function simulate(ps,algo,q,age){
    const slots=[];
    let t=0,done=0;
    const n=ps.length;
    const push=pid=>{slots.push(pid);};
    const run=p=>{ if(p.start===null)p.start=t; p.rem--; push(p.id); t++; if(p.rem===0){p.ct=t;done++;} };
    const seen=new Set();
    const admitTo=f=>ps.forEach(p=>{if(p.at<=t&&!seen.has(p)){seen.add(p);f(p)}});
 
    if(algo==='RR'){
      const queue=[],seenId=new Set();
      const admit=()=>ps.forEach(p=>{if(p.at<=t&&!seenId.has(p.id)){seenId.add(p.id);queue.push(p)}});
      admit();
      while(done<n){
        if(!queue.length){push(-1);t++;admit();continue}
        const p=queue.shift();
        let used=0;
        while(used<q&&p.rem>0){run(p);used++;admit()}
        if(p.rem>0)queue.push(p);
      }
    }else if(algo==='PRR'){
      const order=[];let cur=null,used=0;
      const admit=()=>admitTo(p=>order.push(p));
      admit();
      while(done<n){
        if(cur&&cur.rem===0)cur=null;
        if(cur){
          const best=order.length?Math.min(...order.map(p=>p.pr)):Infinity;
          if(best<cur.pr||used>=q){order.push(cur);cur=null}
        }
        if(!cur){
          if(!order.length){push(-1);t++;admit();continue}
          const bp=Math.min(...order.map(p=>p.pr));
          cur=order.splice(order.findIndex(p=>p.pr===bp),1)[0];used=0;
        }
        run(cur);used++;admit();
      }
    }else if(algo==='AGING'){
      ps.forEach(p=>{p.ep=p.pr;p.w=0});
      while(done<n){
        const ready=ps.filter(p=>p.at<=t&&p.rem>0);
        if(!ready.length){push(-1);t++;continue}
        ready.sort((a,b)=>a.ep-b.ep||a.at-b.at||a.id-b.id);
        const cur=ready[0];cur.w=0;
        run(cur);
        ready.forEach(p=>{if(p!==cur){p.w++;if(p.w>=age){p.w=0;p.ep=Math.max(0,p.ep-1)}}});
      }
    }else{
      let cur=null;
      const pre=['SRTF','LRTF','PPRIOR','EDF','RM'].includes(algo);
      const key=p=>({FCFS:p.at,SJF:p.bt,SRTF:p.rem,LJF:-p.bt,LRTF:-p.rem,PRIOR:p.pr,PPRIOR:p.pr,EDF:p.dl,RM:p.per})[algo];
      while(done<n){
        const ready=ps.filter(p=>p.at<=t&&p.rem>0);
        if(!ready.length){push(-1);t++;cur=null;continue}
        if(pre||!cur||cur.rem===0){
          ready.sort((a,b)=>key(a)-key(b)||a.at-b.at||a.id-b.id);
          cur=ready[0];
        }
        run(cur);
      }
    }
    // merge unit slots into segments
    const segs=[];
    slots.forEach((pid,i)=>{
      const last=segs[segs.length-1];
      if(last&&last.pid===pid)last.end=i+1; else segs.push({pid,start:i,end:i+1});
    });
    return {segs,total:slots.length};
  }

  const isInt = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

  // Returns an error message, or null when the input is fine.
  function validate(b) {
    if (!b || typeof b !== 'object') return 'Invalid request.';
    if (!ALGORITHMS.includes(b.algorithm)) return 'Unknown algorithm.';
    const ps = b.processes;
    if (!Array.isArray(ps) || ps.length < 1 || ps.length > 10) return 'Enter between 1 and 10 processes.';
    const periodic = PERIODIC.includes(b.algorithm);
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], n = 'P' + (i + 1);
      if (!p || typeof p !== 'object') return n + ': invalid process.';
      if (!isInt(p.at, 0, 1000) || !isInt(p.bt, 1, 100)) return n + ': arrival must be 0-1000 and burst 1-100 (whole numbers).';
      if (!isInt(p.pr, 0, 1000)) return n + ': priority must be 0-1000 (whole number).';
      if (!isInt(p.per, periodic ? 1 : 0, 1000)) return n + ': period must be ' + (periodic ? '1' : '0') + '-1000 (whole number).';
    }
    if (b.quantum !== undefined && !isInt(b.quantum, 1, 100)) return 'Time quantum must be 1-100.';
    if (b.agingInterval !== undefined && !isInt(b.agingInterval, 1, 100)) return 'Aging interval must be 1-100.';
    return null;
  }

  // Runs one simulation and returns everything the page needs (or { error }).
  function run(input) {
    const error = validate(input);
    if (error) return { error };
    const algo = input.algorithm;
    const q = input.quantum === undefined ? 2 : input.quantum;
    const age = input.agingInterval === undefined ? 3 : input.agingInterval;
    const periodic = PERIODIC.includes(algo);
    const tasks = input.processes.map((p, i) => ({
      id: i, name: 'P' + (i + 1), at: p.at, bt: p.bt, pr: p.pr, per: p.per, rem: p.bt, start: null, ct: 0,
    }));
    let jobs = tasks, horizon = 0;
    if (periodic) {
      const x = expandJobs(tasks);
      jobs = x.jobs;
      horizon = x.H;
      if (jobs.length > MAX_JOBS) return { error: 'Too many jobs: use longer periods or fewer processes.' };
    }
    if (jobs.reduce((s, p) => s + p.bt, 0) > MAX_TOTAL_BURST) return { error: 'Input is too large to simulate.' };

    const { segs, total } = simulate(jobs, algo, q, age);
    jobs.forEach(p => { p.tat = p.ct - p.at; p.wt = p.tat - p.bt; p.rt = p.start - p.at; });
    const avg = k => jobs.reduce((s, p) => s + p[k], 0) / jobs.length;
    const busy = segs.filter(s => s.pid >= 0).reduce((s, x) => s + x.end - x.start, 0);
    const end = Math.max(...jobs.map(p => p.ct));
    const out = {
      algorithm: algo, quantum: q, agingInterval: age, periodic, horizon, segs, total,
      tasks: tasks.map(p => ({ id: p.id, name: p.name, at: p.at, bt: p.bt, pr: p.pr, per: p.per })),
      jobs: jobs.map(p => ({
        id: p.id, name: p.name, at: p.at, bt: p.bt, pr: p.pr, per: p.per, dl: p.dl,
        start: p.start, ct: p.ct, tat: p.tat, wt: p.wt, rt: p.rt,
      })),
      metrics: {
        avgWaiting: avg('wt'), avgTurnaround: avg('tat'), avgResponse: avg('rt'),
        cpuUtilization: busy / total * 100, totalDuration: end, throughput: jobs.length / end,
        deadlinesMissed: periodic ? jobs.filter(p => p.ct > p.dl).length : 0,
      },
      load: null,
    };
    if (periodic) {
      const n = tasks.length;
      out.load = { U: tasks.reduce((s, p) => s + p.bt / p.per, 0), bound: n * (Math.pow(2, 1 / n) - 1), n };
    }
    return out;
  }

  return { ALGORITHMS, PERIODIC, validate, run, simulate, expandJobs };
});
