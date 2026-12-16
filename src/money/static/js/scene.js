const $ = (sel, root = document) => root.querySelector(sel);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const won = (n) => `${n.toLocaleString("ko-KR")}원`;

const hall = $("#hall");
const player = $("#player");
const police = $("#police");
const categories = JSON.parse($("#categories").textContent);

// ---------------- 대화창 ----------------
const dialogueBox = $("#dialogue");
function showLines(lines) {
  return new Promise((resolve) => {
    let i = 0;
    let typing = null;
    const render = () => {
      const { speaker, text } = lines[i];
      $("#dialogue-speaker").textContent = speaker;
      const el = $("#dialogue-text");
      el.textContent = "";
      let n = 0;
      clearInterval(typing);
      typing = setInterval(() => {
        el.textContent = text.slice(0, ++n);
        if (n >= text.length) { clearInterval(typing); typing = null; }
      }, 28);
    };
    const advance = () => {
      if (typing) { // 타이핑 중이면 문장 즉시 완성
        clearInterval(typing); typing = null;
        $("#dialogue-text").textContent = lines[i].text;
        return;
      }
      if (++i < lines.length) return render();
      dialogueBox.hidden = true;
      dialogueBox.removeEventListener("click", advance);
      document.removeEventListener("keydown", onKey);
      resolve();
    };
    const onKey = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); advance(); } };
    dialogueBox.hidden = false;
    dialogueBox.addEventListener("click", advance);
    document.addEventListener("keydown", onKey);
    render();
  });
}

// ---------------- 연출 ----------------
function center(el) {
  const h = hall.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - h.left + r.width / 2, y: r.top - h.top + r.height / 2 };
}

function fly(glyph, kind, from, to, delay = 0) {
  const el = document.createElement("span");
  el.className = `fly ${kind}`;
  el.textContent = glyph;
  hall.appendChild(el);
  const jitter = () => (Math.random() - 0.5) * 60;
  const anim = el.animate(
    [
      { transform: `translate(${from.x + jitter()}px, ${from.y}px) scale(.6)`, opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: `translate(${(from.x + to.x) / 2}px, ${Math.min(from.y, to.y) - 90}px) rotate(180deg)` },
      { transform: `translate(${to.x + jitter() / 2}px, ${to.y}px) scale(1) rotate(360deg)`, opacity: 0.2 },
    ],
    { duration: 900, delay, easing: "ease-in-out", fill: "both" },
  );
  return anim.finished.then(() => el.remove());
}

const GLYPHS = ["₩", "₩", "₩", "0", "1", "$"];
function burst(kind, from, to, amount) {
  const count = Math.min(16, 3 + Math.floor(Math.log10(Math.max(amount, 1)) * 1.8));
  return Promise.all(Array.from({ length: count }, (_, i) => fly(GLYPHS[i % GLYPHS.length], kind, from, to, i * 60)));
}

function laser(target) {
  const gun = player.querySelector(".flash");
  const from = center(gun);
  const to = center(target.querySelector?.(".teller img") ?? target);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const beam = document.createElement("div");
  beam.className = "laser";
  beam.style.left = `${from.x}px`;
  beam.style.top = `${from.y}px`;
  beam.style.transform = `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)`;
  hall.appendChild(beam);
  beam.animate([{ width: "0px", opacity: 1 }, { width: `${len}px`, opacity: 1, offset: 0.4 }, { width: `${len}px`, opacity: 0 }],
    { duration: 260, easing: "ease-out" }).finished.then(() => beam.remove());
}

async function shoot(target) {
  player.classList.remove("shoot");
  void player.offsetWidth; // 애니메이션 재시작
  player.classList.add("shoot");
  laser(target);
  Sound.bang();
  target.classList.add("hit");
  await sleep(320);
  target.classList.remove("hit");
}

async function playDeposit(counterEl, data) {
  Sound.ding();
  const from = { x: hall.clientWidth / 2, y: hall.clientHeight - 40 };
  burst("coin", from, center(counterEl.querySelector(".desk")), data.amount).then(() => Sound.coin());
  counterEl.classList.add("happy");
  await showLines(data.lines);
  counterEl.classList.remove("happy");
}

