"use strict";

const storageKey = "live-plugin-prompt-studio:v1";
const form = document.querySelector("#design");
const navigation = document.querySelector("#sections");
const output = document.querySelector("#prompt-output");
const saveStatus = document.querySelector("#save-status");
const copyStatus = document.querySelector("#copy-status");
const progress = document.querySelector("#progress");
const presetSelect = document.querySelector("#preset");
const configPanel = document.querySelector("#configuration");
const optionsContainer = document.querySelector("#setting-options");
const settingName = document.querySelector("#setting-name");
const settingStatus = document.querySelector("#setting-status");
const modeButtons = [...document.querySelectorAll("#output-modes button")];
const promptBuilders = { development: buildPrompt, assets: buildAssetPrompt };
const inputs = new Map();
const sectionControls = [];
let outputMode = "development";
let revision = 0;
let config;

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

function addSection(title, fieldset) {
  const index = sectionControls.length;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = title;
  button.id = `section-button-${index}`;
  button.setAttribute("aria-controls", fieldset.id);
  button.addEventListener("click", () => showSection(index));
  navigation.append(button);
  fieldset.setAttribute("aria-labelledby", button.id);
  sectionControls.push({ button, fieldset });
  return button;
}

function renderForm(saved) {
  sections.forEach((section, index) => {
    const fieldset = document.createElement("fieldset");
    fieldset.id = `section-${index}`;
    addSection(section.title, fieldset);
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
    form.insertBefore(fieldset, configPanel);
  });
  addSection("可配置项", configPanel);
  showSection(0);
}

function normalizeConfig(saved) {
  const preset = Object.hasOwn(presetSettings, saved?.preset) ? saved.preset : "";
  const predefined = Object.values(settingsFor(preset)).flat();
  const custom = Array.isArray(saved?.custom)
    ? [...new Set(saved.custom.filter(name => typeof name === "string"
        && name.trim() && name.length <= 80 && !/[\r\n]/.test(name) && !predefined.includes(name)))]
    : [];
  const validOptions = new Set([...predefined, ...custom]);
  const enabled = Array.isArray(saved?.enabled)
    ? [...new Set(saved.enabled.filter(name => validOptions.has(name)))]
    : [];
  return { preset, custom, enabled };
}

function renderSettings() {
  const groups = settingsFor(config.preset);
  if (config.custom.length) groups["自定义"] = config.custom;
  optionsContainer.replaceChildren();
  for (const [heading, names] of Object.entries(groups)) {
    const group = document.createElement("fieldset");
    group.className = "setting-group";
    const legend = document.createElement("legend");
    legend.textContent = heading;
    group.append(legend);
    for (const name of names) {
      const label = document.createElement("label");
      label.className = "setting-option";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.setAttribute("role", "switch");
      toggle.checked = config.enabled.includes(name);
      toggle.addEventListener("input", () => {
        config.enabled = toggle.checked
          ? [...config.enabled, name]
          : config.enabled.filter(option => option !== name);
      });
      label.append(toggle, name);
      group.append(label);
      if (heading === "自定义") {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-setting";
        remove.textContent = "移除";
        remove.setAttribute("aria-label", `移除配置项 ${name}`);
        remove.addEventListener("click", () => {
          config.custom = config.custom.filter(option => option !== name);
          config.enabled = config.enabled.filter(option => option !== name);
          settingStatus.textContent = `已移除「${name}」。`;
          renderSettings();
          settingName.focus();
          update();
        });
        const row = document.createElement("div");
        row.className = "custom-option-row";
        label.replaceWith(row);
        row.append(label, remove);
      }
    }
    optionsContainer.append(group);
  }
}

function addCustomSetting() {
  const name = settingName.value.trim();
  if (!name) {
    settingStatus.textContent = "请填写配置项名称。";
    settingName.focus();
    return;
  }
  const options = Object.values(settingsFor(config.preset)).flat();
  if (options.includes(name) || config.custom.includes(name)) {
    settingStatus.textContent = "已有同名配置项。";
    settingName.focus();
    return;
  }
  config.custom.push(name);
  config.enabled.push(name);
  settingName.value = "";
  settingStatus.textContent = `已添加并开启「${name}」。`;
  renderSettings();
  settingName.focus();
  update();
}

function renderPrompt(draft) {
  revision += 1;
  output.value = promptBuilders[outputMode](draft);
  copyStatus.textContent = outputMode === "assets"
    ? "复制当前素材制作提示词。"
    : "复制当前提示词到 DeepSeek。";
}

function readDraft() {
  const draft = Object.fromEntries([...inputs].map(([id, input]) => [id, input.value]));
  return { ...draft, config };
}

function update() {
  const draft = readDraft();
  const completed = fields.filter(({ id }) => draft[id].trim()).length;
  const hasDraft = completed > 0 || config.preset || config.custom.length || config.enabled.length;
  renderPrompt(draft);
  progress.textContent = `已填写 ${completed} / ${fields.length}`;
  const configButton = sectionControls.at(-1).button;
  configButton.textContent = config.enabled.length ? `可配置项（${config.enabled.length}）` : "可配置项";
  try {
    if (hasDraft) {
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } else {
      localStorage.removeItem(storageKey);
    }
    saveStatus.textContent = hasDraft ? "草稿已保存在此浏览器" : "";
  } catch {
    saveStatus.textContent = "此浏览器无法保存草稿";
  }
}

function replaceFields(example, preset = "") {
  if ([...inputs.values()].some(input => input.value.trim()) || config.custom.length || config.enabled.length) {
    const message = example ? "用示例替换当前草稿？" : "清空当前草稿？";
    if (!window.confirm(message)) return;
  }
  for (const field of fields) {
    inputs.get(field.id).value = example?.[field.id] ?? "";
  }
  config = normalizeConfig({ preset });
  settingName.value = "";
  settingStatus.textContent = "";
  renderSettings();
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

const savedDraft = restoreDraft();
const previousPreset = Object.keys(presets).find(id => presets[id].name === savedDraft.name);
config = normalizeConfig(savedDraft.config ?? { preset: previousPreset });
renderForm(savedDraft);
renderSettings();
for (const [id, preset] of Object.entries(presets)) {
  presetSelect.add(new Option(preset.name, id));
}
presetSelect.add(new Option(fields.find(field => field.id === "name").example, "stars"));
if (config.preset) presetSelect.value = config.preset;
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
document.querySelector("#add-setting").addEventListener("click", addCustomSetting);
settingName.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  addCustomSetting();
});
document.querySelector("#sample").addEventListener("click", () => {
  const example = presets[presetSelect.value]
    ?? Object.fromEntries(fields.map(field => [field.id, field.example]));
  replaceFields(example, presetSelect.value);
});
document.querySelector("#clear").addEventListener("click", () => replaceFields(null));
document.querySelector("#copy").addEventListener("click", copyPrompt);
update();
