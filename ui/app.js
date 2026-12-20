const invoke = window.__TAURI__?.core?.invoke;
const getCurrentWindow = window.__TAURI__?.window?.getCurrentWindow;

const state = {
  theme: "dark",
  engine: "drimf",
  icon_preset: "drimf_pulse",
  auto_open_search_tabs: false,
  ai_endpoint: "http://127.0.0.1:11434/api/generate",
  tabs: [{ title: "Новая вкладка", url: "about:blank" }],
  active_tab: 0,
  account: { username: "", email: "", logged_in: false },
  passwords: [],
  history: [],
  bookmarks: [],
};

const aiMessages = [
  { role: "system", text: "Локальный провайдер не проверяется на старте. Если сервер выключен, покажу понятный статус вместо 10061." },
];

const els = {
  tabs: document.getElementById("tabs"),
  address: document.getElementById("address"),
  engine: document.getElementById("engine"),
  theme: document.getElementById("theme"),
  frame: document.getElementById("frame"),
  status: document.getElementById("status"),
  accountLabel: document.getElementById("account-label"),
  brandReveal: document.getElementById("brand-reveal"),
  drawer: document.getElementById("drawer"),
  drawerTitle: document.getElementById("drawer-title"),
  drawerBody: document.getElementById("drawer-body"),
  hwBtn: document.getElementById("btn-hw-overlay"),
  hwOverlay: document.getElementById("hw-overlay"),
  hwClose: document.getElementById("hw-close"),
};

let hwTimer = null;

function setStatus(text) {
  els.status.textContent = text;
}

function applyTheme(theme) {
  const allowed = ["dark", "light", "initials_d"];
  state.theme = allowed.includes(theme) ? theme : "dark";
  document.documentElement.dataset.theme = state.theme;
  els.theme.value = state.theme === "initials_d" ? "dark" : state.theme;
  els.brandReveal.classList.remove("visible");
  els.brandReveal.textContent =
    state.theme === "initials_d" ? "Д — DRIMF BROWSER" : "DRIMF BROWSER";
  setTimeout(() => els.brandReveal.classList.add("visible"), 3000);
}