async function robberyIntro() {
  hall.classList.add("robbery");
  Sound.siren();
  player.classList.remove("leave");
  player.classList.add("enter");
  await sleep(700);
  await shoot(police);
  police.classList.add("down");
  await sleep(450);
}

async function robberyOutro(counterEl, data) {
  if (data) {
    burst("cash", center(counterEl.querySelector(".desk")), center(player), data.amount);
    await showLines(data.lines);
  }
  player.classList.replace("enter", "leave");
  await sleep(700);
  hall.classList.remove("robbery");
  police.classList.remove("down");
  counterEl.classList.remove("down", "rage");
  player.classList.remove("leave");
}

async function playRobbery(counterEl, data) {
  await robberyIntro();
  await shoot(counterEl);
  counterEl.classList.add("down");
  await sleep(300);
  await robberyOutro(counterEl, data);
}

// ---------------- 적금 금고지기 결투: 10발을 맞혀야 털린다 ----------------
const GUARD_HP = 10;
const GUARD_TAUNTS = [
  "…간지럽군.", "그게 다냐?", "모기가 물었나?", "(근육에 튕겨 나간다)", "만기까지는 못 지나간다.",
  "크흠… 조금 따끔하군.", "적금은… 내가 지킨다…!", "헉… 헉… 아직이다…", "그만둬…! 이자가… 날아간다…!", "크아아아악!!!",
];
const fightBox = $("#fight");
const hpBar = $("#hp-bar");
const bubbleEl = $("#guard-bubble");
let fightShoot = null; // 결투 중이면 쏘기 함수

function say(text, ms = 1400) {
  if (!bubbleEl) return;
  bubbleEl.textContent = text;
  bubbleEl.hidden = false;
  clearTimeout(say.t);
  say.t = setTimeout(() => { bubbleEl.hidden = true; }, ms);
}

function renderHp(hits) {
  hpBar.replaceChildren(...Array.from({ length: GUARD_HP }, (_, i) => {
    const seg = document.createElement("i");
    if (i >= GUARD_HP - hits) seg.className = "gone";
    return seg;
  }));
  $("#hp-count").textContent = `${hits} / ${GUARD_HP}`;
}

async function playVaultFight(counterEl) {
  await robberyIntro();
  const img = counterEl.querySelector(".teller img");
  let hits = 0;
  let locked = false;
  renderHp(0);
  fightBox.hidden = false;
  say("멈춰라. 만기 전엔 아무도 못 지나간다.", 2200);

  return new Promise((resolve) => {
    const end = (won) => {
      fightShoot = null;
      fightBox.hidden = true;
      document.removeEventListener("keydown", onKey);
      $("#fight-shoot").removeEventListener("click", onShoot);
      $("#fight-giveup").removeEventListener("click", onGiveUp);
      resolve(won);
    };
    const onShoot = async () => {
      if (locked) return;
      locked = true;
      player.classList.remove("shoot");
      void player.offsetWidth;
      player.classList.add("shoot");
      laser(counterEl);
      Sound.bang();
      img.classList.remove("tank");
      void img.offsetWidth;
      img.classList.add("tank");
      hits += 1;
      renderHp(hits);
      say(GUARD_TAUNTS[hits - 1]);
      if (hits >= GUARD_HP - 3) counterEl.classList.add("rage");
      await sleep(260);
      locked = false;
      if (hits >= GUARD_HP) {
        end(true);
        counterEl.classList.add("down");
        await sleep(700);
      }
    };
    const onGiveUp = async () => {
      end(false);
      say("현명한 선택이다. 적금은 만기까지.", 1800);
      await sleep(1400);
      await robberyOutro(counterEl, null);
    };
    const onKey = (e) => { if (e.code === "Space") { e.preventDefault(); onShoot(); } };
    fightShoot = onShoot;
    document.addEventListener("keydown", onKey);
    $("#fight-shoot").addEventListener("click", onShoot);
    $("#fight-giveup").addEventListener("click", onGiveUp);
  });
}

