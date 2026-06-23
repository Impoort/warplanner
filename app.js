(() => {
  "use strict";

  /* ---------------- constants ---------------- */
  const STORAGE_KEY = "warplanner_v1";

  const TASKS = [
    { key:"record", label:"Record Video",        points:5,  icon:'<path d="M5 9h2.6l1.2-2h6.4l1.2 2H19a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14.5" r="3.4"/>' },
    { key:"edit",   label:"Edit Video",          points:15, icon:'<circle cx="6" cy="6" r="2.3"/><circle cx="6" cy="18" r="2.3"/><path d="M7.8 7.3 19 18M19 6 7.8 16.7"/>' },
    { key:"trial",  label:"Trial &amp; Viral Text", points:10, icon:'<path d="M3 10v4a1 1 0 0 0 1 1h2l1.2 4.4a1 1 0 0 0 1 .7h1.3a1 1 0 0 0 1-1.2L9.8 15H11l7.5 3.6a1 1 0 0 0 1.4-.9V6.3a1 1 0 0 0-1.4-.9L11 9H4a1 1 0 0 0-1 1Z"/><path d="M16 9.5v5"/>' },
    { key:"plan",   label:"Plan &amp; Publish",     points:2,  icon:'<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8.5 14.5l2 2 4.5-4.5"/>' }
  ];
  const TASK_BY_KEY = Object.fromEntries(TASKS.map(t => [t.key, t]));
  const POINTS_PER_LEVEL = 100;
  const MONTH_ABBR = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const DAY_ABBR = ["SUN","MON","TUE","WED","THU","FRI","SAT"];

  /* ---------------- state ---------------- */
  function defaultState(){
    return { completions: [], goals: [], overall: { record:0, edit:0, trial:0, plan:0 } };
  }
  function loadState(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed, {
        overall: Object.assign({record:0,edit:0,trial:0,plan:0}, parsed.overall || {})
      });
    }catch(e){
      console.error("Failed to load state, starting fresh.", e);
      return defaultState();
    }
  }
  function saveState(){
    try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch(e){ console.error("Failed to save state.", e); }
  }
  let state = loadState();

  /* ---------------- helpers ---------------- */
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
  function pad(n){ return String(n).padStart(2,"0"); }
  function localDateStr(d = new Date()){ return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
  function todayStr(){ return localDateStr(new Date()); }

  function loggedCount(taskKey, dateFilter){
    return state.completions.filter(c => c.task === taskKey && (!dateFilter || c.date === dateFilter)).length;
  }
  function totalForTask(taskKey){
    return (state.overall[taskKey]||0) + loggedCount(taskKey);
  }
  function totalPoints(){
    return TASKS.reduce((sum,t) => sum + totalForTask(t.key) * t.points, 0);
  }
  function levelInfo(){
    const pts = totalPoints();
    const level = Math.floor(pts / POINTS_PER_LEVEL) + 1;
    const into = pts % POINTS_PER_LEVEL;
    return { points: pts, level, into, needed: POINTS_PER_LEVEL };
  }

  /* ---------------- mission logging ---------------- */
  function logCompletion(taskKey){
    state.completions.push({ id: uid(), task: taskKey, date: todayStr(), ts: Date.now() });
    saveState();
    renderTasks();
    renderGoals();
    renderStats();
    renderLevelBadge();
    popToast(taskKey);
  }
  function popToast(taskKey){
    const el = document.querySelector(`.toast-pop[data-for="${taskKey}"]`);
    if(!el) return;
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
  }

  /* ---------------- render: tasks ---------------- */
  function renderTasks(){
    const list = document.getElementById("missionList");
    const today = todayStr();
    list.innerHTML = TASKS.map(t => `
      <div class="mission-card">
        <div class="mission-icon">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>
        </div>
        <div class="mission-body">
          <div class="mission-name">${t.label} <span class="mission-points">+${t.points}</span></div>
          <div class="mission-meta">TODAY <b>${loggedCount(t.key, today)}</b> &middot; TOTAL <b>${totalForTask(t.key)}</b></div>
        </div>
        <button class="btn-log" data-task="${t.key}">Log</button>
        <div class="toast-pop" data-for="${t.key}">+${t.points}</div>
      </div>
    `).join("");
    list.querySelectorAll(".btn-log").forEach(btn => {
      btn.addEventListener("click", () => logCompletion(btn.dataset.task));
    });
  }

  /* ---------------- goals ---------------- */
  function goalPeriodLabel(g){
    if(g.periodType === "monthly"){
      const [y,m] = g.periodValue.split("-");
      return `MONTHLY &middot; ${MONTH_ABBR[parseInt(m,10)-1]} ${y}`;
    }
    return `YEARLY &middot; ${g.periodValue}`;
  }
  function goalProgressCount(g){
    return state.completions.filter(c => c.task === g.task && c.date.startsWith(g.periodValue)).length;
  }
  function renderGoals(){
    const list = document.getElementById("goalList");
    if(state.goals.length === 0){
      list.innerHTML = `<div class="empty-note">No active campaigns yet. Start one to track progress toward a target.</div>`;
      return;
    }
    const sorted = [...state.goals].sort((a,b) => b.createdAt - a.createdAt);
    list.innerHTML = sorted.map(g => {
      const count = goalProgressCount(g);
      const pct = Math.min(100, Math.round((count / g.target) * 100));
      const done = count >= g.target;
      const task = TASK_BY_KEY[g.task];
      return `
        <div class="goal-card ${done?'done':''}">
          ${done ? `<div class="stamp-complete">Complete</div>` : ``}
          <div class="goal-top">
            <div class="goal-name">${g.name}</div>
            <div class="goal-tag">${goalPeriodLabel(g)}</div>
          </div>
          <div class="goal-count"><b>${count}</b> / ${g.target} &middot; ${task.label}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <button class="goal-delete" data-id="${g.id}">Remove</button>
        </div>
      `;
    }).join("");
    list.querySelectorAll(".goal-delete").forEach(btn => {
      btn.addEventListener("click", () => {
        state.goals = state.goals.filter(g => g.id !== btn.dataset.id);
        saveState();
        renderGoals();
      });
    });
  }

  /* ---------------- stats / overall / sitrep ---------------- */
  function renderOverall(){
    const rows = document.getElementById("overallRows");
    rows.innerHTML = TASKS.map(t => `
      <div class="overall-row"><span class="lbl">${t.label}</span><span class="val">${totalForTask(t.key)}</span></div>
    `).join("");
    document.getElementById("overallPoints").textContent = totalPoints();
  }
  function dayScore(dateStr){
    let score = 0;
    TASKS.forEach(t => { score += loggedCount(t.key, dateStr) * t.points; });
    return score;
  }
  function sitrepStamp(dateStr){
    const d = new Date(dateStr + "T00:00:00");
    return `SITREP &middot; ${DAY_ABBR[d.getDay()]} ${d.getDate()} ${MONTH_ABBR[d.getMonth()]}`;
  }
  function renderDiary(){
    const list = document.getElementById("diaryList");
    const dates = [...new Set(state.completions.map(c => c.date))].sort((a,b) => b.localeCompare(a));
    if(dates.length === 0){
      list.innerHTML = `<div class="empty-note">No entries yet. Complete a mission to start your sitrep log.</div>`;
      return;
    }
    list.innerHTML = dates.map(date => {
      const parts = TASKS.map(t => {
        const c = loggedCount(t.key, date);
        return c > 0 ? `${c}x ${t.label}` : null;
      }).filter(Boolean);
      const score = dayScore(date);
      const overshoot = score > 100;
      return `
        <div class="sitrep">
          <div class="stamp">${sitrepStamp(date)}</div>
          <div class="sitrep-line">${parts.length ? parts.join(", ") : '<span class="none">No missions logged</span>'}</div>
          <div class="score-row">
            <div class="score-badge ${overshoot?'overshoot':''}">${score}/100</div>
            ${overshoot ? '<span class="overshoot-tag">Overshoot!</span>' : ''}
          </div>
        </div>
      `;
    }).join("");
  }
  function renderStats(){
    renderOverall();
    renderDiary();
  }

  /* ---------------- level badge ---------------- */
  const RING_R = 19;
  const RING_CIRC = 2 * Math.PI * RING_R;
  function renderLevelBadge(){
    const info = levelInfo();
    document.getElementById("lvNum").textContent = info.level;
    const ring = document.getElementById("ringFill");
    ring.setAttribute("stroke-dasharray", RING_CIRC.toFixed(2));
    const offset = RING_CIRC * (1 - info.into / info.needed);
    ring.setAttribute("stroke-dashoffset", offset.toFixed(2));
  }
  function renderLevelSheet(){
    const info = levelInfo();
    document.getElementById("lvRankBig").textContent = info.level;
    document.getElementById("lvBarFill").style.width = `${info.into}%`;
    document.getElementById("lvPtsText").innerHTML = `<b>${info.into}</b> / ${info.needed} pts to next rank &middot; ${info.points} pts total`;
  }

  /* ---------------- tab switching ---------------- */
  function switchTab(tabName){
    document.querySelectorAll(".tab").forEach(el => el.classList.toggle("active", el.id === `tab-${tabName}`));
    document.querySelectorAll(".navbtn").forEach(el => el.classList.toggle("active", el.dataset.tab === tabName));
  }
  document.querySelectorAll(".navbtn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  /* ---------------- sheets (bottom modals) ---------------- */
  function openSheet(id){ document.getElementById(id).classList.add("open"); }
  function closeSheet(id){ document.getElementById(id).classList.remove("open"); }
  document.querySelectorAll(".sheet-backdrop").forEach(bd => {
    bd.addEventListener("click", e => { if(e.target === bd) closeSheet(bd.id); });
  });

  /* ---------------- level sheet wiring ---------------- */
  document.getElementById("levelBadge").addEventListener("click", () => {
    renderLevelSheet();
    openSheet("sheetLevel");
  });
  document.getElementById("btnCloseLevel").addEventListener("click", () => closeSheet("sheetLevel"));

  /* ---------------- edit overall sheet wiring ---------------- */
  document.getElementById("btnEditOverall").addEventListener("click", () => {
    document.getElementById("ovRecord").value = state.overall.record;
    document.getElementById("ovEdit").value = state.overall.edit;
    document.getElementById("ovTrial").value = state.overall.trial;
    document.getElementById("ovPlan").value = state.overall.plan;
    openSheet("sheetEditOverall");
  });
  document.getElementById("btnCancelOverall").addEventListener("click", () => closeSheet("sheetEditOverall"));
  document.getElementById("btnSaveOverall").addEventListener("click", () => {
    const v = id => Math.max(0, parseInt(document.getElementById(id).value, 10) || 0);
    state.overall = { record: v("ovRecord"), edit: v("ovEdit"), trial: v("ovTrial"), plan: v("ovPlan") };
    saveState();
    renderTasks(); renderGoals(); renderStats(); renderLevelBadge();
    closeSheet("sheetEditOverall");
  });

  /* ---------------- new goal sheet wiring ---------------- */
  let goalDraftTask = TASKS[0].key;
  let goalDraftPeriod = "monthly";

  function buildGoalTaskPills(){
    const wrap = document.getElementById("goalTaskPills");
    wrap.innerHTML = TASKS.map(t => `<div class="choice-pill ${t.key===goalDraftTask?'active':''}" data-task="${t.key}">${t.label}</div>`).join("");
    wrap.querySelectorAll(".choice-pill").forEach(p => {
      p.addEventListener("click", () => {
        goalDraftTask = p.dataset.task;
        wrap.querySelectorAll(".choice-pill").forEach(x => x.classList.toggle("active", x === p));
      });
    });
  }
  function setDefaultPeriodInputs(){
    const now = new Date();
    document.getElementById("goalMonth").value = `${now.getFullYear()}-${pad(now.getMonth()+1)}`;
    document.getElementById("goalYear").value = now.getFullYear();
  }
  document.querySelectorAll('#sheetNewGoal .choice-row [data-period]').forEach(pill => {
    pill.addEventListener("click", () => {
      goalDraftPeriod = pill.dataset.period;
      document.querySelectorAll('#sheetNewGoal .choice-row [data-period]').forEach(x => x.classList.toggle("active", x === pill));
      document.getElementById("monthlyField").style.display = goalDraftPeriod === "monthly" ? "" : "none";
      document.getElementById("yearlyField").style.display = goalDraftPeriod === "yearly" ? "" : "none";
    });
  });

  document.getElementById("btnNewGoal").addEventListener("click", () => {
    goalDraftTask = TASKS[0].key;
    goalDraftPeriod = "monthly";
    document.getElementById("goalName").value = "";
    document.getElementById("goalTarget").value = "";
    document.getElementById("monthlyField").style.display = "";
    document.getElementById("yearlyField").style.display = "none";
    document.querySelectorAll('#sheetNewGoal .choice-row [data-period]').forEach(x => x.classList.toggle("active", x.dataset.period === "monthly"));
    buildGoalTaskPills();
    setDefaultPeriodInputs();
    openSheet("sheetNewGoal");
  });
  document.getElementById("btnCancelGoal").addEventListener("click", () => closeSheet("sheetNewGoal"));
  document.getElementById("btnCreateGoal").addEventListener("click", () => {
    const name = document.getElementById("goalName").value.trim();
    const target = parseInt(document.getElementById("goalTarget").value, 10);
    if(!name || !target || target < 1){
      alert("Give the campaign a name and a target of at least 1.");
      return;
    }
    const periodValue = goalDraftPeriod === "monthly"
      ? document.getElementById("goalMonth").value
      : String(parseInt(document.getElementById("goalYear").value, 10) || new Date().getFullYear());
    state.goals.push({
      id: uid(), name, task: goalDraftTask, target,
      periodType: goalDraftPeriod, periodValue, createdAt: Date.now()
    });
    saveState();
    renderGoals();
    closeSheet("sheetNewGoal");
  });

  /* ---------------- service worker ---------------- */
  if("serviceWorker" in navigator){
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch(err => console.warn("SW registration failed", err));
    });
  }

  /* ---------------- boot ---------------- */
  renderTasks();
  renderGoals();
  renderStats();
  renderLevelBadge();
})();
