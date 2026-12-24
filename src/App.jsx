import { useEffect, useMemo, useState } from "react";
import {
  AlarmClock, ArrowRight, ArrowUp, ArrowDown, BookOpen, Check, CirclePlay,
  Coffee, Headphones, Home, Plus, Settings2, Sparkles, TrainFront, Trash2,
  X, Zap, Clock3, RefreshCw, MapPin, Flag, Music, Dumbbell, Languages,
  BriefcaseBusiness, BookText, Smartphone
} from "lucide-react";

const initialActivities = [
  { id: 1, title: "일본어 단어 암기", category: "학습", minutes: 15, icon: "book", color: "lavender" },
  { id: 2, title: "일본어 듣기", category: "듣기", minutes: 15, icon: "audio", color: "mint" },
  { id: 3, title: "음악 감상 및 휴식", category: "휴식", minutes: 20, icon: "coffee", color: "peach" },
];

const icons = {
  book: BookOpen, audio: Headphones, coffee: Coffee, music: Music,
  workout: Dumbbell, language: Languages, work: BriefcaseBusiness,
  reading: BookText, phone: Smartphone,
};
const iconChoices = [
  { id: "book", label: "공부", Icon: BookOpen },
  { id: "audio", label: "듣기", Icon: Headphones },
  { id: "music", label: "음악", Icon: Music },
  { id: "coffee", label: "휴식", Icon: Coffee },
  { id: "workout", label: "운동", Icon: Dumbbell },
  { id: "language", label: "언어", Icon: Languages },
  { id: "work", label: "업무", Icon: BriefcaseBusiness },
  { id: "reading", label: "독서", Icon: BookText },
  { id: "phone", label: "기타", Icon: Smartphone },
];
const today = new Intl.DateTimeFormat("ko-KR", { weekday: "long" }).format(new Date());

function readSaved() {
  try {
    const raw = localStorage.getItem("commute-os-v03");
    if (raw) return JSON.parse(raw);
    const old = localStorage.getItem("commute-os-v01");
    return old ? JSON.parse(old) : null;
  } catch { return null; }
}