// ---------------- 인테리어 ----------------
const INTERIOR_LABEL = { high: "고급", mid: "중급", low: "하급" };
function setInterior(tier) {
  if (!tier || hall.dataset.interior === tier) return;
  hall.classList.remove("interior-high", "interior-mid", "interior-low");
  hall.classList.add(`interior-${tier}`);
  hall.dataset.interior = tier;
  $("#interior-badge").textContent = `${INTERIOR_LABEL[tier]} 인테리어`;
}

// ---------------- 입금/털기 모달 ----------------
const txDialog = $("#tx-dialog");
const txForm = $("#tx-form");
let current = null; // 선택된 창구 요소
let busy = false;

function currentMode() { return txForm.mode.value; }

function syncMode() {
  const mode = currentMode();
  txForm.classList.toggle("robbery", mode === "robbery");
  $("#tx-submit").textContent = mode === "deposit" ? "입금하기" : "털기 🔫";
  $("#tx-warn").hidden = !(mode === "robbery" && current?.dataset.key === "installment");
  const select = txForm.category;
  select.replaceChildren(...categories[mode].map((c) => new Option(c, c)));
}

txForm.querySelectorAll("input[name=mode]").forEach((r) => r.addEventListener("change", syncMode));

document.querySelectorAll(".counter .teller").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (fightShoot && btn.closest(".counter").dataset.key === "installment") return fightShoot();
    if (busy) return;
    current = btn.closest(".counter");
    $("#tx-title").textContent = `${current.dataset.name} · ${current.dataset.teller} 은행원`;
    $("#tx-error").textContent = "";
    $("#ocr-status").textContent = "";
    txForm.amount.value = "";
    txForm.item.value = "";
    syncMode();
    txDialog.showModal();
  });
});
$("#tx-cancel").addEventListener("click", () => txDialog.close());

function errorMessage(body) {
  if (typeof body?.detail === "string") return body.detail;
  if (Array.isArray(body?.detail)) {
    const field = body.detail[0]?.loc?.at(-1);
    if (field === "amount") return "금액을 확인해주세요. (1원 이상)";
    if (field === "occurred_on") return "날짜를 확인해주세요.";
    if (field === "item") return "항목은 50자까지 쓸 수 있어요.";
  }
  return "처리하지 못했어요. 다시 시도해주세요.";
}

