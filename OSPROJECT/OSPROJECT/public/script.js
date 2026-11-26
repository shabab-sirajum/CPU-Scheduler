const $ = id => document.getElementById(id);
const col = i => `hsl(${(i * 47 + 190) % 360} 85% 64%)`;   // protita process-er alada rong

// ---------- logged in user ----------
const user = currentUser();
if (user) {
  $("who").textContent = user.name;
  $("av").textContent = user.name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  $("out").onclick = logout;
}

// ---------- 1) algorithm card ----------
const ALG = [
  ["FCFS", "First come, first served"],
  ["SJF",  "Shortest job first"],
  ["SRTF", "Shortest remaining time"],
  ["RR",   "Round robin"],
  ["PR",   "Priority, non-preemptive"],
  ["PPR",  "Priority, preemptive"],
];
let alg = "FCFS";

$("algos").innerHTML = ALG.map(a =>
  `<button class="algo" data-a="${a[0]}"><strong>${a[0]}</strong><span>${a[1]}</span></button>`).join("");
$("algos").onclick = e => {
  const b = e.target.closest(".algo");
  if (!b) return;
  alg = b.dataset.a;
  document.body.dataset.alg = alg;
  mark(); run();
};
function mark() {
  document.querySelectorAll(".algo").forEach(b => b.classList.toggle("on", b.dataset.a === alg));
}

// ---------- 2) process table ----------
// at = arrival, bt = burst, pr = priority
let P = [{ at: 0, bt: 5, pr: 2 }, { at: 1, bt: 3, pr: 1 }, { at: 2, bt: 8, pr: 4 }, { at: 3, bt: 6, pr: 3 }];

function rows() {
  $("rows").innerHTML = P.map((p, i) => `
    <tr>
      <td style="color:${col(i)}">P${i + 1}</td>
      <td><input type="number" min="0" value="${p.at}" data-i="${i}" data-k="at" aria-label="Arrival of P${i + 1}"></td>
      <td><input type="number" min="1" value="${p.bt}" data-i="${i}" data-k="bt" aria-label="Burst of P${i + 1}"></td>
      <td class="pr"><input type="number" min="1" value="${p.pr}" data-i="${i}" data-k="pr" aria-label="Priority of P${i + 1}"></td>
    </tr>`).join("");
}
$("rows").oninput = e => {
  const t = e.target, min = t.dataset.k === "at" ? 0 : 1;
  P[t.dataset.i][t.dataset.k] = Math.max(min, parseInt(t.value) || min);
};
$("n").onchange = () => {
  const n = Math.min(10, Math.max(1, parseInt($("n").value) || 1));
  $("n").value = n;
  while (P.length < n) P.push({ at: P.length, bt: 3, pr: P.length + 1 });
  P.length = n;
  rows();
};
$("rnd").onclick = () => {
  P = P.map(() => ({ at: Math.floor(Math.random() * 6), bt: 1 + Math.floor(Math.random() * 9), pr: 1 + Math.floor(Math.random() * 5) }));
  rows(); run();
};
$("run").onclick = run;

