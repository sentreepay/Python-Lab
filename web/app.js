const el = id => document.getElementById(id);
const uid = localStorage.getItem("python-lab-id") || (crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16)));
localStorage.setItem("python-lab-id", uid);
let state, current, editor, changing = false, running = false, asking = false;
const executions = {}, drafts = {};
let pending = Promise.resolve();

async function api(path, method = "GET", body) {
  const response = await fetch("/api/" + path, {
    method, headers: {"X-Learner":uid, "Content-Type":"application/json"},
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "請求失敗，請稍後再試");
  return data;
}

const getCode = () => editor ? editor.getValue() : el("fallback").value;
function setCode(code) {
  changing = true;
  if (editor) editor.setValue(code);
  else el("fallback").value = code;
  changing = false;
}

function save(key, code) {
  if (code.length > 12000) {
    el("save-status").textContent = "上限 12,000 字";
    return Promise.reject(new Error("程式碼最多 12,000 字"));
  }
  pending = pending.catch(() => {}).then(async () => {
    await api("progress/" + key, "PUT", {code});
    el("save-status").textContent = "已儲存";
  });
  pending.catch(() => {el("save-status").textContent = "儲存失敗";});
  return pending;
}
let saveTimer;
function flushDraft() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = undefined;
  save(current.id, getCode()).catch(() => {});
}
window.addEventListener("pagehide", () => {
  if (!saveTimer || !current || getCode().length > 12000) return;
  fetch("/api/progress/" + current.id, {method:"PUT", keepalive:true,
    headers:{"X-Learner":uid,"Content-Type":"application/json"},
    body:JSON.stringify({code:getCode()})}).catch(() => {});
});
function changed() {
  if (!current || changing) return;
  const key = current.id, code = getCode();
  drafts[key] = code;
  el("save-status").textContent = "儲存中…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushDraft, 350);
}

function renderNav() {
  const nav = el("lessons");
  nav.replaceChildren();
  let category;
  for (const exercise of state.exercises) {
    if (category !== exercise.category) {
      category = exercise.category;
      const heading = document.createElement("h3");
      heading.textContent = category;
      nav.append(heading);
    }
    const button = document.createElement("button");
    button.textContent = exercise.title;
    if (exercise.id === current.id) button.setAttribute("aria-current", "true");
    if (state.progress[exercise.id]?.completed) {
      const done = document.createElement("span");
      done.textContent = "✓";
      done.setAttribute("aria-label", "已完成");
      button.append(done);
    }
    button.onclick = () => selectExercise(exercise);
    nav.append(button);
  }
  const count = Object.values(state.progress).filter(item => item.completed).length;
  el("count").textContent = `已完成 ${count} / ${state.exercises.length} 題`;
  el("progress").value = count;
}

function renderChat(chat) {
  const box = el("messages");
  box.replaceChildren();
  if (!chat) {
    box.textContent = "選一項功能，或輸入你想問的 Python 問題。";
    return;
  }
  const source = document.createElement("strong");
  source.textContent = chat.source;
  box.append(source, chat.question + "\n\n" + chat.answer);
}

function renderExecution(data) {
  el("tests").replaceChildren();
  el("summary").textContent = "";
  el("output").textContent = data
    ? [data.stdout, data.error].filter(Boolean).join("\n") || "程式執行完畢。"
    : "執行程式或自動測試後，結果會顯示在這裡。";
  if (!data?.tests?.length) return;
  el("summary").textContent = `${data.tests.filter(item => item.passed).length} / ${data.tests.length} 通過`;
  for (const item of data.tests) {
    const row = document.createElement("li");
    row.classList.toggle("fail", !item.passed);
    row.textContent = `${item.passed ? "✓" : "✕"} solve(${item.args.map(value => JSON.stringify(value)).join(", ")})\n預期 ${item.expected}　實際 ${item.actual}`;
    el("tests").append(row);
  }
}