function allocateMinutes(items, availableMinutes) {
  if (!items.length) return [];
  const total = items.reduce((sum, item) => sum + Math.max(0, Number(item.minutes) || 0), 0);
  const weights = items.map(item => Math.max(0, Number(item.minutes) || 0));
  const safeWeights = total > 0 ? weights : items.map(() => 1);
  const weightTotal = safeWeights.reduce((a, b) => a + b, 0);
  const raw = safeWeights.map(w => (availableMinutes * w) / weightTotal);
  const base = raw.map(Math.floor);
  let left = Math.max(0, availableMinutes - base.reduce((a, b) => a + b, 0));
  const order = raw.map((value, index) => ({ index, fraction: value - base[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; i < left; i++) base[order[i % order.length].index] += 1;
  return items.map((item, index) => ({ ...item, minutes: base[index] }));
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function addMinutes(time, amount) {
  const [h, m] = time.split(":").map(Number);
  const total = (h * 60 + m + amount) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function iconFor(type, size = 20) {
  const Icon = icons[type] || BookOpen;
  return <Icon size={size}/>;
}

function App() {
  const saved = readSaved();
  const [activities, setActivities] = useState(saved?.activities ?? initialActivities);
  const [duration, setDuration] = useState(saved?.duration ?? 50);
  const [startTime, setStartTime] = useState(saved?.startTime ?? "08:10");
  const [activeTab, setActiveTab] = useState("home");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timerStatus, setTimerStatus] = useState("idle");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [commuteSecondsLeft, setCommuteSecondsLeft] = useState(0);
  const [commuteStatus, setCommuteStatus] = useState("idle");
  const [completed, setCompleted] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showRemainingEditor, setShowRemainingEditor] = useState(false);
  const [remainingDraft, setRemainingDraft] = useState("20");
  const [draft, setDraft] = useState({ title: "", category: "학습", minutes: 10, icon: "book", color: "lavender" });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    localStorage.setItem("commute-os-v03", JSON.stringify({ activities, duration, startTime }));
  }, [activities, duration, startTime]);

  const total = activities.reduce((sum, a) => sum + Number(a.minutes || 0), 0);
  const remaining = duration - total;
  const current = activities[currentIndex];
  const progress = duration ? Math.min(100, Math.max(0, 1 - commuteSecondsLeft / (duration * 60)) * 100) : 0;

  // Activity timer. Using a one-second interval for the local prototype.
  useEffect(() => {
    if (timerStatus !== "running") return;
    const interval = window.setInterval(() => {
      setSecondsLeft(value => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerStatus]);

  // Overall commute timer runs independently from the activity timer.
  useEffect(() => {
    if (commuteStatus !== "running") return;
    const interval = window.setInterval(() => {
      setCommuteSecondsLeft(value => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [commuteStatus]);

  useEffect(() => {
    if (timerStatus === "running" && secondsLeft === 0 && current) {
      finishCurrent();
    }
    // finishCurrent is intentionally triggered only when the countdown reaches zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, timerStatus]);

  useEffect(() => {
    if (commuteStatus === "running" && commuteSecondsLeft === 0) {
      setCommuteStatus("finished");
      setTimerStatus("paused");
      setNotice("예상 이동 시간이 끝났어요. 도착했는지 확인해 주세요.");
    }
  }, [commuteSecondsLeft, commuteStatus]);

  const timeline = useMemo(() => {
    let [h, m] = startTime.split(":").map(Number);
    let cursor = h * 60 + m;
    return activities.map(a => {
      const start = cursor;
      cursor += Number(a.minutes || 0);
      const fmt = n => `${String(Math.floor((n % 1440) / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
      return { ...a, startLabel: fmt(start), endLabel: fmt(cursor) };
    });
  }, [activities, startTime]);


  function openAddEditor() {
    setEditingId(null);
    setDraft({ title: "", category: "학습", minutes: 10, icon: "book", color: "lavender" });
    setShowAdd(true);
  }

  function openEditEditor(activity) {
    setEditingId(activity.id);
    setDraft({ title: activity.title, category: activity.category, minutes: activity.minutes, icon: activity.icon || "book", color: activity.color || "lavender" });
    setShowAdd(true);
  }

  function closeActivityEditor() {
    setShowAdd(false);
    setEditingId(null);
    setDraft({ title: "", category: "학습", minutes: 10, icon: "book", color: "lavender" });
  }

  function saveActivity(e) {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const minutes = Math.max(1, Math.min(180, Number(draft.minutes) || 1));
    if (editingId === null) {
      setActivities(prev => [...prev, { ...draft, id: Date.now(), minutes }]);
    } else {
      setActivities(prev => prev.map(a => a.id === editingId ? { ...a, ...draft, title: draft.title.trim(), minutes } : a));
      const editedIndex = activities.findIndex(a => a.id === editingId);
      if (editedIndex === currentIndex && timerStatus !== "running") setSecondsLeft(minutes * 60);
    }
    closeActivityEditor();
  }

  function removeActivity(id) {
    const index = activities.findIndex(a => a.id === id);
    setActivities(prev => prev.filter(a => a.id !== id));
    setCompleted(prev => prev.filter(x => x !== id));
    if (index >= 0 && index < currentIndex) setCurrentIndex(i => Math.max(0, i - 1));
    else if (index === currentIndex) {
      setTimerStatus("idle");
      setSecondsLeft(0);
    }
  }

  function moveActivity(index, direction) {
    const next = index + direction;
    if (next < 0 || next >= activities.length) return;
    setActivities(prev => {
      const copy = [...prev];
      [copy[index], copy[next]] = [copy[next], copy[index]];
      return copy;
    });
    if (currentIndex === index) setCurrentIndex(next);
    else if (currentIndex === next) setCurrentIndex(index);
  }

  function autoAllocate() {
    if (!activities.length) return;
    setActivities(prev => allocateMinutes(prev, duration));
    setNotice(`기존 활동 시간의 비율을 유지하면서 총 ${duration}분에 맞춰 배분했어요.`);
  }

  function reallocateRemaining(minutes) {
    const pending = activities.filter(a => !completed.includes(a.id));
    if (!pending.length) {
      setCommuteSecondsLeft(minutes * 60);
      setShowRemainingEditor(false);
      return;
    }
    const allocated = allocateMinutes(pending, minutes);
    setActivities(prev => prev.map(a => {
      const updated = allocated.find(x => x.id === a.id);
      return updated ? { ...a, minutes: updated.minutes } : a;
    }));
    const currentUpdated = allocated.find(x => x.id === current?.id);
    if (currentUpdated && timerStatus !== "running") {
      setSecondsLeft(currentUpdated.minutes * 60);
    }
    setCommuteSecondsLeft(minutes * 60);
    setDuration(completed.reduce((sum, id) => {
      const activity = activities.find(a => a.id === id);
      return sum + (activity?.minutes || 0);
    }, 0) + minutes);
    setCommuteStatus("running");
    setShowRemainingEditor(false);
    setNotice(`남은 ${minutes}분에 맞춰 미완료 활동 ${pending.length}개를 재배치했어요.`);
  }

  function finishCurrent() {
    if (!current) return;
    setCompleted(prev => prev.includes(current.id) ? prev : [...prev, current.id]);
    setTimerStatus("idle");
    if (currentIndex < activities.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setSecondsLeft(Number(activities[nextIndex].minutes) * 60);
    } else {
      setSecondsLeft(0);
      setCommuteStatus("finished");
    }
  }

  function startOrPauseTimer() {
    if (!current) return;
    if (timerStatus === "running") {
      setTimerStatus("paused");
      return;
    }
    if (timerStatus === "idle" && secondsLeft === 0) {
      setSecondsLeft(Number(current.minutes) * 60);
    }
    setTimerStatus("running");
    if (commuteStatus === "idle" || commuteStatus === "paused") setCommuteStatus("running");
  }

  function skipCurrent() {
    if (!current) return;
    setTimerStatus("idle");
    if (currentIndex < activities.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setSecondsLeft(Number(activities[nextIndex].minutes) * 60);
    } else {
      setSecondsLeft(0);
      setCommuteStatus("finished");
    }
  }

  function startCommute() {
    if (!activities.length) { setActiveTab("planner"); return; }
    setCurrentIndex(0);
    setCompleted([]);
    setSecondsLeft(Number(activities[0].minutes) * 60);
    setTimerStatus("idle");
    setCommuteSecondsLeft(duration * 60);
    setCommuteStatus("running");
    setNotice("");
    setActiveTab("mode");
  }

  function endCommute() {
    setCommuteStatus("finished");
    setTimerStatus("paused");
    setActiveTab("home");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={e => { e.preventDefault(); setActiveTab("home"); }}>
          <span className="brand-mark"><TrainFront size={18} /></span>
          <span>COMMUTE<span className="brand-light"> OS</span></span>
        </a>
        <button className="icon-button" aria-label="설정" onClick={() => setActiveTab("planner")}><Settings2 size={19}/></button>
      </header>

      <main>
        {activeTab === "home" && <>
          <section className="greeting">
            <div>
              <div className="eyebrow">{today.toUpperCase()} · YOUR COMMUTE</div>
              <h1>오늘의 이동을<br/><em>조금 더 의미 있게.</em></h1>
              <p>작은 계획 하나가 이동 시간을 바꿔요.</p>
            </div>
            <div className="sun-illustration"><Sparkles size={22}/></div>
          </section>

          <section className="journey-card">
            <div className="journey-top">
              <div className="journey-icon"><TrainFront size={20}/></div>
              <span className="status-pill"><span/> 다음 이동</span>
            </div>
            <div className="journey-time">{startTime}<span> — </span>{addMinutes(startTime, duration)}</div>
            <div className="journey-sub">{duration}분의 나만의 이동 루틴</div>
            <div className="journey-bottom">
              <div><span className="tiny-label">활동</span><strong>{activities.length}개</strong></div>
              <div><span className="tiny-label">계획된 시간</span><strong>{total}분</strong></div>
              <div><span className="tiny-label">여유 시간</span><strong>{Math.max(0, remaining)}분</strong></div>
            </div>
            <button className="primary-button" onClick={startCommute}><CirclePlay size={19}/> 통근 모드 시작 <ArrowRight size={17}/></button>
          </section>

          <section className="section-heading">
            <div><div className="eyebrow">YOUR PLAN</div><h2>오늘의 루틴</h2></div>
            <button className="text-button" onClick={() => setActiveTab("planner")}>편집하기 <ArrowRight size={15}/></button>
          </section>
          <div className="activity-list">
            {timeline.map((a, i) => <ActivityRow key={a.id} activity={a} index={i} onEdit={openEditEditor}/>)}
            {!activities.length && <div className="empty-state">아직 등록된 활동이 없어요.<br/>Planner에서 첫 활동을 추가해 보세요.</div>}
          </div>
          <div className="soft-note"><Zap size={17}/><span>휴식도 좋은 계획이에요. 모든 시간을 생산적으로 채울 필요는 없어요.</span></div>
        </>}

        {activeTab === "planner" && <>
          <section className="page-intro">
            <div className="eyebrow">MAKE IT YOURS</div>
            <h1>이동 시간을<br/><em>설계해 볼까요?</em></h1>
            <p>평소 이동 시간과 하고 싶은 활동을 설정해요.</p>
          </section>
          <section className="settings-card">
            <label className="field-label">이동 시작 시간</label>
            <input className="time-input" type="time" value={startTime} onChange={e => setStartTime(e.target.value)}/>
            <div className="field-spacer"/>
            <div className="field-row"><label className="field-label">총 이동 시간</label><strong>{duration}분</strong></div>
            <input className="range-input" type="range" min="10" max="180" step="5" value={duration} onChange={e => setDuration(Number(e.target.value))}/>
            <div className="range-labels"><span>10분</span><span>180분</span></div>
          </section>
          <section className="section-heading">
            <div><div className="eyebrow">ACTIVITIES</div><h2>활동 편성</h2></div>
            <span className="count-label">{activities.length} ACTIVITIES</span>
          </section>
          <div className="activity-list">
            {timeline.map((a, i) => <ActivityRow key={a.id} activity={a} index={i} editable onEdit={openEditEditor} onMove={moveActivity} onRemove={removeActivity}/>)}
            {!activities.length && <div className="empty-state">활동을 추가해 보세요.</div>}
          </div>
          <button className="add-button" onClick={openAddEditor}><Plus size={18}/> 활동 추가하기</button>
          <button className="smart-button" onClick={autoAllocate}><Sparkles size={17}/> 이동 시간에 맞춰 자동 배분 <RefreshCw size={15}/></button>
          <div className={`time-summary ${remaining < 0 ? "over" : ""}`}>
            <span>시간 배분</span>
            <strong>{total} / {duration}분</strong>
            <div className="progress-track"><div style={{ width: `${Math.min(100, duration ? total / duration * 100 : 0)}%` }}/></div>
            <small>{remaining < 0 ? `${Math.abs(remaining)}분 초과했어요. 자동 배분을 이용해 보세요.` : remaining === 0 ? "이동 시간이 딱 맞게 채워졌어요!" : `${remaining}분의 여유 시간이 있어요.`}</small>
          </div>
        </>}

        {activeTab === "mode" && <>
          <section className="mode-header">
            <div className="eyebrow">COMMUTE MODE · {commuteStatus === "finished" ? "ARRIVED / TIME UP" : commuteStatus === "paused" ? "PAUSED" : "IN PROGRESS"}</div>
            <h1>지금은<br/><em>이 시간에 집중해요.</em></h1>
            <div className="commute-clock-card">
              <div className="commute-clock-label"><TrainFront size={15}/> 남은 이동 시간</div>
              <div className="commute-clock">{formatTime(commuteSecondsLeft)}</div>
              <div className="commute-progress"><div style={{ width: `${progress}%` }}/></div>
              <div className="commute-clock-actions">
                <span>{commuteStatus === "running" ? "이동 시간 측정 중" : commuteStatus === "finished" ? "예상 시간이 종료됐어요" : "이동 타이머 대기"}</span>
                <button onClick={() => { setRemainingDraft(String(Math.max(1, Math.ceil(commuteSecondsLeft / 60)))); setShowRemainingEditor(true); }}>시간 변경</button>
              </div>
            </div>
            <p>{completed.length} / {activities.length}개 활동 완료</p>
          </section>
          {current ? <section className="focus-card">
            <div className={`large-activity-icon ${current.color}`}>{iconFor(current.icon, 27)}</div>
            <div className="eyebrow">ACTIVITY · {currentIndex + 1} OF {activities.length}</div>
            <h2>{current.title}</h2>
            <p>{current.category} · 배정 {current.minutes}분</p>
            <div className="timer-display" aria-live="polite">{formatTime(secondsLeft)}</div>
            <div className="timer-caption">
              <AlarmClock size={16}/>
              {timerStatus === "running" ? "활동 진행 중" : timerStatus === "paused" ? "일시정지" : "시작할 준비가 됐어요"}
            </div>
            <div className="timer-actions">
              <button className="primary-button" onClick={startOrPauseTimer}>
                {timerStatus === "running" ? "일시정지" : timerStatus === "paused" ? "이어서 시작" : "활동 시작"}
              </button>
              <button className="complete-button" onClick={finishCurrent}><Check size={17}/> 완료</button>
            </div>
            <button className="skip-button" onClick={skipCurrent}>건너뛰기</button>
          </section> : <div className="empty-state">진행할 활동이 없어요.</div>}
          {notice && <div className="notice"><Sparkles size={16}/>{notice}</div>}
          <button className="end-mode" onClick={endCommute}><Flag size={15}/> 도착했어요 · 통근 종료</button>
        </>}
      </main>

      <nav className="bottom-nav">
        <button className={activeTab === "home" ? "active" : ""} onClick={() => setActiveTab("home")}><Home size={20}/><span>홈</span></button>
        <button className={activeTab === "planner" ? "active" : ""} onClick={() => setActiveTab("planner")}><BookOpen size={20}/><span>플래너</span></button>
        <button className={activeTab === "mode" ? "active" : ""} onClick={() => setActiveTab("mode")}><CirclePlay size={20}/><span>이동 모드</span></button>
      </nav>

      {showAdd && <div className="modal-backdrop" onClick={closeActivityEditor}>
        <form className="add-modal" onSubmit={saveActivity} onClick={e => e.stopPropagation()}>
          <div className="modal-heading"><h2>{editingId === null ? "새 활동 추가" : "활동 수정"}</h2><button type="button" className="icon-button" onClick={closeActivityEditor}><X size={19}/></button></div>
          <label className="field-label">활동 이름</label>
          <input className="form-input" placeholder="예: 영어 단어 암기" value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})} autoFocus/>
          <label className="field-label">분류</label>
          <select className="form-input" value={draft.category} onChange={e => setDraft({...draft, category: e.target.value})}>
            <option>학습</option><option>듣기</option><option>독서</option><option>업무</option><option>휴식</option>
          </select>
          <label className="field-label">아이콘 선택</label>
          <div className="icon-picker" role="group" aria-label="활동 아이콘 선택">
            {iconChoices.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`icon-choice ${draft.icon === id ? "selected" : ""}`}
                aria-pressed={draft.icon === id}
                onClick={() => setDraft({ ...draft, icon: id })}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <label className="field-label">희망 시간 (분)</label>
          <input className="form-input" type="number" min="1" max="180" value={draft.minutes} onChange={e => setDraft({...draft, minutes: e.target.value})}/>
          <button className="primary-button" type="submit">{editingId === null ? <><Plus size={18}/> 추가하기</> : <><Check size={18}/> 수정 완료</>}</button>
        </form>
      </div>}

      {showRemainingEditor && <div className="modal-backdrop" onClick={() => setShowRemainingEditor(false)}>
        <form className="add-modal" onSubmit={e => { e.preventDefault(); reallocateRemaining(Math.max(1, Math.min(300, Number(remainingDraft) || 1))); }} onClick={e => e.stopPropagation()}>
          <div className="modal-heading"><h2>남은 이동 시간 변경</h2><button type="button" className="icon-button" onClick={() => setShowRemainingEditor(false)}><X size={19}/></button></div>
          <p className="modal-copy">완료한 활동은 그대로 두고, 남은 활동의 시간을 다시 배분해요.</p>
          <label className="field-label">앞으로 이동할 시간 (분)</label>
          <input className="form-input" type="number" min="1" max="300" value={remainingDraft} onChange={e => setRemainingDraft(e.target.value)} autoFocus/>
          <button className="primary-button" type="submit"><RefreshCw size={17}/> 남은 일정 재배치</button>
        </form>
      </div>}
    </div>
  );
}

function ActivityRow({ activity, index, onRemove, onMove, onEdit, editable }) {
  return <div className={`activity-row ${onEdit ? "activity-row-clickable" : ""}`} onClick={() => onEdit?.(activity)} role={onEdit ? "button" : undefined} tabIndex={onEdit ? 0 : undefined} onKeyDown={e => { if (onEdit && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onEdit(activity); } }}>
    <div className={`activity-icon ${activity.color}`}>{iconFor(activity.icon)}</div>
    <div className="activity-main">
      <strong>{activity.title}</strong>
      <span>{activity.startLabel} – {activity.endLabel} · {activity.category}</span>
    </div>
    <span className="minutes">{activity.minutes}분</span>
    {editable && <div className="row-actions">
      <button className="move-button" aria-label="위로 이동" disabled={index === 0} onClick={e => { e.stopPropagation(); onMove(index, -1); }}><ArrowUp size={15}/></button>
      <button className="move-button" aria-label="아래로 이동" disabled={index === 999} onClick={e => { e.stopPropagation(); onMove(index, 1); }}><ArrowDown size={15}/></button>
      <button className="remove-button" aria-label="활동 삭제" onClick={e => { e.stopPropagation(); onRemove(activity.id); }}><Trash2 size={15}/></button>
    </div>}
  </div>;
}

export default App;