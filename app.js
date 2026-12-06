"use strict";

const storageKey = "live-plugin-prompt-studio:v1";
const form = document.querySelector("#design");
const navigation = document.querySelector("#sections");
const output = document.querySelector("#prompt-output");
const saveStatus = document.querySelector("#save-status");
const copyStatus = document.querySelector("#copy-status");
const progress = document.querySelector("#progress");
const inputs = new Map();
const sectionControls = [];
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

      const hint = document.createElement("p");
      hint.id = `${field.id}-hint`;
      hint.textContent = field.hint;

      const input = document.createElement(field.short ? "input" : "textarea");
      input.id = field.id;
      input.setAttribute("aria-describedby", hint.id);
      input.value = typeof saved[field.id] === "string" ? saved[field.id] : "";
      inputs.set(field.id, input);
      wrapper.append(label, hint, input);
      fieldset.append(wrapper);
    }
    form.append(fieldset);
    sectionControls.push({ button, fieldset });
  });
  showSection(0);
}

function update() {
  revision += 1;
  const draft = Object.fromEntries([...inputs].map(([id, input]) => [id, input.value]));
  const completed = Object.values(draft).filter(value => value.trim()).length;
  output.value = buildPrompt(draft);
  progress.textContent = `已填写 ${completed} / ${fields.length}`;
  copyStatus.textContent = "空白字段会在提示词中标为待定。";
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

function replaceFields(useExample) {
  if ([...inputs.values()].some(input => input.value.trim())) {
    const message = useExample ? "用示例替换当前草稿？" : "清空当前草稿？";
    if (!window.confirm(message)) return;
  }
  for (const field of fields) {
    inputs.get(field.id).value = useExample ? field.example : "";
  }
  showSection(0);
  update();
}

async function copyPrompt() {
  const copyRevision = revision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (copyRevision === revision) copyStatus.textContent = "已复制，可粘贴到 DeepSeek。";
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
      ? "已复制，可粘贴到 DeepSeek。"
      : "已选中文字，请按 Ctrl+C 或 ⌘C 复制。";
  }
}

renderForm(restoreDraft());
form.addEventListener("input", update);
form.addEventListener("submit", event => event.preventDefault());
document.querySelector("#sample").addEventListener("click", () => replaceFields(true));
document.querySelector("#clear").addEventListener("click", () => replaceFields(false));
document.querySelector("#copy").addEventListener("click", copyPrompt);
update();