function selectExercise(exercise) {
  flushDraft();
  current = exercise;
  localStorage.setItem("python-lab-exercise", exercise.id);
  const record = state.progress[exercise.id];
  el("category").textContent = exercise.category;
  el("title").textContent = exercise.title;
  el("description").textContent = exercise.description;
  const [args, expected] = exercise.cases[0];
  el("example").textContent = `範例　solve(${args.map(value => JSON.stringify(value)).join(", ")}) → ${JSON.stringify(expected)}`;
  setCode(drafts[exercise.id] ?? record?.code ?? exercise.starter);
  renderNav();
  renderExecution(executions[exercise.id]);
  renderChat(record?.chat);
  el("question").value = "";
}

async function execute(test) {
  if (running || !current) return;
  running = true;
  el("run").disabled = el("test").disabled = true;
  const exercise = current, key = exercise.id, code = getCode();
  let result;
  renderExecution({stdout:"程式執行中…"});
  try {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    await save(key, code);
    result = await api("run/" + key, "POST", {code, test});
    if (result.tests.length && result.tests.every(item => item.passed)) {
      (state.progress[key] ??= {}).completed = true;
      renderNav();
    }
  } catch (error) {
    result = {error:error.message};
  } finally {
    executions[key] = result;
    if (current.id === key) renderExecution(result);
    running = false;
    el("run").disabled = el("test").disabled = false;
  }
}

async function ask(mode) {
  if (asking || !current) return;
  const exercise = current, question = el("question").value.trim(), code = getCode();
  if (!el("model").value) return;
  asking = true;
  el("messages").textContent = "助教回覆中…";
  try {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    await save(exercise.id, code);
    const chat = await api("chat/" + exercise.id, "POST", {
      code, question, mode, model:el("model").value,
      execution: {stdout:executions[exercise.id]?.stdout, error:executions[exercise.id]?.error,
        tests:executions[exercise.id]?.tests}
    });
    (state.progress[exercise.id] ??= {}).chat = chat;
    if (current === exercise) {
      renderChat(chat);
      if (el("question").value.trim() === question) el("question").value = "";
    }
  } catch (error) {
    if (current === exercise) el("messages").textContent = error.message;
  } finally {
    asking = false;
  }
}

async function start() {
  state = await api("state");
  selectExercise(state.exercises.find(item => item.id === localStorage.getItem("python-lab-exercise")) ?? state.exercises[0]);
  el("runtime").textContent = "Python · Docker";
  el("save-status").textContent = "已載入";
  el("fallback").oninput = changed;
  el("run").onclick = () => execute(false);
  el("test").onclick = () => execute(true);
  el("reset").onclick = () => {setCode(current.starter); changed();};
  el("ask").onsubmit = event => {event.preventDefault(); if (el("question").value.trim()) ask("concept");};
  for (const [mode,label] of Object.entries(state.modes)) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => ask(mode);
    el("modes").append(button);
  }
  if (window.require) {
    window.require.config({paths:{vs:"/assets/vs"}});
    window.require(["vs/editor/editor.main"], () => {
      const value = getCode();
      el("monaco").hidden = false;
      editor = monaco.editor.create(el("monaco"), {value, language:"python", theme:"vs-dark",
        automaticLayout:true, minimap:{enabled:false}, fontSize:15, tabSize:4, ariaLabel:"Python 程式碼"});
      el("fallback").hidden = true;
      editor.onDidChangeModelContent(changed);
      el("editor-status").textContent = "Monaco Editor · Python 3";
    }, () => {});
  }
  const models = el("model");
  if (!state.live) {
    models.append(new Option("離線示範 · 規則提示", "local"));
    return;
  }
  models.append(new Option("正在載入免費模型", ""));
  try {
    const list = await api("models");
    models.replaceChildren(...list.map(model => new Option(model.name, model.id)));
    if (!list.length) models.append(new Option("暫無可用免費模型", ""));
  } catch (error) {models.replaceChildren(new Option(error.message, ""));}
}

start().catch(error => {el("title").textContent = error.message;});
