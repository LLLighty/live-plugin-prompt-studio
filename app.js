"use strict";

const storageKey = "live-plugin-prompt-studio:v1";
const form = document.querySelector("#design");
const navigation = document.querySelector("#sections");
const output = document.querySelector("#prompt-output");
const saveStatus = document.querySelector("#save-status");
const copyStatus = document.querySelector("#copy-status");
const progress = document.querySelector("#progress");
const presetSelect = document.querySelector("#preset");
const modeButtons = [...document.querySelectorAll("#output-modes button")];
const promptBuilders = { development: buildPrompt, assets: buildAssetPrompt };
const inputs = new Map();
const sectionControls = [];
let outputMode = "development";
let revision = 0;

function restoreDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function showSection(selectedIndex) {
  sectionControls.forEach(({ button, fieldset }, index) => {
    const selected = index === selectedIndex;
    button.setAttribute("aria-pressed", String(selected));
    fieldset.hidden = !selected;
  });
}

function renderForm(saved) {
  sections.forEach((section, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = section.title;
    button.id = `section-button-${index}`;
    button.setAttribute("aria-controls", `section-${index}`);
    button.addEventListener("click", () => showSection(index));
    navigation.append(button);

    const fieldset = document.createElement("fieldset");
    fieldset.id = `section-${index}`;
    fieldset.setAttribute("aria-labelledby", button.id);
    for (const field of section.fields) {
      const wrapper = document.createElement("div");
      wrapper.className = "field";
      const label = document.createElement("label");
      label.htmlFor = field.id;
      label.textContent = field.label;
      if (field.notesOnly) {
        const badge = document.createElement("span");
        badge.className = "note-badge";
        badge.textContent = "仅作策划笔记";
        label.append(" ", badge);
      }

      const hint = document.createElement("p");
      hint.id = `${field.id}-hint`;
      hint.textContent = field.hint;

      const input = document.createElement(field.short ? "input" : "textarea");
      input.id = field.id;
      input.setAttribute("aria-describedby", hint.id);
      input.value = typeof saved[field.id] === "string" ? saved[field.id] : "";
      inputs.set(field.id, input);
      wrapper.append(label, hint, input);
      if (field.notesOnly) {
        const ideas = document.createElement("details");
        ideas.className = "note-ideas";
        const summary = document.createElement("summary");
        summary.textContent = "梳理思路";
        const guidance = document.createElement("p");
        guidance.textContent = field.ideas;
        ideas.append(summary, guidance);
        wrapper.append(ideas);
      }
      fieldset.append(wrapper);
    }
    form.append(fieldset);
    sectionControls.push({ button, fieldset });
  });
  showSection(0);
}

function renderPrompt(draft) {
  revision += 1;
  output.value = promptBuilders[outputMode](draft);
  copyStatus.textContent = outputMode === "assets"
    ? "复制当前素材制作提示词。"
    : "复制当前提示词到 DeepSeek。";
}

function readDraft() {
  return Object.fromEntries([...inputs].map(([id, input]) => [id, input.value]));
}

function update() {
  const draft = readDraft();
  const completed = Object.values(draft).filter(value => value.trim()).length;
  renderPrompt(draft);
  progress.textContent = `已填写 ${completed} / ${fields.length}`;
  try {
    if (completed) {
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } else {
      localStorage.removeItem(storageKey);
    }
    saveStatus.textContent = completed ? "草稿已保存在此浏览器" : "";
  } catch {
    saveStatus.textContent = "此浏览器无法保存草稿";
  }
}

function replaceFields(example) {
  if ([...inputs.values()].some(input => input.value.trim())) {
    const message = example ? "用示例替换当前草稿？" : "清空当前草稿？";
    if (!window.confirm(message)) return;
  }
  for (const field of fields) {
    inputs.get(field.id).value = example?.[field.id] ?? "";
  }
  showSection(0);
  update();
}

async function copyPrompt() {
  const copyRevision = revision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (copyRevision === revision) copyStatus.textContent = "已复制当前提示词。";
  } catch {
    // Some browsers restrict clipboard access for local files.
    if (copyRevision !== revision) return;
    output.focus();
    output.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      // Keep the text selected for manual copying.
    }
    copyStatus.textContent = copied
      ? "已复制当前提示词。"
      : "已选中文字，请按 Ctrl+C 或 ⌘C 复制。";
  }
}

renderForm(restoreDraft());
for (const [id, preset] of Object.entries(presets)) {
  presetSelect.add(new Option(preset.name, id));
}
presetSelect.add(new Option(fields.find(field => field.id === "name").example, "stars"));
for (const button of modeButtons) {
  button.addEventListener("click", () => {
    outputMode = button.dataset.mode;
    for (const option of modeButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    renderPrompt(readDraft());
    output.scrollTop = 0;
  });
}
form.addEventListener("input", update);
form.addEventListener("submit", event => event.preventDefault());
document.querySelector("#sample").addEventListener("click", () => {
  const example = presets[presetSelect.value]
    ?? Object.fromEntries(fields.map(field => [field.id, field.example]));
  replaceFields(example);
});
document.querySelector("#clear").addEventListener("click", () => replaceFields(null));
document.querySelector("#copy").addEventListener("click", copyPrompt);
update();