async function postTx(key, mode, payload) {
  const res = await fetch(`/api/counters/${key}/${mode}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  return res.ok ? { data } : { error: errorMessage(data) };
}

function applyResult(counterEl, data) {
  const bal = counterEl.querySelector("[data-balance]");
  bal.textContent = won(data.balance);
  bal.classList.toggle("minus", data.balance < 0);
  $("#month-deposited").textContent = won(data.month_deposited);
  $("#month-robbed").textContent = won(data.month_robbed);
  setInterior(data.interior);
}

txForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const mode = currentMode();
  const counterEl = current;
  const payload = {
    amount: Number(txForm.amount.value),
    category: txForm.category.value,
    item: txForm.item.value,
    occurred_on: txForm.occurred_on.value || null,
  };
  if (!(payload.amount > 0)) { $("#tx-error").textContent = "금액을 확인해주세요. (1원 이상)"; return; }

  // 적금: 먼저 금고지기를 쓰러뜨려야 기록된다. 포기하면 아무것도 기록하지 않는다.
  if (mode === "robbery" && counterEl.dataset.key === "installment") {
    txDialog.close();
    busy = true;
    try {
      if (!(await playVaultFight(counterEl))) return;
      const { data, error } = await postTx(counterEl.dataset.key, mode, payload);
      if (error) { alert(error); await robberyOutro(counterEl, null); return; }
      await robberyOutro(counterEl, data);
      applyResult(counterEl, data);
    } finally {
      busy = false;
    }
    return;
  }

  const { data, error } = await postTx(counterEl.dataset.key, mode, payload);
  if (error) { $("#tx-error").textContent = error; return; }
  txDialog.close();
  busy = true;
  try {
    if (mode === "deposit") await playDeposit(counterEl, data);
    else await playRobbery(counterEl, data);
  } finally {
    busy = false;
  }
  applyResult(counterEl, data);
});

// ---------------- 은행 이름 ----------------
const renameDialog = $("#rename-dialog");
const renameForm = $("#rename-form");
$("#rename-btn").addEventListener("click", () => { $("#rename-error").textContent = ""; renameDialog.showModal(); });
$("#rename-cancel").addEventListener("click", () => renameDialog.close());
renameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/owner", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: renameForm.name.value }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) { $("#rename-error").textContent = "이름은 1~20자로 입력해주세요."; return; }
  document.querySelectorAll("#owner-name, .owner-name-sign").forEach((el) => { el.textContent = data.owner_name; });
  document.title = `${data.owner_name} 은행`;
  renameDialog.close();
});

// ---------------- 영수증 OCR ----------------
const receiptInput = $("#receipt-input");
const ocrStatus = $("#ocr-status");
receiptInput.addEventListener("change", async () => {
  const file = receiptInput.files[0];
  receiptInput.value = "";
  if (!file) return;
  const box = receiptInput.closest(".ocr");
  box.classList.add("busy");
  ocrStatus.className = "ocr-status";
  ocrStatus.textContent = "영수증 읽는 중… (처음엔 몇 초 걸려요)";
  try {
    const res = await fetch("/api/ocr/receipt", {
      method: "POST",
      headers: { "Content-Type": file.type || "image/jpeg" },
      body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.detail || "사진을 읽지 못했어요.");

    // 영수증 = 쓴 돈 → 털기 모드로
    txForm.querySelector("input[value=robbery]").checked = true;
    syncMode();
    const filled = [];
    if (data.amount) { txForm.amount.value = data.amount; filled.push("금액"); }
    if (data.item) { txForm.item.value = data.item.slice(0, 50); filled.push("항목"); }
    if (data.occurred_on) { txForm.occurred_on.value = data.occurred_on; filled.push("날짜"); }
    if (categories.robbery.includes(data.category)) txForm.category.value = data.category;
    if (filled.length) {
      ocrStatus.className = "ocr-status ok";
      ocrStatus.textContent = `${filled.join("·")}을 채웠어요. 맞는지 확인해주세요.`;
    } else {
      ocrStatus.className = "ocr-status fail";
      ocrStatus.textContent = "글자를 찾지 못했어요. 직접 입력해주세요.";
    }
  } catch (err) {
    ocrStatus.className = "ocr-status fail";
    ocrStatus.textContent = err.message;
  } finally {
    box.classList.remove("busy");
  }
});

// ---------------- 코스피 → 투자 창구 가면 ----------------
// 오르면 빨간 웃는 가면, 내리면 파란 우는 가면. 보합/조회 실패면 번갈아 쓰기.
const investImg = document.querySelector('.counter[data-key=investment] .teller img');
const ticker = $("#kospi-ticker");
const MASK_SRC = {
  up: "/static/img/tellers/investment-up.svg",
  down: "/static/img/tellers/investment-down.svg",
  flat: "/static/img/tellers/investment.svg",
};

async function updateKospi() {
  if (!investImg) return;
  let q = null;
  try {
    const res = await fetch("/api/market/kospi");
    q = await res.json();
  } catch { /* 오프라인 */ }
  const dir = q?.available ? q.direction : "flat";
  const src = MASK_SRC[dir] ?? MASK_SRC.flat;
  if (!investImg.src.endsWith(src)) {
    investImg.classList.remove("flip");
    void investImg.offsetWidth;
    investImg.classList.add("flip");
    setTimeout(() => { investImg.src = src; }, 170);
  }
  if (q?.available) {
    const arrow = { up: "▲", down: "▼", flat: "-" }[dir];
    const sign = q.change > 0 ? "+" : "";
    const closed = q.market_status === "OPEN" ? "" : " (장 마감)";
    ticker.innerHTML = `코스피 ${q.price.toLocaleString("ko-KR", { minimumFractionDigits: 2 })} `
      + `<span class="${dir}">${arrow} ${sign}${q.change_pct.toFixed(2)}%</span>${closed}`;
    ticker.hidden = false;
  } else {
    ticker.hidden = true;
  }
}
updateKospi();
setInterval(updateKospi, 30_000);