// ---------- 3) scheduling logic ----------
function sim(P, alg, q) {
  const n = P.length, rem = P.map(p => p.bt), ct = [], rt = [], seg = [];
  // seg = Gantt-er tukro { p: process, s: start, e: end }, p = -1 mane CPU idle
  const push = (p, s, e) => {
    const l = seg[seg.length - 1];
    if (l && l.p === p && l.e === s && alg !== "RR") l.e = e;   // pasapasi same process hole jure dao
    else seg.push({ p, s, e });
  };
  let t = 0, done = 0;

  if (alg === "RR") {
    const ord = [...P.keys()].sort((a, b) => P[a].at - P[b].at || a - b), Q = [];
    let k = 0;
    const admit = () => { while (k < n && P[ord[k]].at <= t) Q.push(ord[k++]); };
    while (done < n) {
      admit();
      if (!Q.length) { const nt = P[ord[k]].at; push(-1, t, nt); t = nt; continue; }
      const i = Q.shift();
      if (rt[i] == null) rt[i] = t - P[i].at;
      const r = Math.min(q, rem[i]);
      push(i, t, t + r); t += r; rem[i] -= r;
      admit();
      if (rem[i] > 0) Q.push(i); else { ct[i] = t; done++; }
    }
  } else {
    const pre = alg === "SRTF" || alg === "PPR";     // preemptive kina
    const key = i => alg === "SJF" ? P[i].bt : alg === "SRTF" ? rem[i] : alg === "FCFS" ? P[i].at : P[i].pr;
    let cur = -1;
    while (done < n) {
      const ready = [...P.keys()].filter(i => P[i].at <= t && rem[i] > 0);
      if (!ready.length) { push(-1, t, t + 1); t++; continue; }
      if (pre || cur < 0) cur = ready.sort((a, b) => key(a) - key(b) || P[a].at - P[b].at || a - b)[0];
      if (rt[cur] == null) rt[cur] = t - P[cur].at;
      push(cur, t, t + 1); rem[cur]--; t++;
      if (rem[cur] === 0) { ct[cur] = t; done++; cur = -1; }
    }
  }
  return { seg, ct, rt };
}

// ---------- 4) Gantt chart, result ar compare ----------
function avgs(r) {
  let T = 0, W = 0, R = 0;
  P.forEach((p, i) => { const tat = r.ct[i] - p.at; T += tat; W += tat - p.bt; R += r.rt[i]; });
  const n = P.length;
  return { w: W / n, t: T / n, r: R / n };
}

function run() {
  const q = Math.max(1, parseInt($("q").value) || 1);
  const r = sim(P, alg, q), { seg, ct, rt } = r;
  const name = ALG.find(a => a[0] === alg)[1];

  $("gdesc").textContent = name + (alg === "RR" ? ", time quantum " + q : "") + ". Total time: " + seg[seg.length - 1].e + " units.";
  $("legend").innerHTML = P.map((p, i) => `<span><i style="background:${col(i)}"></i>P${i + 1}</span>`).join("");
  $("gantt").innerHTML = seg.map((s, i) => `
    <div class="seg" style="flex-grow:${s.e - s.s}">
      <i class="${s.p < 0 ? "idle" : ""}" style="${s.p < 0 ? "" : "background:" + col(s.p)}">${s.p < 0 ? "idle" : "P" + (s.p + 1)}</i>
      <u>${s.s}</u>${i === seg.length - 1 ? `<u class="e">${s.e}</u>` : ""}
    </div>`).join("");

  $("res").innerHTML = P.map((p, i) => {
    const tat = ct[i] - p.at;
    return `<tr><td style="color:${col(i)}">P${i + 1}</td><td>${ct[i]}</td><td>${tat}</td><td>${tat - p.bt}</td><td>${rt[i]}</td></tr>`;
  }).join("");
  const a = avgs(r);
  $("avgs").innerHTML =
    `<div><b>${a.w.toFixed(2)}</b>Average waiting time</div><div><b>${a.t.toFixed(2)}</b>Average turnaround time</div><div><b>${a.r.toFixed(2)}</b>Average response time</div>`;

  // shob algorithm-er tulona
  const all = ALG.map(x => ({ id: x[0], ...avgs(sim(P, x[0], q)) }));
  const best = Math.min(...all.map(x => x.w));
  $("cmp").innerHTML = all.map(x => `
    <tr class="${x.w === best ? "best" : ""}">
      <td>${x.id}${x.id === alg ? '<span class="tag">selected</span>' : ""}${x.w === best ? '<span class="tag ok">lowest waiting</span>' : ""}</td>
      <td>${x.w.toFixed(2)}</td><td>${x.t.toFixed(2)}</td><td>${x.r.toFixed(2)}</td>
    </tr>`).join("");
}

mark(); rows(); run();