function buildUrl(raw) {
  const val = raw.trim();
  if (!val) return "about:blank";
  if (/^https?:\/\//i.test(val)) return val;
  if (val.includes(".") && !val.includes(" ")) return `https://${val}`;
  const q = encodeURIComponent(val);
  if (state.engine === "drimf") return `https://drimf.local/search?q=${q}`;
  if (state.engine === "yandex") return `https://ya.ru/search/?text=${q}`;
  if (state.engine === "google") return `https://www.google.com/search?q=${q}`;
  return `https://duckduckgo.com/?q=${q}`;
}

function recordHistory(url, title = url) {
  if (!url || url === "about:blank") return;
  state.history.unshift({
    title,
    url,
    visited_at: new Date().toLocaleString("ru-RU"),
  });
  state.history = state.history.slice(0, 200);
}

function renderTabs() {
  els.tabs.innerHTML = "";
  state.tabs.forEach((tab, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab ${idx === state.active_tab ? "active" : ""}`;
    btn.textContent = tab.title || tab.url || "Вкладка";
    btn.onclick = () => {
      state.active_tab = idx;
      syncActiveTab();
    };
    els.tabs.appendChild(btn);
  });
}

function syncActiveTab() {
  const cur = state.tabs[state.active_tab] || state.tabs[0];
  els.address.value = cur.url === "about:blank" ? "" : cur.url;
  els.frame.src = cur.url;
  renderTabs();
}

async function saveState(toast = "Сохранено") {
  localStorage.setItem("drimf_state_fallback", JSON.stringify(state));
  if (invoke) {
    await invoke("save_all", { next: state });
  }
  setStatus(toast);
}

async function sendAiPrompt(prompt) {
  const endpoint = (state.ai_endpoint || "").trim();
  if (!endpoint) return "Не указан адрес провайдера Drimf AI.";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, stream: false }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) return `Провайдер вернул HTTP ${res.status}.`;
    try {
      const data = JSON.parse(text);
      return data.response || data.reply || text;
    } catch {
      return text;
    }
  } catch (err) {
    const msg = String(err?.cause?.code || err?.message || err);
    if (msg.includes("10061") || msg.includes("ECONNREFUSED") || msg.includes("Failed to fetch")) {
      return `Локальный сервер AI не запущен (${endpoint}). Запусти его или проверь порт.`;
    }
    if (err?.name === "AbortError") {
      return `Таймаут ответа от ${endpoint}.`;
    }
    return `Ошибка запроса к AI: ${msg}`;
  } finally {
    clearTimeout(timeout);
  }
}

function openDrawer(mode) {
  els.drawer.classList.remove("hidden");
  els.drawerBody.innerHTML = "";

  if (mode === "bookmarks") {
    els.drawerTitle.textContent = "Закладки";
    if (!state.bookmarks.length) {
      els.drawerBody.innerHTML = "<div class='drawer-item'>Закладок пока нет</div>";
      return;
    }
    state.bookmarks.forEach((bm, i) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<span>${bm.title || bm.url}</span>`;
      const openBtn = document.createElement("button");
      openBtn.textContent = "Открыть";
      openBtn.onclick = () => {
        state.tabs[state.active_tab] = { title: bm.title || bm.url, url: bm.url };
        syncActiveTab();
      };
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.onclick = () => {
        state.bookmarks.splice(i, 1);
        openDrawer("bookmarks");
      };
      row.append(openBtn, delBtn);
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "history") {
    els.drawerTitle.textContent = "История";
    const clearBtn = document.createElement("button");
    clearBtn.textContent = "Очистить историю";
    clearBtn.onclick = () => {
      state.history = [];
      openDrawer("history");
    };
    els.drawerBody.appendChild(clearBtn);

    state.history.forEach((item) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<div><div>${item.title}</div><small>${item.visited_at}</small></div>`;
      const openBtn = document.createElement("button");
      openBtn.textContent = "Открыть";
      openBtn.onclick = () => {
        state.tabs[state.active_tab] = { title: item.title, url: item.url };
        syncActiveTab();
      };
      row.appendChild(openBtn);
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "passwords") {
    els.drawerTitle.textContent = "Менеджер паролей";
    const form = document.createElement("div");
    form.className = "drawer-form";
    const curHost = (() => {
      try {
        return new URL(state.tabs[state.active_tab]?.url || "").hostname;
      } catch {
        return "";
      }
    })();
    form.innerHTML = `
      <input id="pw-site" placeholder="Сайт" value="${curHost}" />
      <input id="pw-login" placeholder="Логин" />
      <input id="pw-secret" type="password" placeholder="Пароль" />
      <button id="pw-save" type="button">Сохранить пароль</button>
    `;
    els.drawerBody.appendChild(form);

    form.querySelector("#pw-save").onclick = () => {
      const site = form.querySelector("#pw-site").value.trim();
      const login = form.querySelector("#pw-login").value.trim();
      const secret = form.querySelector("#pw-secret").value;
      if (!site || !login) return;
      state.passwords = state.passwords.filter((p) => !(p.site === site && p.login === login));
      state.passwords.unshift({ site, login, secret });
      openDrawer("passwords");
    };

    state.passwords.forEach((p, i) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<div><strong>${p.site}</strong><div>${p.login}</div></div>`;
      const copyBtn = document.createElement("button");
      copyBtn.textContent = "Коп.";
      copyBtn.onclick = async () => {
        await navigator.clipboard?.writeText(p.secret).catch(() => {});
        setStatus(`Пароль для ${p.site} скопирован`);
      };
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.onclick = () => {
        state.passwords.splice(i, 1);
        openDrawer("passwords");
      };
      row.append(copyBtn, delBtn);
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "ai") {
    els.drawerTitle.textContent = "Drimf AI";
    const endpointInput = document.createElement("input");
    endpointInput.value = state.ai_endpoint || "";
    endpointInput.placeholder = "http://127.0.0.1:11434/api/generate";
    endpointInput.onchange = () => {
      state.ai_endpoint = endpointInput.value.trim();
    };

    const log = document.createElement("div");
    log.className = "ai-log";
    aiMessages.forEach((m) => {
      const box = document.createElement("div");
      box.className = "ai-msg";
      box.textContent = `${m.role === "user" ? "Вы" : "Drimf AI"}: ${m.text}`;
      log.appendChild(box);
    });

    const form = document.createElement("form");
    form.className = "drawer-form";
    form.innerHTML = `
      <input id="ai-prompt" placeholder="Спроси Drimf AI..." required />
      <button type="submit">Отправить</button>
    `;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = form.querySelector("#ai-prompt");
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      aiMessages.push({ role: "user", text: q });
      aiMessages.push({ role: "assistant", text: "Проверяю подключение..." });
      openDrawer("ai");
      const reply = await sendAiPrompt(q);
      aiMessages[aiMessages.length - 1] = { role: "assistant", text: reply };
      openDrawer("ai");
    };

    els.drawerBody.append(endpointInput, log, form);
  }
}

async function refreshHwStats() {
  if (!invoke) return;
  try {
    const stats = await invoke("get_system_stats");
    document.getElementById("stat-cpu").textContent = stats.cpu ?? "—";
    document.getElementById("stat-gpu").textContent = stats.gpu ?? "—";
    document.getElementById("stat-ram").textContent = stats.ram ?? "—";
  } catch {}
}

function setHwOverlay(open) {
  els.hwOverlay.classList.toggle("hidden", !open);
  els.hwBtn.classList.toggle("active", open);
  clearInterval(hwTimer);
  hwTimer = null;
  if (open) {
    refreshHwStats();
    hwTimer = setInterval(refreshHwStats, 2000);
  }
}

function bindWindowControls() {
  const win = getCurrentWindow ? getCurrentWindow() : null;
  document.getElementById("win-min").onclick = async () => {
    if (invoke) await invoke("win_minimize");
    else win?.minimize();
  };
  document.getElementById("win-max").onclick = async () => {
    if (invoke) await invoke("win_toggle_maximize");
    else win?.toggleMaximize();
  };
  document.getElementById("win-close").onclick = async () => {
    await saveState("Сохранено при выходе");
    if (invoke) await invoke("win_close");
    else win?.close();
  };
}

async function loadState() {
  let loaded = null;
  if (invoke) {
    try {
      loaded = await invoke("get_state");
    } catch {}
  }
  if (!loaded) {
    try {
      loaded = JSON.parse(localStorage.getItem("drimf_state_fallback") || "null");
    } catch {}
  }
  if (loaded && Array.isArray(loaded.tabs) && loaded.tabs.length) {
    Object.assign(state, loaded);
  }
  state.active_tab = Math.min(state.active_tab || 0, state.tabs.length - 1);
  els.engine.value = state.engine || "drimf";
  applyTheme(state.theme || "dark");
  els.accountLabel.textContent = state.account?.logged_in
    ? `Аккаунт: ${state.account.username}`
    : "Не выполнен вход";
  syncActiveTab();
}

document.getElementById("btn-new-tab").onclick = () => {
  state.tabs.push({ title: "Новая вкладка", url: "about:blank" });
  state.active_tab = state.tabs.length - 1;
  syncActiveTab();
};

document.getElementById("btn-go").onclick = () => {
  const url = buildUrl(els.address.value);
  state.tabs[state.active_tab] = { title: url, url };
  recordHistory(url);
  syncActiveTab();
};

els.address.onkeydown = (e) => {
  if (e.key === "Enter") document.getElementById("btn-go").click();
};

els.engine.onchange = () => { state.engine = els.engine.value; };
els.theme.onchange = () => { applyTheme(els.theme.value); };
document.getElementById("btn-save").onclick = () => saveState("Состояние сохранено");

document.getElementById("btn-bookmark-add").onclick = () => {
  const cur = state.tabs[state.active_tab];
  if (!cur?.url || cur.url === "about:blank") return;
  if (!state.bookmarks.some((b) => b.url === cur.url)) {
    state.bookmarks.unshift({ title: cur.title || cur.url, url: cur.url });
  }
  setStatus("Добавлено в закладки");
};

document.getElementById("btn-bookmarks").onclick = () => openDrawer("bookmarks");
document.getElementById("btn-history").onclick = () => openDrawer("history");
document.getElementById("btn-passwords").onclick = () => openDrawer("passwords");
document.getElementById("btn-ai").onclick = () => openDrawer("ai");
document.getElementById("drawer-close").onclick = () => els.drawer.classList.add("hidden");

document.getElementById("btn-auth").onclick = async () => {
  const authUrl = invoke ? await invoke("get_auth_url") : "http://127.0.0.1:38471";
  state.tabs[state.active_tab] = { title: "Drimf Auth", url: authUrl };
  syncActiveTab();
};

els.hwBtn.onclick = () => setHwOverlay(els.hwOverlay.classList.contains("hidden"));
els.hwClose.onclick = () => setHwOverlay(false);

bindWindowControls();
loadState();
