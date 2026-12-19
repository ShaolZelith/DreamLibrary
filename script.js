const SUPABASE_URL = "https://itbmwxnqeajiequjdezh.supabase.co";
const SUPABASE_KEY = "sb_publishable_wyI9gQlY6JxcZ6EskKxCCQ_Of9BZBZF";
const EDIT_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/dream-library-edit`;
const DEFAULT_COVER_IMAGE = "./assets/default-book-cover.png";
const RICH_TEXT_PREFIX = "dream-library-rich-text:v1\n";
const WELCOME_PROVERB_STORAGE_KEY = "dream-library-welcome-proverb:v1";
const WELCOME_PROVERBS = [
  "Quand le vent souffle fort, la valise danse et le kebab s’incline.",
  "Si le cornichon connaît la route, c’est que le GPS a mangé la carte.",
  "Quand la lune est pleine, le grille-pain devient maire du village.",
  "Qui pèle une banane dans le noir finit par saluer un meuble.",
  "Lorsque le pigeon éternue, trois chaussettes changent de continent.",
  "Si le fromage tombe à gauche, c’est que la droite a pris sa journée.",
  "Quand le lama médite, la brouette remet sa vie en question.",
  "Un kebab sans sauce est comme un lundi sans chaise : parfaitement suspect.",
  "Qui parle aux patates récolte le silence des courgettes.",
  "Quand le plafond est bas, les girafes pensent en italique.",
  "Si la fourchette hésite, c’est que la soupe a menti.",
  "Le sage ne court jamais après un yaourt qui connaît le karaté.",
  "Quand trois escargots font la course, le dernier arrive hier.",
  "Si le canard porte une cravate, méfie-toi des imprimantes.",
  "Le vent tourne, la chaise grince et le saucisson vote blanc.",
  "Quand le kebab s’incline, même les frites gardent le silence.",
  "Qui cherche midi à quatorze heures finit par commander une pizza.",
  "Si le parapluie ouvre la bouche, ne confie jamais tes secrets au grille-pain.",
  "La sagesse vient avec l’âge, mais le brocoli reste un suspect.",
  "Quand le destin frappe à la porte, vérifie d’abord si c’est le livreur."
];
const RICH_TEXT_TAGS = new Set([
  "b", "strong", "i", "em", "u", "s", "strike", "br", "p", "ul", "ol", "li"
]);
const RICH_TEXT_REMOVED_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "math", "template"
]);
const RICH_TEXT_COMMANDS = new Set([
  "bold", "italic", "underline", "strikeThrough",
  "insertUnorderedList", "insertOrderedList", "lineBreak", "undo", "redo"
]);
const DETAIL_VALUE_LABELS = {
  status: {
    planned: "Prévue",
    in_progress: "En cours",
    completed: "Terminée",
    abandoned: "Abandonnée"
  },
  ownership_status: {
    owned: "Possédé",
    borrowed: "Emprunté",
    loaned: "Prêté",
    wanted: "Souhaité",
    digital: "Numérique"
  },
  note_type: {
    quote: "Citation",
    reflection: "Réflexion",
    summary: "Résumé",
    highlight: "Passage important"
  },
  relation_type: {
    same_subject: "Même sujet",
    complements: "Complète",
    contradicts: "Contredit",
    criticizes: "Critique",
    alternative_view: "Point de vue alternatif"
  },
  direction: {
    outgoing: "Cette œuvre est la source",
    incoming: "Cette œuvre est la cible",
    both: "Dans les deux sens"
  },
  category: {
    genre: "Genre",
    theme: "Thème",
    place: "Lieu",
    period: "Période"
  }
};

const $ = (id) => document.getElementById(id);

function setTheme(theme) {
  const activeTheme = theme === "dark" ? "dark" : "light";
  const label = activeTheme === "dark" ? "Activer le mode clair" : "Activer le mode sombre";
  document.documentElement.dataset.theme = activeTheme;
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(activeTheme === "dark"));
    button.title = label;
  });
}

function toggleTheme() {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

setTheme("light");

function chooseWelcomeProverb() {
  let storedIndex;
  try {
    storedIndex = window.sessionStorage.getItem(WELCOME_PROVERB_STORAGE_KEY);
  } catch (error) {
    console.warn("Session storage is unavailable; using an in-memory welcome proverb.", error);
    return WELCOME_PROVERBS[Math.floor(Math.random() * WELCOME_PROVERBS.length)];
  }

  if (storedIndex !== null) {
    const index = Number(storedIndex);
    if (Number.isInteger(index) && index >= 0 && index < WELCOME_PROVERBS.length) {
      return WELCOME_PROVERBS[index];
    }
  }

  const index = Math.floor(Math.random() * WELCOME_PROVERBS.length);
  try {
    window.sessionStorage.setItem(WELCOME_PROVERB_STORAGE_KEY, String(index));
  } catch (error) {
    console.warn("Could not save the welcome proverb for this session.", error);
  }
  return WELCOME_PROVERBS[index];
}

$("welcomeProverb").textContent = chooseWelcomeProverb();

let works = [];
let selectedWorkId = "";
let availableAuthors = [];
let selectedAuthors = [];
let authorSuggestions = [];
let selectedAuthorSuggestion = null;
let authorListRequestId = 0;
let activeAuthorSuggestionIndex = -1;
let availableTags = [];
let selectedTags = [];
let selectedFilterTagIds = new Set();
let tagFilterMode = "or";
let tagsEdited = false;
let availableLocations = [];
let relatedEditor = {
  editions: [],
  copies: [],
  reading_sessions: [],
  notes: [],
  relations: []
};
let accessPassword = "";
let accessLevel = "";
let modeSwitchTarget = "";

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function sanitizeRichText(value) {
  const parsed = new DOMParser().parseFromString(String(value ?? ""), "text/html");
  const sanitizeNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHTML(node.nodeValue || "").replace(/\r\n?|\n/g, "<br>");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const tag = node.tagName.toLowerCase();
    if (RICH_TEXT_REMOVED_TAGS.has(tag)) return "";
    const children = [...node.childNodes].map(sanitizeNode).join("");
    if (tag === "div") return `<p>${children}</p>`;
    if (tag === "br") return "<br>";
    return RICH_TEXT_TAGS.has(tag) ? `<${tag}>${children}</${tag}>` : children;
  };
  return [...parsed.body.childNodes].map(sanitizeNode).join("");
}

function storedRichTextHTML(value) {
  if (typeof value !== "string") return "";
  if (!value.startsWith(RICH_TEXT_PREFIX)) {
    return escapeHTML(value).replace(/\r\n?|\n/g, "<br>");
  }
  return sanitizeRichText(value.slice(RICH_TEXT_PREFIX.length));
}

function serializeRichText(value) {
  const html = sanitizeRichText(value);
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent || "";
  return text.trim() ? `${RICH_TEXT_PREFIX}${html}` : null;
}

function richTextMarkup(label, field, value, options = {}) {
  const id = options.id ? ` id="${escapeHTML(options.id)}"` : "";
  const required = options.required ? " data-required-rich-text=\"true\"" : "";
  const buttons = [
    ["bold", "G", "Gras"],
    ["italic", "I", "Italique"],
    ["underline", "S", "Souligné"],
    ["strikeThrough", "B", "Barré"],
    ["lineBreak", "↵", "Saut de ligne"],
    ["insertUnorderedList", "•", "Liste à puces"],
    ["insertOrderedList", "1.", "Liste numérotée"],
    ["undo", "↶", "Annuler"],
    ["redo", "↷", "Rétablir"]
  ].map(([command, text, title]) =>
    `<button type="button" class="rich-text-tool" data-rich-command="${command}" title="${title}" aria-label="${title}">${text}</button>`
  ).join("");

  return `<div class="rich-text-field">
    <label${id ? ` for="${options.id}"` : ""}>${escapeHTML(label)}</label>
    <div class="rich-text-toolbar" role="toolbar" aria-label="Mise en forme : ${escapeHTML(label)}">${buttons}</div>
    <div${id} class="rich-text-input" data-rich-editor data-related-field="${escapeHTML(field)}"
      contenteditable="true" role="textbox" aria-multiline="true"
      aria-label="${escapeHTML(label)}" spellcheck="true"${options.required ? " aria-required=\"true\"" : ""}${required}>${storedRichTextHTML(value)}</div>
  </div>`;
}

function executeRichTextCommand(editor, command) {
  if (!editor || !RICH_TEXT_COMMANDS.has(command)) return;
  editor.focus();
  const selection = window.getSelection();
  if (
    savedRichTextRange &&
    editor.contains(savedRichTextRange.commonAncestorContainer) &&
    selection
  ) {
    selection.removeAllRanges();
    selection.addRange(savedRichTextRange);
  }
  if (command === "lineBreak") document.execCommand("insertHTML", false, "<br>");
  else document.execCommand(command, false);
}

function showStatus(message, isError = false) {
  $("statusMessage").textContent = message;
  $("statusMessage").style.color = isError ? "var(--danger)" : "";
}

function showAuthorStatus(message, isError = false) {
  const status = $("authorStatus");
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? "var(--danger)" : "";
}

function showTagStatus(message, isError = false) {
  const status = $("tagStatus");
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? "var(--danger)" : "";
}

let savedRichTextRange = null;
document.addEventListener("selectionchange", () => {
  const selection = window.getSelection();
  const editor = document.activeElement?.closest?.("[data-rich-editor]");
  if (editor && selection?.rangeCount) {
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      savedRichTextRange = range.cloneRange();
    }
  }
});

function normalizeWork(work) {
  return {
    id: work.id,
    title: work.title || "Sans titre",
    summary: work.summary || "",
    cover_url: work.cover_url || "",
    original_language: work.original_language || "",
    owned_languages: Array.isArray(work.owned_languages)
      ? [...new Set(work.owned_languages
        .filter((language) => typeof language === "string")
        .map((language) => language.trim())
        .filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, "fr"))
      : [],
    original_publication_year: Number.isInteger(work.original_publication_year) &&
      work.original_publication_year >= 1 && work.original_publication_year <= 9999
      ? work.original_publication_year
      : null,
    work_type: work.work_type || "",
    is_priority: Boolean(work.is_priority),
    is_read: typeof work.is_read === "boolean" ? work.is_read : null,
    is_consulted: work.is_consulted === true,
    is_owned: typeof work.is_owned === "boolean" ? work.is_owned : null,
    created_at: work.created_at || null,
    publication_year: Number.isInteger(work.publication_year)
      ? work.publication_year
      : null,
    personal_rating: typeof work.personal_rating === "number"
      ? work.personal_rating
      : null,
    authors: Array.isArray(work.authors) ? work.authors : [],
    tags: Array.isArray(work.tags) ? work.tags : []
  };
}

function getLibraryFilterTags() {
  const tagsById = new Map();
  for (const work of works) {
    for (const tag of work.tags || []) {
      if (
        typeof tag?.id !== "string" ||
        typeof tag.name !== "string" ||
        !tag.name.trim() ||
        tagsById.has(tag.id)
      ) continue;
      const category = typeof tag.category === "string" ? tag.category : "";
      tagsById.set(tag.id, {
        id: tag.id,
        name: tag.name.trim(),
        category,
        categoryLabel: DETAIL_VALUE_LABELS.category[category] || category || "Sans catégorie"
      });
    }
  }

  const tags = [...tagsById.values()];
  const nameCounts = new Map();
  for (const tag of tags) {
    const key = tag.name.toLocaleLowerCase("fr");
    nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
  }
  const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
  return tags.map((tag) => ({
    ...tag,
    duplicateName: nameCounts.get(tag.name.toLocaleLowerCase("fr")) > 1
  })).sort((left, right) =>
    collator.compare(left.name, right.name) ||
    collator.compare(left.categoryLabel, right.categoryLabel) ||
    left.id.localeCompare(right.id)
  );
}

function renderTagFilterOptions() {
  const tags = getLibraryFilterTags();
  const availableIds = new Set(tags.map((tag) => tag.id));
  for (const id of selectedFilterTagIds) {
    if (!availableIds.has(id)) selectedFilterTagIds.delete(id);
  }

  const count = selectedFilterTagIds.size;
  $("tagFilterSelectedCount").textContent =
    `${count} tag${count === 1 ? "" : "s"} sélectionné${count === 1 ? "" : "s"}`;
  $("clearTagFiltersButton").disabled = count === 0;

  const visibleTags = filterSettingsTags(tags, $("tagFilterSearch").value);
  const container = $("tagFilterOptions");
  if (!visibleTags.length) {
    container.innerHTML = tags.length
      ? '<p class="tag-filter-empty">Aucun tag ne correspond à la recherche.</p>'
      : '<p class="tag-filter-empty">Aucun tag associé aux œuvres.</p>';
    return;
  }

  container.innerHTML = visibleTags.map((tag) => {
    const selected = selectedFilterTagIds.has(tag.id);
    const category = tag.duplicateName
      ? `<span class="tag-filter-category">${escapeHTML(tag.categoryLabel)}</span>`
      : "";
    return `
      <button type="button"
        class="tag-filter-chip${selected ? " is-selected" : ""}"
        data-tag-filter-id="${escapeHTML(tag.id)}"
        aria-pressed="${selected}">
        <span>${escapeHTML(tag.name)}</span>${category}
      </button>
    `;
  }).join("");
}

function matchesTagFilter(work, selectedTagIds, mode) {
  if (!selectedTagIds.size) return true;
  const workTagIds = new Set((work.tags || [])
    .map((tag) => tag.id)
    .filter((id) => typeof id === "string"));
  const selectedIds = [...selectedTagIds];

  if (mode === "and") return selectedIds.every((id) => workTagIds.has(id));
  if (mode === "not") return selectedIds.every((id) => !workTagIds.has(id));
  return selectedIds.some((id) => workTagIds.has(id));
}

function selectedBoolean(checkedValue, uncheckedValue) {
  if ($(checkedValue).checked) return true;
  if ($(uncheckedValue).checked) return false;
  return null;
}

function displayName(item) {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";
  return item.name || item.label || item.title || item.tag || "";
}

function isRichTextField(field) {
  return ["summary", "review", "content", "comment", "notes"].includes(field);
}

function renderRichText(value) {
  const html = storedRichTextHTML(value);
  return html ? `<div class="rich-text-content">${html}</div>` : "";
}

function formatDetailValue(field, value) {
  const labels = DETAIL_VALUE_LABELS[field];
  if (!labels) return String(value);
  if (Object.prototype.hasOwnProperty.call(labels, value)) return labels[value];
  const readable = String(value).replace(/[_-]+/g, " ").trim();
  return readable
    ? `${readable.charAt(0).toLocaleUpperCase("fr")}${readable.slice(1)}`
    : "Valeur non renseignée";
}

function coverImageMarkup(work, className, loading = false) {
  const src = work.cover_url || DEFAULT_COVER_IMAGE;
  const defaultClass = work.cover_url ? "" : " is-default-cover";
  return `<img class="${className}${defaultClass}" src="${escapeHTML(src)}" alt="Couverture de ${escapeHTML(work.title)}"${loading ? ' loading="lazy"' : ""}>`;
}

function attachCoverFallbacks(container) {
  container.querySelectorAll("img.book-cover, img.detail-cover").forEach((img) => {
    img.addEventListener("error", () => {
      const defaultCoverUrl = new URL(DEFAULT_COVER_IMAGE, document.baseURI).href;
      if (img.src !== defaultCoverUrl) {
        img.src = DEFAULT_COVER_IMAGE;
        img.classList.add("is-default-cover");
        return;
      }

      const fallback = document.createElement("div");
      fallback.className = img.className;
      fallback.textContent = img.alt.replace("Couverture de ", "");
      img.replaceWith(fallback);
    }, { once: true });
  });
}

function detailFields(record, excluded = []) {
  const hiddenFields = new Set([
    "id", "work_id", "edition_id", "copy_id", "tag_id", "author_id",
    "location_id", "reading_session_id", "source_work_id", "target_work_id",
    "related_work_id", "is_bidirectional", "created_at", "updated_at", ...excluded
  ]);
  const labels = {
    isbn: "ISBN",
    publisher: "Éditeur",
    publication_year: "Année de publication",
    original_language: "Langue originale",
    original_publication_year: "Année de publication originale",
    language: "Langue",
    format: "Format",
    pages: "Nombre de pages",
    status: "Statut",
    ownership_status: "Possession",
    location_name: "Emplacement",
    condition: "État",
    acquired_at: "Date d’acquisition",
    acquisition_date: "Date d’acquisition",
    started_at: "Début",
    start_date: "Début",
    finished_at: "Fin",
    end_date: "Fin",
    rating: "Note",
    review: "Critique",
    comment: "Commentaire",
    content: "Contenu",
    quote: "Citation",
    personal_notes: "Notes personnelles",
    summary: "Résumé",
    passage: "Passage important",
    relation_type: "Type de relation",
    direction: "Direction",
    related_work_title: "Œuvre liée",
    name: "Nom",
    title: "Titre",
    notes: "Notes"
  };
  const rows = Object.entries(record || {}).flatMap(([key, value]) => {
    if (
      hiddenFields.has(key) ||
      key.endsWith("_id") ||
      value === null ||
      value === undefined ||
      value === ""
    ) return [];
    if (typeof value === "object") return [];

    const formattedValue = Object.prototype.hasOwnProperty.call(DETAIL_VALUE_LABELS, key)
      ? formatDetailValue(key, value)
      : typeof value === "boolean"
      ? value ? "Oui" : "Non"
      : String(value);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(formattedValue)) {
      return [];
    }
    const label = labels[key] || key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (character) => character.toLocaleUpperCase("fr"));
    return [[label, formattedValue, isRichTextField(key) ? value : null]];
  });

  if (!rows.length) return "";
  return `<dl class="detail-fields">${rows.map(([label, value, richValue]) => `
    <div><dt>${escapeHTML(label)}</dt><dd>${richValue === null ? escapeHTML(value) : renderRichText(richValue)}</dd></div>
  `).join("")}</dl>`;
}

function buildEditRequestBody(action, password, payload, id, extra = {}) {
  return {
    password,
    action,
    ...(id ? { id } : {}),
    ...(payload ? (action.startsWith("works_") ? { work: payload } : { book: payload }) : {}),
    ...extra
  };
}

function editRequestErrorMessage(action, status, result, responseText) {
  const message = typeof result.error === "string"
    ? result.error
    : typeof result.message === "string"
    ? result.message
    : `Erreur serveur (${status})`;
  if (action === "tags_delete" && message === "Action inconnue") {
    return `La fonction Edge déployée ne reconnaît pas l’action tags_delete. ` +
      `Déploie la version locale de dream-library-edit pour activer la suppression ` +
      `(HTTP ${status}).`;
  }
  const detailParts = [
    typeof result.details === "string" ? result.details : "",
    typeof result.code === "string" ? `code ${result.code}` : "",
    typeof result.hint === "string" ? `indice : ${result.hint}` : "",
  ].filter(Boolean);
  const rawBody = responseText.trim();
  const detail = detailParts.length
    ? detailParts.join(" — ")
    : rawBody && message === `Erreur serveur (${status})`
    ? rawBody
    : "";
  return `${action} : ${message} (HTTP ${status})${detail ? ` — ${detail}` : ""}`;
}

async function editRequest(action, password = accessPassword, payload, id, extra = {}) {
  let response;
  try {
    response = await fetch(EDIT_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY
      },
      body: JSON.stringify(buildEditRequestBody(action, password, payload, id, extra))
    });
  } catch (error) {
    throw new Error(`Échec réseau pour l’action ${action} : ${error.message}`);
  }

  const responseText = await response.text();
  let result = {};
  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      const bodyPreview = responseText.trim().slice(0, 1000);
      throw new Error(
        `Réponse non JSON pour l’action ${action} (HTTP ${response.status})` +
        `${bodyPreview ? ` : ${bodyPreview}` : "."}`
      );
    }
  }

  if (!response.ok) {
    throw new Error(editRequestErrorMessage(action, response.status, result, responseText));
  }

  return result;
}

async function loadWorks() {
  showStatus("Chargement de la bibliothèque…");

  try {
    const result = await editRequest("works_list");
    if (!Array.isArray(result.works)) {
      throw new Error("Réponse invalide : la liste des œuvres est absente.");
    }
    works = result.works.map(normalizeWork);
    updateWorkTypeFilter();
    renderTagFilterOptions();
    renderWorks();
    showStatus(works.length ? "" : "La bibliothèque est vide. Ajoute ta première œuvre !");
    return true;
  } catch (error) {
    showStatus(error.message || "Impossible de charger les œuvres.", true);
    console.error(error);
    return false;
  }
}

function normalizeAuthorName(name) {
  return name.trim().toLocaleLowerCase("fr");
}

async function loadAuthors() {
  const requestId = ++authorListRequestId;
  const password = accessPassword;
  let result;
  try {
    result = await editRequest("authors_list");
  } catch (error) {
    if (
      requestId !== authorListRequestId ||
      password !== accessPassword ||
      accessLevel !== "edit"
    ) return;
    throw error;
  }
  if (!Array.isArray(result.authors)) {
    throw new Error("Réponse invalide : la liste des auteurs est absente.");
  }
  if (
    requestId !== authorListRequestId ||
    password !== accessPassword ||
    accessLevel !== "edit"
  ) return;

  availableAuthors = result.authors.filter((author) =>
    author &&
    typeof author.id === "string" &&
    typeof author.name === "string"
  );
  showAuthorStatus("");
  updateAuthorSuggestions($("authorName")?.value || "");
}

async function loadTags() {
  const result = await editRequest("tags_list");
  if (!Array.isArray(result.tags)) {
    throw new Error("Réponse invalide : la liste des tags est absente.");
  }
  const workCounts = getTagWorkCounts(works);
  availableTags = result.tags.map((tag) => ({
    ...tag,
    work_count: Number.isInteger(tag.work_count) && tag.work_count >= 0
      ? tag.work_count
      : workCounts.get(tag.id) || 0,
  }));
}

function getTagWorkCounts(items) {
  const counts = new Map();
  items.forEach((work) => {
    const tagIds = new Set((work.tags || []).map((tag) => tag.id).filter(Boolean));
    tagIds.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  });
  return counts;
}

function filterSettingsTags(tags, query) {
  const normalizedQuery = query.trim().toLocaleLowerCase("fr");
  if (!normalizedQuery) return tags;
  return tags.filter((tag) => {
    const category = DETAIL_VALUE_LABELS.category[tag.category] || tag.category;
    return `${tag.name} ${tag.category} ${category}`
      .toLocaleLowerCase("fr")
      .includes(normalizedQuery);
  });
}

function renderSettingsTags() {
  const container = $("settingsTagList");
  if (!availableTags.length) {
    container.innerHTML = '<p class="empty-state">Aucun tag enregistré.</p>';
    return;
  }

  const tags = filterSettingsTags(availableTags, $("tagSettingsSearch").value);
  if (!tags.length) {
    container.innerHTML = '<p class="empty-state">Aucun tag ne correspond à la recherche.</p>';
    return;
  }

  container.innerHTML = tags.map((tag) => {
    const category = DETAIL_VALUE_LABELS.category[tag.category] || tag.category;
    const countLabel = `${tag.work_count} livre${tag.work_count > 1 ? "s" : ""} associé${tag.work_count > 1 ? "s" : ""}`;
    return `
      <article class="settings-tag">
        <div class="settings-tag-details">
          <strong>${escapeHTML(tag.name)}</strong>
          <span class="settings-tag-meta">${escapeHTML(category)} · ${countLabel}</span>
        </div>
        <form class="settings-tag-form" data-rename-tag="${escapeHTML(tag.id)}">
          <input name="tagName" value="${escapeHTML(tag.name)}" aria-label="Nouveau nom pour ${escapeHTML(tag.name)}" required>
          <div class="settings-tag-actions">
            <button type="submit" class="secondary-button">Renommer</button>
            <button type="button" class="settings-tag-delete" data-delete-tag="${escapeHTML(tag.id)}">Supprimer</button>
          </div>
        </form>
      </article>
    `;
  }).join("");
}

function showTagSettingsStatus(message, isError = false) {
  const status = $("tagSettingsStatus");
  status.textContent = message;
  status.style.color = isError ? "var(--danger)" : "";
}

async function refreshTagSettings(refreshSelectedWork = false) {
  const tagsLoaded = loadTags();
  const worksLoaded = await loadWorks();
  await tagsLoaded;
  renderSettingsTags();
  if (worksLoaded && refreshSelectedWork && selectedWorkId) {
    return Boolean(await openWorkDetails(selectedWorkId));
  }
  return worksLoaded;
}

async function openSettings() {
  if (accessLevel !== "edit") return;
  if ($("workForm") && !confirm("Abandonner les modifications non enregistrées ?")) return;
  if ($("workForm")) closeWorkDetails();

  if ($("settingsPage").classList.contains("hidden")) {
    $("tagSettingsSection").open = false;
  }
  $("libraryPage").classList.add("hidden");
  $("settingsPage").classList.remove("hidden");
  showTagSettingsStatus("Chargement des tags…");
  try {
    const worksLoaded = await refreshTagSettings();
    showTagSettingsStatus(worksLoaded
      ? ""
      : "Les tags sont chargés, mais la bibliothèque n’a pas pu être actualisée.");
  } catch (error) {
    showTagSettingsStatus(error.message || "Impossible de charger les tags.", true);
    console.error("Loading tag settings failed", error);
  }
}

function openLibrary() {
  $("settingsPage").classList.add("hidden");
  $("libraryPage").classList.remove("hidden");
  renderWorks();
}

function renderSelectedAuthors() {
  const container = $("selectedAuthors");
  if (!container) return;
  if (!selectedAuthors.length) {
    container.textContent = "Aucun auteur associé pour le moment.";
    return;
  }

  container.innerHTML = selectedAuthors.map((author, index) => `
    <div class="selected-author">
      <strong>${escapeHTML(author.name)}</strong>
      <button type="button" data-remove-author="${index}">Retirer</button>
    </div>
  `).join("");

  container.querySelectorAll("[data-remove-author]").forEach((button) => {
    button.addEventListener("click", () => {
      if (accessLevel !== "edit") return;
      selectedAuthors.splice(Number(button.dataset.removeAuthor), 1);
      selectedAuthors = selectedAuthors.map((author, index) => ({
        ...author,
        position: index + 1
      }));
      renderSelectedAuthors();
    });
  });
}

function closeAuthorSuggestions() {
  const input = $("authorName");
  const list = $("authorSuggestions");
  if (!input || !list) return;
  authorSuggestions = [];
  activeAuthorSuggestionIndex = -1;
  list.replaceChildren();
  list.classList.add("hidden");
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}

function updateAuthorSuggestions(value) {
  const input = $("authorName");
  const list = $("authorSuggestions");
  if (!input || !list) return;

  const query = normalizeAuthorName(value);
  const selectedIds = new Set(selectedAuthors.flatMap((author) =>
    typeof author.id === "string" ? [author.id] : []
  ));
  const selectedNames = new Set(selectedAuthors.map((author) =>
    normalizeAuthorName(author.name)
  ));
  const seenNames = new Set();
  authorSuggestions = query.length >= 2
    ? availableAuthors.filter((author) => {
      const normalizedName = normalizeAuthorName(author.name);
      if (
        !normalizedName.includes(query) ||
        selectedIds.has(author.id) ||
        selectedNames.has(normalizedName) ||
        seenNames.has(normalizedName)
      ) return false;
      seenNames.add(normalizedName);
      return true;
    }).slice(0, 8)
    : [];

  activeAuthorSuggestionIndex = -1;
  list.replaceChildren(...authorSuggestions.map((author, index) => {
    const option = document.createElement("li");
    option.id = `author-suggestion-${index}`;
    option.dataset.authorSuggestion = author.id;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.textContent = author.name;
    return option;
  }));
  const isOpen = authorSuggestions.length > 0;
  list.classList.toggle("hidden", !isOpen);
  input.setAttribute("aria-expanded", String(isOpen));
  input.removeAttribute("aria-activedescendant");
}

function setActiveAuthorSuggestion(index) {
  if (!authorSuggestions.length) return;
  activeAuthorSuggestionIndex = (
    index + authorSuggestions.length
  ) % authorSuggestions.length;
  const options = $("authorSuggestions").querySelectorAll('[role="option"]');
  options.forEach((option, optionIndex) => {
    const isActive = optionIndex === activeAuthorSuggestionIndex;
    option.setAttribute("aria-selected", String(isActive));
  });
  $("authorName").setAttribute(
    "aria-activedescendant",
    `author-suggestion-${activeAuthorSuggestionIndex}`,
  );
}

function selectAuthorSuggestion(author) {
  if (!author) return;
  selectedAuthorSuggestion = author;
  $("authorName").value = author.name;
  closeAuthorSuggestions();
  showAuthorStatus("");
}

function renderSelectedTags() {
  const container = $("selectedTags");
  if (!container) return;
  if (!selectedTags.length) {
    container.textContent = "Aucun tag associé.";
    return;
  }
  container.innerHTML = selectedTags.map((tag, index) => `
    <div class="selected-author">
      <span>${escapeHTML(displayName(tag))}${tag.category
        ? ` (${escapeHTML(tag.category)})`
        : ""}</span>
      <button type="button" data-remove-tag="${index}">Retirer</button>
    </div>
  `).join("");
}

function renderTagOptions() {
  const select = $("tagSelect");
  if (!select) return;
  select.replaceChildren(new Option("Choisir un tag…", ""));
  availableTags.forEach((tag) => {
    const name = displayName(tag);
    if (!tag.id || !name) return;
    select.add(new Option(
      tag.category ? `${name} (${tag.category})` : name,
      tag.id,
    ));
  });
}

function newRelatedRecord(type) {
  const id = crypto.randomUUID();
  if (type === "editions") {
    return {
      id, isbn: "", publisher: "", publication_year: null, language: "",
      format: "", pages: null
    };
  }
  if (type === "copies") {
    return {
      id, edition_id: "", ownership_status: "owned", location_id: "",
      condition: "", acquired_at: "", notes: ""
    };
  }
  if (type === "reading_sessions") {
    return {
      id, copy_id: "", started_at: "", finished_at: "", status: "planned",
      rating: null, review: ""
    };
  }
  if (type === "notes") {
    return {
      id, reading_session_id: "", note_type: "reflection", content: "",
      page: "", chapter: ""
    };
  }
  return {
    id, related_work_id: "", direction: "outgoing",
    relation_type: "same_subject", comment: ""
  };
}

function optionMarkup(options, selected, emptyLabel = "Aucun") {
  return `<option value="">${escapeHTML(emptyLabel)}</option>${options.map((option) => `
    <option value="${escapeHTML(option.value)}" ${option.value === selected ? "selected" : ""}>
      ${escapeHTML(option.label)}
    </option>
  `).join("")}`;
}

function editorField(label, field, value, type = "text", options = [], attributes = "") {
  const content = type === "select"
    ? `<select data-related-field="${field}" ${attributes}>${optionMarkup(options, value)}</select>`
    : `<input type="${type}" data-related-field="${field}" value="${escapeHTML(value ?? "")}" ${attributes}>`;
  return `<label>${escapeHTML(label)}${content}</label>`;
}

function relatedItemMarkup(type, item, index) {
  let title = "";
  let fields = "";
  let hasTrailingRichText = false;
  if (type === "editions") {
    title = `Édition ${index + 1}`;
    fields = `<div class="editor-field-grid">
      ${editorField("ISBN", "isbn", item.isbn)}
      ${editorField("Éditeur", "publisher", item.publisher)}
      ${editorField("Année de publication", "publication_year", item.publication_year, "number", [], 'min="1" max="9999" step="1"')}
      ${editorField("Langue", "language", item.language)}
      ${editorField("Format", "format", item.format)}
      ${editorField("Nombre de pages", "pages", item.pages, "number", [], 'min="1" step="1"')}
    </div>`;
  } else if (type === "copies") {
    title = `Exemplaire ${index + 1}`;
    const editionOptions = relatedEditor.editions.map((edition, editionIndex) => ({
      value: edition.id,
      label: edition.isbn || edition.publisher || `Édition ${editionIndex + 1}`
    }));
    const locationOptions = availableLocations.map((location) => ({
      value: location.id,
      label: location.name
    }));
    fields = `<div class="editor-field-grid">
      ${editorField("Édition *", "edition_id", item.edition_id, "select", editionOptions, "required")}
      ${editorField("Possession *", "ownership_status", item.ownership_status, "select", [
        { value: "owned", label: "Possédé" }, { value: "borrowed", label: "Emprunté" },
        { value: "loaned", label: "Prêté" }, { value: "wanted", label: "Souhaité" },
        { value: "digital", label: "Numérique" }
      ], "required")}
      ${editorField("Emplacement", "location_id", item.location_id, "select", locationOptions)}
      ${editorField("État", "condition", item.condition)}
      ${editorField("Date d’acquisition", "acquired_at", item.acquired_at, "date")}
      ${richTextMarkup("Notes", "notes", item.notes)}
    </div>`;
    hasTrailingRichText = true;
  } else if (type === "reading_sessions") {
    title = `Session de lecture ${index + 1}`;
    const copyOptions = relatedEditor.copies.map((copy, copyIndex) => ({
      value: copy.id,
      label: `Exemplaire ${copyIndex + 1}`
    }));
    fields = `<div class="editor-field-grid">
      ${editorField("Exemplaire", "copy_id", item.copy_id, "select", copyOptions)}
      ${editorField("Statut *", "status", item.status, "select", [
        { value: "planned", label: "Prévue" }, { value: "in_progress", label: "En cours" },
        { value: "completed", label: "Terminée" }, { value: "abandoned", label: "Abandonnée" }
      ], "required")}
      ${editorField("Date de début", "started_at", item.started_at, "date")}
      ${editorField("Date de fin", "finished_at", item.finished_at, "date")}
      ${editorField("Note (0,5 à 5)", "rating", item.rating, "number", [], 'min="0.5" max="5" step="0.5"')}
      ${richTextMarkup("Critique", "review", item.review)}
    </div>`;
    hasTrailingRichText = true;
  } else if (type === "notes") {
    title = `Note ${index + 1}`;
    const sessionOptions = relatedEditor.reading_sessions.map((session, sessionIndex) => ({
      value: session.id,
      label: `Session ${sessionIndex + 1}${session.started_at ? ` (${session.started_at})` : ""}`
    }));
    fields = `<div class="editor-field-grid">
      ${editorField("Session de lecture", "reading_session_id", item.reading_session_id, "select", sessionOptions)}
      ${editorField("Type *", "note_type", item.note_type, "select", [
        { value: "quote", label: "Citation" }, { value: "reflection", label: "Réflexion" },
        { value: "summary", label: "Résumé" }, { value: "highlight", label: "Passage important" }
      ], "required")}
      ${editorField("Page", "page", item.page)}
      ${editorField("Chapitre", "chapter", item.chapter)}
      ${richTextMarkup("Contenu *", "content", item.content, { required: true })}
    </div>`;
    hasTrailingRichText = true;
  } else {
    title = `Relation ${index + 1}`;
    const currentId = $("workId")?.value;
    const workOptions = works.filter((work) => work.id !== currentId).map((work) => ({
      value: work.id,
      label: work.title
    }));
    fields = `<div class="editor-field-grid">
      ${editorField("Œuvre liée *", "related_work_id", item.related_work_id, "select", workOptions, "required")}
      ${editorField("Direction *", "direction", item.direction, "select", [
        { value: "outgoing", label: "Cette œuvre est la source" },
        { value: "incoming", label: "Cette œuvre est la cible" },
        { value: "both", label: "Dans les deux sens" }
      ], "required")}
      ${editorField("Type *", "relation_type", item.relation_type, "select", [
        { value: "same_subject", label: "Même sujet" }, { value: "complements", label: "Complète" },
        { value: "contradicts", label: "Contredit" }, { value: "criticizes", label: "Critique" },
        { value: "alternative_view", label: "Point de vue alternatif" }
      ], "required")}
      ${richTextMarkup("Commentaire", "comment", item.comment)}
    </div>`;
    hasTrailingRichText = true;
  }
  const richTextClass = hasTrailingRichText ? " related-editor-item--rich-text-ending" : "";
  return `<fieldset class="related-editor-item${richTextClass}" data-related-card="${type}" data-record-id="${escapeHTML(item.id)}">
    <legend>${title}</legend>${fields}
    <button type="button" class="delete-button" data-remove-related="${type}" data-record-id="${escapeHTML(item.id)}">Retirer</button>
  </fieldset>`;
}

function readRelatedEditorFromDom() {
  const result = {};
  for (const type of Object.keys(relatedEditor)) {
    result[type] = [...document.querySelectorAll(`[data-related-card="${type}"]`)].map((card) => {
      const item = { id: card.dataset.recordId };
      card.querySelectorAll("[data-related-field]").forEach((input) => {
        const field = input.dataset.relatedField;
        if (input.hasAttribute("data-rich-editor")) {
          item[field] = serializeRichText(input.innerHTML);
        } else if (input.type === "number") item[field] = input.value === "" ? null : Number(input.value);
        else item[field] = input.value.trim() || null;
      });
      return item;
    });
  }
  return result;
}

function relatedValuesMatch(details, expected) {
  const fields = {
    editions: ["isbn", "publisher", "publication_year", "language", "format", "pages"],
    copies: ["edition_id", "ownership_status", "location_id", "condition", "acquired_at", "notes"],
    reading_sessions: ["copy_id", "started_at", "finished_at", "status", "rating", "review"],
    notes: ["reading_session_id", "note_type", "content", "page", "chapter"],
    relations: [
      "source_work_id", "target_work_id", "relation_type", "is_bidirectional", "comment"
    ]
  };
  return Object.entries(fields).every(([collection, properties]) => {
    const actualRecords = details[collection];
    const expectedRecords = expected[collection];
    if (!Array.isArray(actualRecords) || actualRecords.length !== expectedRecords.length) {
      return false;
    }
    const actualById = new Map(actualRecords.map((record) => [record.id, record]));
    return expectedRecords.every((expectedRecord) => {
      const actual = actualById.get(expectedRecord.id);
      return actual && properties.every((property) =>
        (actual[property] ?? null) === (expectedRecord[property] ?? null)
      );
    });
  });
}

function renderRelatedEditors() {
  const containers = {
    editions: "editionsEditor",
    copies: "copiesEditor",
    reading_sessions: "readingSessionsEditor",
    notes: "notesEditor",
    relations: "relationsEditor"
  };
  for (const [type, containerId] of Object.entries(containers)) {
    const container = $(containerId);
    if (container) {
      container.innerHTML = relatedEditor[type]
        .map((item, index) => relatedItemMarkup(type, item, index))
        .join("");
    }
  }
}

function setRelatedEditorData(details = {}) {
  relatedEditor = {
    editions: (details.editions || []).map((edition) => ({ ...edition })),
    copies: (details.copies || []).map((copy) => ({ ...copy })),
    reading_sessions: (details.reading_sessions || []).map((session) => ({ ...session })),
    notes: (details.notes || []).map((note) => ({ ...note })),
    relations: (details.relations || []).map((relation) => ({
      ...relation,
      related_work_id: relation.related_work_id ||
        (relation.source_work_id === details.work?.id
          ? relation.target_work_id
          : relation.source_work_id),
      direction: relation.is_bidirectional
        ? "both"
        : relation.direction ||
          (relation.source_work_id === details.work?.id ? "outgoing" : "incoming")
    }))
  };
  for (const copy of relatedEditor.copies) {
    if (
      copy.location_id &&
      !availableLocations.some((location) => location.id === copy.location_id)
    ) {
      availableLocations.push({
        id: copy.location_id,
        name: copy.location_name || "Emplacement existant"
      });
    }
  }
  renderRelatedEditors();
}

async function loadLocations() {
  const result = await editRequest("locations_list");
  if (!Array.isArray(result.locations)) {
    throw new Error("Réponse invalide : la liste des emplacements est absente.");
  }
  availableLocations = result.locations;
}

function addSelectedAuthor(author) {
  if (accessLevel !== "edit") return false;
  const key = normalizeAuthorName(author.name);
  const duplicate = selectedAuthors.some((item) =>
    (author.id && item.id === author.id) ||
    normalizeAuthorName(item.name) === key
  );
  if (duplicate) {
    showAuthorStatus("Cet auteur est déjà associé.", true);
    return false;
  }

  selectedAuthors.push({ ...author, position: selectedAuthors.length + 1 });
  renderSelectedAuthors();
  showAuthorStatus("");
  showStatus("");
  return true;
}

async function addAuthorFromInput() {
  if (accessLevel !== "edit") return;
  const input = $("authorName");
  const name = input.value.trim();
  if (!name) {
    showAuthorStatus("Saisis le nom de l’auteur.", true);
    return;
  }

  const normalizedName = normalizeAuthorName(name);
  if (selectedAuthors.some((author) =>
    (selectedAuthorSuggestion?.id && author.id === selectedAuthorSuggestion.id) ||
    normalizeAuthorName(author.name) === normalizedName
  )) {
    showAuthorStatus("Cet auteur est déjà associé.", true);
    return;
  }

  const button = $("addAuthor");
  button.disabled = true;
  try {
    let author = selectedAuthorSuggestion &&
        normalizeAuthorName(selectedAuthorSuggestion.name) === normalizedName
      ? selectedAuthorSuggestion
      : null;
    if (!author) {
      const result = await editRequest(
        "authors_resolve",
        accessPassword,
        null,
        null,
        { name }
      );
      if (
        !result.author ||
        typeof result.author.id !== "string" ||
        typeof result.author.name !== "string" ||
        !result.author.name.trim()
      ) {
        throw new Error("La fonction n’a pas confirmé la résolution de l’auteur.");
      }
      author = result.author;
    }

    if (!availableAuthors.some((item) => item.id === author.id)) {
      availableAuthors.push({ id: author.id, name: author.name });
    }
    if (addSelectedAuthor({
      id: author.id,
      name: author.name,
      role: "author"
    })) {
      input.value = "";
      selectedAuthorSuggestion = null;
      closeAuthorSuggestions();
    }
  } catch (error) {
    showAuthorStatus(error.message || "Impossible d’ajouter l’auteur.", true);
    console.error("authors_resolve failed", error);
  } finally {
    button.disabled = false;
  }
}

function getAuthorsForSubmission() {
  const uniqueAuthors = [];
  const seen = new Set();
  for (const author of selectedAuthors) {
    const key = `${author.name.trim().toLocaleLowerCase("fr")}\u0000${author.role.toLocaleLowerCase("fr")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueAuthors.push({ ...author, position: uniqueAuthors.length + 1 });
  }
  return uniqueAuthors;
}

function updateWorkTypeFilter() {
  const filter = $("workTypeFilter");
  const selected = filter.value;
  const types = [...new Set(works.map((work) => work.work_type).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fr"));

  filter.replaceChildren(new Option("Tous les types d’œuvre", "all"));
  types.forEach((type) => filter.add(new Option(type, type)));
  filter.value = types.includes(selected) ? selected : "all";
}

function detailSection(title, content) {
  return content
    ? `<section class="detail-section"><h3>${escapeHTML(title)}</h3>${content}</section>`
    : "";
}

function renderRecordList(records, title) {
  if (!Array.isArray(records) || !records.length) return "";
  const items = records.map((record) => {
    const name = displayName(record);
    const fields = detailFields(record, ["name", "label", "title", "tag"]);
    if (!name && !fields) return "";
    return `<article class="detail-record">${name ? `<h4>${escapeHTML(name)}</h4>` : ""}${fields}</article>`;
  }).filter(Boolean);
  return items.length
    ? detailSection(title, `<div class="detail-records">${items.join("")}</div>`)
    : "";
}

function renderWorkDetails(details) {
  const panel = $("workDetails");
  const work = details.work;
  if (!work) {
    panel.classList.add("hidden");
    panel.replaceChildren();
    return;
  }

  const authors = (work.authors || [])
    .map((author) => author.role && author.role !== "author"
      ? `${author.name} (${author.role})`
      : author.name)
    .filter(Boolean);
  const detailTags = Array.isArray(details.tags) ? details.tags : [];
  const workTags = Array.isArray(work.tags) ? work.tags : [];
  const tags = (detailTags.length ? detailTags : workTags).map(displayName).filter(Boolean);
  const cover = coverImageMarkup(work, "detail-cover");
  const statusBadges = [
    work.is_priority ? '<span class="badge priority">Prioritaire</span>' : "",
    work.is_owned === true ? '<span class="badge owned">Possédé</span>' : "",
    work.is_owned === false ? '<span class="badge not-owned">Non possédé</span>' : "",
    work.is_read === true ? '<span class="badge read">Lu</span>' : "",
    work.is_read === false ? '<span class="badge not-read">Non lu</span>' : "",
    work.is_consulted ? '<span class="badge consulted">Consulté</span>' : ""
  ].filter(Boolean).join("");
  const knownWorkFields = [
    "id", "title", "summary", "cover_url", "original_language", "work_type",
    "original_publication_year", "is_priority", "is_owned", "is_read",
    "is_consulted", "authors", "tags"
  ];
  const general = [];
  if (work.original_language) general.push(["Langue originale", work.original_language]);
  if (work.original_publication_year !== null && work.original_publication_year !== undefined) {
    general.push(["Année de publication originale", work.original_publication_year]);
  }
  if (work.work_type) general.push(["Type d’œuvre", work.work_type]);
  const extraWorkFields = detailFields(work, knownWorkFields);
  const generalInfo = general.length
    ? `<dl class="detail-fields">${general.map(([label, value]) => `
      <div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>
    `).join("")}</dl>`
    : "";
  const tagList = tags.length
    ? `<div class="badges">${tags.map((tag) => `<span class="badge">${escapeHTML(tag)}</span>`).join("")}</div>`
    : "";
  const summary = work.summary
    ? `<div class="detail-summary">${renderRichText(work.summary)}</div>`
    : "";
  const authorsSection = authors.length
    ? detailSection("Auteurs", `<p>${authors.map(escapeHTML).join(", ")}</p>`)
    : "";
  const tagsSection = detailSection("Tags", tagList);
  const generalSection = detailSection(
    "Informations générales",
    `${statusBadges ? `<div class="badges detail-badges">${statusBadges}</div>` : ""}${generalInfo}${extraWorkFields}`
  );
  const summarySection = detailSection("Résumé", summary);
  const actions = accessLevel === "edit"
    ? `<div class="detail-actions">
        <button type="button" data-detail-edit="${escapeHTML(work.id)}">Modifier</button>
        <button type="button" class="delete-button" data-detail-delete="${escapeHTML(work.id)}">Supprimer</button>
      </div>`
    : "";

  panel.classList.toggle("no-cover", !cover);
  panel.innerHTML = `
    <div class="detail-heading">
      <h2>${escapeHTML(work.title || "Sans titre")}</h2>
      <button type="button" class="detail-close" data-close-details>Fermer les détails</button>
    </div>
    <div class="detail-content">
      <div class="detail-cover-wrap">${cover}</div>
      <div class="detail-main">
        ${authorsSection}
        ${generalSection}
        ${tagsSection}
        ${summarySection}
      </div>
      <div class="detail-associated">
        ${renderRecordList(details.editions, "Éditions")}
        ${renderRecordList(details.copies, "Exemplaires")}
        ${renderRecordList(details.reading_sessions, "Lectures")}
        ${renderRecordList(details.notes, "Notes et annotations")}
        ${renderRecordList(details.relations, "Relations avec d’autres œuvres")}
      </div>
    </div>
    ${actions}
  `;
  panel.classList.remove("hidden");
  attachCoverFallbacks(panel);
  positionWorkDetailsInGrid();
  panel.querySelector("[data-close-details]").addEventListener("click", closeWorkDetails);
  panel.querySelector("[data-detail-edit]")?.addEventListener("click", () => {
    if (accessLevel !== "edit") return;
    fillForm(works.find((item) => item.id === work.id) || normalizeWork(work), details);
  });
  panel.querySelector("[data-detail-delete]")?.addEventListener("click", () => {
    if (accessLevel === "edit") deleteWork(work.id);
  });
}

async function openWorkDetails(id) {
  if (
    $("workForm") &&
    selectedWorkId !== id &&
    !confirm("Abandonner les modifications non enregistrées ?")
  ) return;
  selectedWorkId = id;
  renderWorks();
  const panel = $("workDetails");
  panel.classList.remove("hidden");
  panel.innerHTML = '<p class="detail-loading" role="status">Chargement des détails…</p>';

  try {
    const result = await editRequest("works_detail", accessPassword, null, id);
    if (selectedWorkId !== id) return;
    if (!result.work || result.work.id !== id) {
      throw new Error("Réponse invalide : les détails de l’œuvre sont absents.");
    }
    renderWorkDetails(result);
    return result;
  } catch (error) {
    if (selectedWorkId !== id) return;
    panel.innerHTML = `
      <div class="detail-heading">
        <h2>Détails indisponibles</h2>
        <button type="button" class="detail-close" data-close-details>Fermer les détails</button>
      </div>
      <p class="detail-error">${escapeHTML(error.message || "Impossible de charger les détails de l’œuvre.")}</p>
    `;
    panel.querySelector("[data-close-details]").addEventListener("click", closeWorkDetails);
    console.error("works_detail failed", error);
    return false;
  }
}

function closeWorkDetails() {
  selectedWorkId = "";
  $("workDetails").classList.add("hidden");
  $("workDetails").replaceChildren();
  renderWorks();
}

function findLastCardInRow(cards, selectedCard) {
  const selectedTop = selectedCard.offsetTop;
  let lastCard = selectedCard;
  const selectedIndex = cards.indexOf(selectedCard);
  for (let index = selectedIndex + 1; index < cards.length; index += 1) {
    if (cards[index].offsetTop !== selectedTop) break;
    lastCard = cards[index];
  }
  return lastCard;
}

function positionWorkDetailsInGrid() {
  if ($("workForm")) return;

  const grid = $("workGrid");
  const panel = $("workDetails");
  const cards = [...grid.querySelectorAll("[data-work-select]")];
  const selectedCard = cards.find((card) => card.dataset.workSelect === selectedWorkId);

  if (!selectedWorkId || !selectedCard) {
    panel.classList.add("hidden");
    grid.after(panel);
    return;
  }

  const lastCardInRow = findLastCardInRow(cards, selectedCard);
  if (panel.previousElementSibling !== lastCardInRow) {
    lastCardInRow.after(panel);
  }
  panel.classList.remove("hidden");
}

function handleWorkCardClick(event) {
  const card = event.target.closest("[data-work-select]");
  if (!card || !$("workGrid").contains(card)) return;
  return openWorkDetails(card.dataset.workSelect);
}

function handleWorkCardKeydown(event) {
  const card = event.target.closest("[data-work-select]");
  if (!card || !$("workGrid").contains(card)) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  return openWorkDetails(card.dataset.workSelect);
}

function sortWorks(items, criterion = "title-asc") {
  const collator = new Intl.Collator("fr", {
    sensitivity: "accent",
    numeric: true
  });
  const firstAuthorName = (work) => {
    const authors = (work.authors || []).map((item, index) => {
      const author = item || {};
      return {
        author,
        index,
        position: Number.isFinite(author.position) ? author.position : index + 1
      };
    });
    authors.sort((left, right) =>
      left.position - right.position ||
      collator.compare(left.author.name || "", right.author.name || "") ||
      String(left.author.id || "").localeCompare(String(right.author.id || "")) ||
      left.index - right.index
    );
    return authors.length ? authors[0].author.name || null : null;
  };
  const sorters = {
    "title-asc": { type: "text", direction: 1, value: (work) => work.title },
    "title-desc": { type: "text", direction: -1, value: (work) => work.title },
    "author-asc": {
      type: "text",
      direction: 1,
      value: firstAuthorName
    },
    "author-desc": {
      type: "text",
      direction: -1,
      value: firstAuthorName
    },
    "added-asc": {
      type: "date",
      direction: 1,
      value: (work) => work.created_at
    },
    "added-desc": {
      type: "date",
      direction: -1,
      value: (work) => work.created_at
    },
    "publication-asc": {
      type: "number",
      direction: 1,
      value: (work) => work.publication_year
    },
    "publication-desc": {
      type: "number",
      direction: -1,
      value: (work) => work.publication_year
    },
    "original-publication-asc": {
      type: "number",
      direction: 1,
      value: (work) => work.original_publication_year
    },
    "original-publication-desc": {
      type: "number",
      direction: -1,
      value: (work) => work.original_publication_year
    },
    "rating-asc": {
      type: "number",
      direction: 1,
      value: (work) => work.personal_rating
    },
    "rating-desc": {
      type: "number",
      direction: -1,
      value: (work) => work.personal_rating
    },
    "tag-asc": {
      type: "text",
      direction: 1,
      value: (work) => {
        const names = (work.tags || []).map((tag) =>
          typeof tag === "string" ? tag : tag && tag.name
        ).filter(Boolean).sort(collator.compare);
        return names[0] || null;
      }
    }
  };
  const sorter = sorters[criterion] || sorters["title-asc"];
  const getComparableValue = (work) => {
    const value = sorter.value(work);
    if (value === null || value === undefined || value === "") return null;
    if (sorter.type === "date") {
      const timestamp = Date.parse(value);
      return Number.isFinite(timestamp) ? timestamp : null;
    }
    if (sorter.type === "number") {
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    }
    return String(value);
  };

  return items
    .map((work, index) => ({ work, index, value: getComparableValue(work) }))
    .sort((left, right) => {
      if (left.value === null && right.value !== null) return 1;
      if (left.value !== null && right.value === null) return -1;
      if (left.value !== null && right.value !== null) {
        const comparison = sorter.type === "text"
          ? collator.compare(left.value, right.value)
          : left.value < right.value ? -1 : left.value > right.value ? 1 : 0;
        if (comparison) return comparison * sorter.direction;
      }
      return left.index - right.index;
    })
    .map(({ work }) => work);
}

function renderWorks() {
  const query = $("search").value.trim().toLocaleLowerCase("fr");
  const workType = $("workTypeFilter").value;
  const priority = $("priorityFilter").value;
  const ownership = $("ownershipFilter").value;
  const readingStatus = $("readingStatusFilter").value;

  const filtered = sortWorks(works.filter((work) => {
    const matchesQuery =
      work.title.toLocaleLowerCase("fr").includes(query) ||
      work.authors.some((author) =>
        author.name.toLocaleLowerCase("fr").includes(query)
      );
    const matchesType = workType === "all" || work.work_type === workType;
    const matchesPriority =
      priority === "all" || String(work.is_priority) === priority;
    const matchesOwnership =
      ownership === "all" || work.is_owned === (ownership === "true");
    const matchesReadingStatus =
      readingStatus === "all" ||
      (readingStatus === "consulted"
        ? work.is_consulted === true
        : work.is_read === (readingStatus === "true"));
    const matchesTags = matchesTagFilter(work, selectedFilterTagIds, tagFilterMode);
    return matchesQuery && matchesType && matchesPriority &&
      matchesOwnership && matchesReadingStatus && matchesTags;
  }), $("workSort").value);

  $("workCount").textContent =
    `${filtered.length} œuvre${filtered.length > 1 ? "s" : ""}`;

  const grid = $("workGrid");
  const detailsPanel = $("workDetails");
  grid.after(detailsPanel);
  if (!filtered.length) {
    grid.innerHTML = '<p class="empty-state">Aucun livre ne correspond aux filtres et à la recherche.</p>';
    positionWorkDetailsInGrid();
    return;
  }

  grid.innerHTML = filtered.map((work) => {
    const cover = coverImageMarkup(work, "book-cover", true);
    const authorNames = work.authors.length
      ? work.authors.map((author) => {
        const role = author.role && author.role !== "author"
          ? ` (${escapeHTML(author.role)})`
          : "";
        return `${escapeHTML(author.name)}${role}`;
      }).join(", ")
      : "Aucun auteur associé";

    return `
      <article class="book-card${work.id === selectedWorkId ? " selected" : ""}" data-work-select="${escapeHTML(work.id)}" role="button" tabindex="0" aria-pressed="${work.id === selectedWorkId}">
        ${cover}
        <div class="book-info">
          <h3>${escapeHTML(work.title)}</h3>
          <p class="book-author">${authorNames}</p>
          <div class="badges">
            ${work.work_type ? `<span class="badge">${escapeHTML(work.work_type)}</span>` : ""}
            ${work.owned_languages.map((language) =>
              `<span class="badge">${escapeHTML(language)}</span>`
            ).join("")}
            ${work.is_priority ? '<span class="badge priority">Prioritaire</span>' : ""}
            ${work.is_owned === true ? '<span class="badge owned">Possédé</span>' : ""}
            ${work.is_owned === false ? '<span class="badge not-owned">Non possédé</span>' : ""}
            ${work.is_read === true ? '<span class="badge read">Lu</span>' : ""}
            ${work.is_read === false ? '<span class="badge not-read">Non lu</span>' : ""}
            ${work.is_consulted ? '<span class="badge consulted">Consulté</span>' : ""}
            ${work.tags.map(displayName).filter(Boolean).map((tag) => `<span class="badge">${escapeHTML(tag)}</span>`).join("")}
          </div>
        </div>
      </article>
    `;
  }).join("");

  positionWorkDetailsInGrid();

  attachCoverFallbacks(grid);
}

function resetWorkFilters() {
  $("search").value = "";
  $("workTypeFilter").value = "all";
  $("priorityFilter").value = "all";
  $("ownershipFilter").value = "all";
  $("readingStatusFilter").value = "all";
  $("tagFilterSearch").value = "";
  $("tagFilterMode").value = "or";
  selectedFilterTagIds.clear();
  tagFilterMode = "or";
  renderTagFilterOptions();
  renderWorks();
}

function clearTagFilterSelection() {
  selectedFilterTagIds.clear();
  renderTagFilterOptions();
  renderWorks();
}

function renderWorkEditor(mode, work = null, details = null) {
  if (accessLevel !== "edit") return;
  selectedAuthorSuggestion = null;
  closeAuthorSuggestions();

  const panel = $("workDetails");
  panel.classList.remove("hidden");
  panel.classList.remove("no-cover");
  panel.innerHTML = `
    <div class="detail-heading">
      <h2>${mode === "create" ? "Ajouter un livre" : "Modifier le livre"}</h2>
    </div>
    <div class="detail-edit-layout"></div>
  `;
  panel.querySelector(".detail-edit-layout").append(
    $("workEditorTemplate").content.cloneNode(true)
  );

  $("summaryEditorMount").outerHTML = richTextMarkup(
    "Résumé",
    "summary",
    work?.summary,
    { id: "summary" },
  );
  const form = $("workForm");
  $("saveWorkButton").textContent = mode === "create"
    ? "Enregistrer le livre"
    : "Enregistrer les modifications";
  $("workId").value = work?.id || "";
  $("title").value = work?.title === "Sans titre" ? "" : work?.title || "";
  $("coverUrl").value = work?.cover_url || "";
  $("summary").innerHTML = storedRichTextHTML(work?.summary || "");
  $("originalLanguage").value = work?.original_language || "";
  $("originalPublicationYear").value = work?.original_publication_year ?? "";
  $("workType").value = work?.work_type || "";
  $("isPriority").checked = work?.is_priority === true;
  $("is_owned").checked = work?.is_owned === true;
  $("is_not_owned").checked = work?.is_owned === false;
  $("is_read").checked = work?.is_read === true;
  $("is_not_read").checked = work?.is_read === false;
  $("is_consulted").checked = work?.is_consulted === true;
  setRelatedEditorData(details || { work });
  selectedAuthors = (work?.authors || []).map((author, index) => ({
    id: author.id,
    name: author.name,
    role: author.role || "author",
    position: author.position || index + 1
  }));
  renderSelectedAuthors();
  selectedTags = (work?.tags || []).filter((tag) => tag.id);
  tagsEdited = false;
  renderTagOptions();
  renderSelectedTags();
  showAuthorStatus("");
  showTagStatus("");
  $("editorMessage").textContent = "";
  form.dataset.mode = mode;
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function beginCreateWork() {
  if (accessLevel !== "edit") return;
  if ($("workForm") && !confirm("Abandonner les modifications non enregistrées ?")) return;
  selectedWorkId = "";
  renderWorks();
  renderWorkEditor("create");
  loadTags().then(renderTagOptions).catch((error) => {
    showTagStatus(`Impossible de charger les tags : ${error.message}`, true);
  });
  loadLocations().then(() => {
    if ($("workForm")) relatedEditor = readRelatedEditorFromDom();
    renderRelatedEditors();
  }).catch((error) => {
    const message = $("editorMessage");
    if (message) {
      message.textContent = `Impossible de charger les emplacements : ${error.message}`;
      message.classList.add("is-error");
    }
  });
}

function fillForm(work, details = { work }) {
  if (accessLevel !== "edit") return;
  selectedWorkId = work.id;
  renderWorks();
  renderWorkEditor("edit", work, details);
  loadTags().then(renderTagOptions).catch((error) => {
    showTagStatus(`Impossible de charger les tags : ${error.message}`, true);
  });
  loadLocations().then(() => {
    if ($("workForm")) relatedEditor = readRelatedEditorFromDom();
    renderRelatedEditors();
  }).catch((error) => {
    const message = $("editorMessage");
    if (message) {
      message.textContent = `Impossible de charger les emplacements : ${error.message}`;
      message.classList.add("is-error");
    }
  });
}

function openLogin() {
  $("loginPage").classList.remove("hidden");
  $("loginPanel").classList.remove("hidden");
  $("loginTitle").textContent = "Accès à Dream Library";
  $("password").focus();
}

function closeLogin() {
  $("loginPanel").classList.add("hidden");
  $("password").value = "";
  $("loginMessage").textContent = "";
  if (modeSwitchTarget && accessLevel) {
    modeSwitchTarget = "";
    $("loginPage").classList.add("hidden");
    $("appContent").classList.remove("hidden");
  } else {
    $("loginPanel").classList.remove("hidden");
  }
}

function beginModeSwitch(target) {
  if (target !== "view" && target !== "edit") return;
  modeSwitchTarget = target;
  $("appContent").classList.add("hidden");
  $("loginPage").classList.remove("hidden");
  $("loginPanel").classList.remove("hidden");
  $("loginTitle").textContent = target === "view"
    ? "Confirmer le mode lecture"
    : "Confirmer le mode édition";
  $("loginMessage").textContent = target === "view"
    ? "Saisis le mot de passe de consultation pour passer en lecture."
    : "Saisis le mot de passe d’édition pour activer les modifications.";
  $("password").value = "";
  $("password").focus();
}

function applyAccessMode() {
  const isEditor = accessLevel === "edit";
  const wasEditing = Boolean($("workForm"));
  $("settingsButton").classList.toggle("hidden", !isEditor);
  $("editModeButton").textContent = isEditor
    ? "Passer en mode lecture"
    : "Passer en mode édition";
  $("addWorkButton").classList.toggle("hidden", !isEditor);

  if (!isEditor) {
    $("settingsPage").classList.add("hidden");
    $("libraryPage").classList.remove("hidden");
    authorListRequestId += 1;
    availableAuthors = [];
    selectedAuthorSuggestion = null;
    closeAuthorSuggestions();
    if (wasEditing) {
      const editingId = $("workId").value;
      if (editingId) openWorkDetails(editingId);
      else closeWorkDetails();
    }
    selectedAuthors = [];
    availableTags = [];
    renderSelectedAuthors();
  }

  renderWorks();
  if (selectedWorkId && !wasEditing) openWorkDetails(selectedWorkId);
}

function logout() {
  accessPassword = "";
  accessLevel = "";
  modeSwitchTarget = "";
  authorListRequestId += 1;
  availableAuthors = [];
  selectedAuthorSuggestion = null;
  closeAuthorSuggestions();
  works = [];
  selectedWorkId = "";
  selectedFilterTagIds.clear();
  tagFilterMode = "or";
  selectedAuthors = [];
  $("appContent").classList.add("hidden");
  $("settingsPage").classList.add("hidden");
  $("libraryPage").classList.remove("hidden");
  $("loginPage").classList.remove("hidden");
  $("loginPanel").classList.remove("hidden");
  $("loginTitle").textContent = "Accès à Dream Library";
  $("password").value = "";
  $("loginMessage").textContent = "";
  $("workGrid").replaceChildren();
  $("workDetails").classList.add("hidden");
  $("workDetails").replaceChildren();
  $("workCount").textContent = "0 œuvre";
  $("search").value = "";
  $("workTypeFilter").value = "all";
  $("priorityFilter").value = "all";
  $("ownershipFilter").value = "all";
  $("readingStatusFilter").value = "all";
  $("tagFilterSearch").value = "";
  $("tagFilterMode").value = "or";
  renderTagFilterOptions();
  showAuthorStatus("");
  $("addWorkButton").classList.add("hidden");
}

$("editModeButton").addEventListener("click", () => {
  beginModeSwitch(accessLevel === "edit" ? "view" : "edit");
});

$("settingsButton").addEventListener("click", openSettings);
$("libraryButton").addEventListener("click", openLibrary);
$("tagSettingsSearch").addEventListener("input", renderSettingsTags);

$("settingsTagList").addEventListener("submit", async (event) => {
  const form = event.target.closest("[data-rename-tag]");
  if (!form || accessLevel !== "edit") return;
  event.preventDefault();

  const id = form.dataset.renameTag;
  const input = form.querySelector("[name='tagName']");
  const name = input.value.trim();
  if (!name) {
    showTagSettingsStatus("Saisis un nom de tag.", true);
    input.focus();
    return;
  }

  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const result = await editRequest(
      "tags_update",
      accessPassword,
      null,
      id,
      { name },
    );
    if (!result.tag || result.tag.id !== id || result.tag.name !== name) {
      throw new Error("La fonction n’a pas confirmé le renommage du tag.");
    }

    const worksLoaded = await refreshTagSettings(true);
    showTagSettingsStatus(worksLoaded
      ? "Tag renommé."
      : "Tag renommé, mais la bibliothèque n’a pas pu être actualisée.", !worksLoaded);
  } catch (error) {
    showTagSettingsStatus(error.message || "Impossible de renommer le tag.", true);
    console.error("tags_update failed", error);
  } finally {
    button.disabled = false;
  }
});

$("settingsTagList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-tag]");
  if (!button || accessLevel !== "edit") return;

  const tag = availableTags.find((item) => item.id === button.dataset.deleteTag);
  if (!tag) {
    showTagSettingsStatus("Ce tag n’est plus disponible. Actualise les paramètres.", true);
    return;
  }
  const workCount = tag.work_count;
  const workLabel = `${workCount} livre${workCount > 1 ? "s" : ""}`;
  if (!confirm(
    `Supprimer définitivement le tag « ${tag.name} » ? ` +
    `Son association sera supprimée de ${workLabel}. Les livres et leurs autres données seront conservés.`,
  )) return;

  button.disabled = true;
  try {
    const result = await editRequest(
      "tags_delete",
      accessPassword,
      null,
      tag.id,
      { expectedWorkCount: workCount },
    );
    if (result.deleted !== tag.id || result.work_count !== workCount) {
      throw new Error("La fonction n’a pas confirmé la suppression du tag et de ses associations.");
    }

    const worksLoaded = await refreshTagSettings(true);
    showTagSettingsStatus(worksLoaded
      ? `Tag supprimé ; son association a été retirée de ${workLabel}.`
      : `Tag supprimé de ${workLabel}, mais la bibliothèque n’a pas pu être actualisée.`,
    !worksLoaded);
  } catch (error) {
    let message = error.message || "Impossible de supprimer le tag.";
    try {
      await refreshTagSettings();
      message += " L’état des tags et des livres a été actualisé.";
    } catch (refreshError) {
      message += ` L’état n’a pas pu être actualisé : ${refreshError.message}`;
    }
    showTagSettingsStatus(message, true);
    console.error("tags_delete failed", error);
  } finally {
    button.disabled = false;
  }
});

$("addWorkButton").addEventListener("click", beginCreateWork);

$("cancelLogin").addEventListener("click", () => {
  if (modeSwitchTarget && accessLevel) {
    closeLogin();
  } else if (!accessLevel) {
    $("password").value = "";
    $("loginMessage").textContent = "";
    $("password").focus();
  }
});

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const candidatePassword = $("password").value;
  const submitButton = $("loginForm").querySelector('[type="submit"]');
  submitButton.disabled = true;
  $("loginMessage").textContent = "Vérification…";

  try {
    const result = await editRequest("verify", candidatePassword);
    if (result.role !== "view" && result.role !== "edit") {
      throw new Error("La fonction a renvoyé un niveau d’accès invalide.");
    }
    if (modeSwitchTarget && result.role !== modeSwitchTarget) {
      $("loginMessage").textContent = modeSwitchTarget === "view"
        ? "Ce mot de passe ne donne pas l’accès consultation."
        : "Ce mot de passe ne donne pas l’accès édition.";
      $("password").value = "";
      return;
    }

    accessPassword = candidatePassword;
    accessLevel = result.role;
    modeSwitchTarget = "";
    $("loginPage").classList.add("hidden");
    $("appContent").classList.remove("hidden");
    $("loginPanel").classList.add("hidden");
    $("password").value = "";
    $("loginMessage").textContent = "";

    applyAccessMode();

    if (accessLevel === "edit") {
      loadAuthors().catch((error) => {
        if (accessLevel !== "edit") return;
        showAuthorStatus(
          `Les suggestions d’auteurs ne sont pas disponibles : ${error.message}`,
          true,
        );
        console.error("authors_list failed", error);
      });
    }

    await loadWorks();
  } catch (error) {
    $("loginMessage").textContent = error.message === "Mot de passe incorrect"
      ? "Mot de passe incorrect."
      : error.message || "La vérification a échoué. Vérifie la configuration Supabase.";
  } finally {
    submitButton.disabled = false;
  }
});

document.addEventListener("submit", async (event) => {
  if (event.target.id !== "workForm") return;
  event.preventDefault();
  if (accessLevel !== "edit" || !accessPassword) return;

  const missingRichText = event.target.querySelector("[data-required-rich-text]");
  if (missingRichText && !missingRichText.textContent.trim()) {
    missingRichText.setAttribute("aria-invalid", "true");
    missingRichText.focus();
    $("editorMessage").textContent = "Le contenu de la note est obligatoire.";
    $("editorMessage").classList.add("is-error");
    return;
  }
  missingRichText?.removeAttribute("aria-invalid");

  const title = $("title").value.trim();
  if (!title) {
    showStatus("Le titre est obligatoire.", true);
    return;
  }

  let authorsToSave;
  try {
    authorsToSave = getAuthorsForSubmission();
  } catch (error) {
    showAuthorStatus(error.message, true);
    return;
  }

  const work = {
    title,
    summary: serializeRichText($("summary").innerHTML),
    cover_url: $("coverUrl").value.trim() || null,
    original_language: $("originalLanguage").value.trim() || null,
    original_publication_year: $("originalPublicationYear").value === ""
      ? null
      : Number($("originalPublicationYear").value),
    work_type: $("workType").value.trim() || null,
    is_priority: $("isPriority").checked,
    is_owned: selectedBoolean("is_owned", "is_not_owned"),
    is_read: $("is_consulted").checked ? null : selectedBoolean("is_read", "is_not_read"),
    is_consulted: $("is_consulted").checked
  };
  const relatedToSave = readRelatedEditorFromDom();
  const id = $("workId").value;
  const submitButton = $("saveWorkButton");
  const formMode = $("workForm").dataset.mode;
  submitButton.disabled = true;

  try {
    const result = await editRequest(
      id ? "works_update" : "works_create",
      accessPassword,
      work,
      id
    );
    const savedId = id || result.work?.id;
    if (!savedId) throw new Error("La fonction n’a pas renvoyé l’identifiant de l’œuvre.");
    if (!id) {
      $("workId").value = savedId;
      $("workForm").dataset.mode = "edit";
      selectedWorkId = savedId;
    }
    relatedToSave.relations = relatedToSave.relations.map((relation) => ({
      id: relation.id,
      source_work_id: relation.direction === "incoming"
        ? relation.related_work_id
        : savedId,
      target_work_id: relation.direction === "incoming"
        ? savedId
        : relation.related_work_id,
      is_bidirectional: relation.direction === "both",
      relation_type: relation.relation_type,
      comment: relation.comment
    }));

    try {
      const authorResult = await editRequest(
        "works_authors_set",
        accessPassword,
        null,
        savedId,
        {
          authors: authorsToSave.map((author, index) => ({
            ...(author.id ? { id: author.id } : {}),
            name: author.name,
            role: author.role,
            position: index + 1
          }))
        }
      );
      if (
        !Array.isArray(authorResult.authors) ||
        authorResult.authors.length !== authorsToSave.length
      ) {
        throw new Error("La fonction n’a pas confirmé toutes les associations d’auteurs.");
      }
      for (const author of authorResult.authors) {
        if (!author.id || !author.name) {
          throw new Error("La fonction n’a pas renvoyé les auteurs associés.");
        }
      }
    } catch (error) {
      await loadWorks();
      $("editorMessage").textContent =
        `Le livre est enregistré, mais les auteurs n’ont pas été enregistrés : ${error.message}`;
      $("editorMessage").classList.add("is-error");
      console.error("works_authors_set failed", error);
      return;
    }

    const tagsNeedVerification = tagsEdited || selectedTags.length > 0;
    if (tagsEdited || selectedTags.length) {
      try {
        const tagsResult = await editRequest(
          "works_tags_set",
          accessPassword,
          null,
          savedId,
          { tags: selectedTags.map((tag) => tag.id) }
        );
        if (
          !Array.isArray(tagsResult.tags) ||
          tagsResult.tags.length !== selectedTags.length
        ) {
          throw new Error("L’API n’a pas confirmé tous les tags associés.");
        }
      } catch (error) {
        $("editorMessage").textContent =
          `Le livre et ses auteurs sont enregistrés, mais les tags n’ont pas été enregistrés : ${error.message}`;
        $("editorMessage").classList.add("is-error");
        console.error("works_tags_set failed", error);
        return;
      }
    }

    try {
      const relatedResult = await editRequest(
        "works_related_set",
        accessPassword,
        null,
        savedId,
        { related: relatedToSave }
      );
      if (relatedResult.saved !== true) {
        throw new Error("La fonction n’a pas confirmé les données associées.");
      }
    } catch (error) {
      $("editorMessage").textContent =
        `Le livre, ses auteurs et ses tags sont enregistrés, mais les informations associées ne l’ont pas été : ${error.message}`;
      $("editorMessage").classList.add("is-error");
      console.error("works_related_set failed", error);
      return;
    }

    const worksLoaded = await loadWorks();
    if (!worksLoaded) {
      $("editorMessage").textContent =
        "Le livre et ses associations sont enregistrés, mais impossible de vérifier leur affichage. Rechargez la bibliothèque.";
      $("editorMessage").classList.add("is-error");
      return;
    }
    const savedWork = works.find((item) => item.id === savedId);
    if (
      !savedWork ||
      savedWork.is_owned !== work.is_owned ||
      savedWork.is_read !== work.is_read ||
      savedWork.is_consulted !== work.is_consulted ||
      savedWork.original_publication_year !== work.original_publication_year
    ) {
      $("editorMessage").textContent =
        "Le livre est enregistré, mais les statuts ou l’année originale relus ne correspondent pas aux choix envoyés. Vérifie le déploiement de l’Edge Function.";
      $("editorMessage").classList.add("is-error");
      return;
    }
    const missingAuthor = authorsToSave.find((selected) =>
      !savedWork.authors.some((author) =>
        (selected.id ? author.id === selected.id : author.name === selected.name) &&
        author.role === selected.role
      )
    );
    if (missingAuthor) {
      $("editorMessage").textContent =
        `Le livre est enregistré, mais l’association de « ${missingAuthor.name} » n’a pas été retrouvée après relecture.`;
      $("editorMessage").classList.add("is-error");
      return;
    }
    if (tagsNeedVerification) {
      const savedTagIds = savedWork.tags
        .map((tag) => tag.id)
        .filter((tagId) => typeof tagId === "string");
      if (
        savedTagIds.length !== selectedTags.length ||
        selectedTags.some((tag) => !savedTagIds.includes(tag.id))
      ) {
        $("editorMessage").textContent =
          "Le livre est enregistré, mais les tags relus ne correspondent pas aux choix envoyés.";
        $("editorMessage").classList.add("is-error");
        return;
      }
    }

    selectedWorkId = savedId;
    const reloadedDetails = await openWorkDetails(savedId);
    if (!reloadedDetails) {
      showStatus(
        "Enregistrement confirmé, mais les détails ne peuvent pas être rechargés.",
        true
      );
      return;
    }
    if (!relatedValuesMatch(reloadedDetails, relatedToSave)) {
      showStatus(
        "Le livre est enregistré, mais les informations des éditions, exemplaires, lectures, notes ou relations relues ne correspondent pas aux valeurs envoyées.",
        true
      );
      return;
    }
    showStatus(formMode === "create" ? "Livre ajouté !" : "Modifications enregistrées.");
  } catch (error) {
    const message = error.message || "Impossible d’enregistrer le livre.";
    const editorMessage = $("editorMessage");
    if (editorMessage) {
      editorMessage.textContent = message;
      editorMessage.classList.add("is-error");
    } else {
      showStatus(message, true);
    }
    console.error("Saving work failed", error);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

async function deleteWork(id) {
  if (accessLevel !== "edit" || !confirm("Supprimer cette œuvre ?")) return;

  try {
    const result = await editRequest("works_delete", accessPassword, null, id);
    if (result.deleted !== id) {
      throw new Error("La fonction n’a pas confirmé la suppression de cette œuvre.");
    }
    if (!await loadWorks()) {
      showStatus("Suppression effectuée, mais impossible de recharger la bibliothèque.", true);
      return;
    }
    if (works.some((work) => work.id === id)) {
      throw new Error("L’œuvre supprimée apparaît encore dans la liste après rechargement.");
    }
    if (selectedWorkId === id) closeWorkDetails();
    showStatus("Œuvre supprimée.");
  } catch (error) {
    showStatus(error.message || "Impossible de supprimer l’œuvre.", true);
    console.error("works_delete failed", error);
  }
}

$("logoutButton").addEventListener("click", logout);
document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
  button.addEventListener("click", toggleTheme);
});
$("resetFiltersButton").addEventListener("click", resetWorkFilters);
$("clearTagFiltersButton").addEventListener("click", clearTagFilterSelection);
$("tagFilterSearch").addEventListener("input", renderTagFilterOptions);
$("tagFilterMode").addEventListener("change", () => {
  tagFilterMode = $("tagFilterMode").value;
  renderWorks();
});
$("tagFilterOptions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-tag-filter-id]");
  if (!button) return;
  const tagId = button.dataset.tagFilterId;
  if (selectedFilterTagIds.has(tagId)) selectedFilterTagIds.delete(tagId);
  else selectedFilterTagIds.add(tagId);
  renderTagFilterOptions();
  renderWorks();
});
$("workGrid").addEventListener("click", handleWorkCardClick);
$("workGrid").addEventListener("keydown", handleWorkCardKeydown);

document.addEventListener("change", (event) => {
  for (const [positiveId, negativeId] of [
    ["is_owned", "is_not_owned"],
    ["is_read", "is_not_read"]
  ]) {
    if (event.target.id === positiveId && event.target.checked) $(negativeId).checked = false;
    if (event.target.id === negativeId && event.target.checked) $(positiveId).checked = false;
  }
  if (["is_read", "is_not_read", "is_consulted"].includes(event.target.id) && event.target.checked) {
    for (const id of ["is_read", "is_not_read", "is_consulted"]) {
      if (id !== event.target.id) $(id).checked = false;
    }
  }
});

document.addEventListener("mousedown", (event) => {
  if (event.target.closest("[data-rich-command]")) event.preventDefault();
});

document.addEventListener("paste", (event) => {
  const editor = event.target.closest("[data-rich-editor]");
  if (!editor) return;
  event.preventDefault();
  const html = event.clipboardData?.getData("text/html");
  const text = event.clipboardData?.getData("text/plain") || "";
  const safeHTML = html
    ? sanitizeRichText(html)
    : escapeHTML(text).replace(/\r\n?|\n/g, "<br>");
  editor.focus();
  document.execCommand("insertHTML", false, safeHTML);
});

document.addEventListener("drop", (event) => {
  const editor = event.target.closest("[data-rich-editor]");
  if (!editor) return;
  event.preventDefault();
  const text = event.dataTransfer?.getData("text/plain") || "";
  editor.focus();
  document.execCommand("insertText", false, text);
});

document.addEventListener("click", async (event) => {
  const target = event.target;
  const richTextTool = target.closest("[data-rich-command]");
  if (richTextTool) {
    const editor = richTextTool.closest(".rich-text-field")
      ?.querySelector("[data-rich-editor]");
    executeRichTextCommand(editor, richTextTool.dataset.richCommand);
    return;
  }

  if (!target.closest("#authorAutocomplete")) closeAuthorSuggestions();

  const authorSuggestion = target.closest("[data-author-suggestion]");
  if (authorSuggestion) {
    const author = authorSuggestions.find((item) =>
      item.id === authorSuggestion.dataset.authorSuggestion
    );
    if (author) selectAuthorSuggestion(author);
    return;
  }

  const addRelatedButton = target.closest("[data-add-related]");
  if (addRelatedButton && accessLevel === "edit") {
    const type = addRelatedButton.dataset.addRelated;
    if (!Object.prototype.hasOwnProperty.call(relatedEditor, type)) return;
    relatedEditor = readRelatedEditorFromDom();
    relatedEditor[type].push(newRelatedRecord(type));
    renderRelatedEditors();
    return;
  }

  const removeRelatedButton = target.closest("[data-remove-related]");
  if (removeRelatedButton && accessLevel === "edit") {
    const type = removeRelatedButton.dataset.removeRelated;
    const recordId = removeRelatedButton.dataset.recordId;
    if (!Object.prototype.hasOwnProperty.call(relatedEditor, type)) return;
    relatedEditor = readRelatedEditorFromDom();
    if (
      type === "editions" &&
      relatedEditor.copies.some((copy) => copy.edition_id === recordId) &&
      !confirm("Retirer cette édition supprimera aussi ses exemplaires. Continuer ?")
    ) {
      renderRelatedEditors();
      return;
    }
    relatedEditor[type] = relatedEditor[type].filter((item) => item.id !== recordId);
    if (type === "editions") {
      const removedCopyIds = relatedEditor.copies
        .filter((copy) => copy.edition_id === recordId)
        .map((copy) => copy.id);
      relatedEditor.copies = relatedEditor.copies
        .filter((copy) => copy.edition_id !== recordId);
      relatedEditor.reading_sessions = relatedEditor.reading_sessions.map((session) =>
        removedCopyIds.includes(session.copy_id) ? { ...session, copy_id: null } : session
      );
    } else if (type === "copies") {
      relatedEditor.reading_sessions = relatedEditor.reading_sessions.map((session) =>
        session.copy_id === recordId ? { ...session, copy_id: null } : session
      );
    } else if (type === "reading_sessions") {
      relatedEditor.notes = relatedEditor.notes.map((note) =>
        note.reading_session_id === recordId
          ? { ...note, reading_session_id: null }
          : note
      );
    }
    renderRelatedEditors();
    return;
  }

  if (target.closest("#addAuthor")) await addAuthorFromInput();

  if (target.closest("#addWorkTag") && accessLevel === "edit") {
    const tag = availableTags.find((item) => item.id === $("tagSelect").value);
    if (!tag) {
      showTagStatus("Choisis un tag dans la liste.", true);
      return;
    }
    if (!selectedTags.some((item) => item.id === tag.id)) {
      selectedTags.push(tag);
      tagsEdited = true;
      renderSelectedTags();
      showTagStatus("");
    }
    $("tagSelect").value = "";
  }

  if (target.closest("#createWorkTag")) {
    if (accessLevel !== "edit") return;
    const name = $("newTagName").value.trim();
    const category = $("newTagCategory").value;
    if (!name) {
      showTagStatus("Saisis le nom du tag.", true);
      return;
    }
    if (!["genre", "theme", "place", "period"].includes(category)) {
      showTagStatus("Choisis une catégorie valide pour le tag.", true);
      return;
    }

    const button = $("createWorkTag");
    button.disabled = true;
    try {
      const result = await editRequest(
        "tags_create",
        accessPassword,
        null,
        null,
        { name, category }
      );
      if (
        !result.tag ||
        typeof result.tag.id !== "string" ||
        result.tag.name !== name ||
        result.tag.category !== category
      ) {
        throw new Error("La fonction n’a pas confirmé la création ou la réutilisation du tag.");
      }

      let refreshError = "";
      try {
        await loadTags();
      } catch (error) {
        refreshError = error.message;
        if (!availableTags.some((tag) => tag.id === result.tag.id)) {
          availableTags.push(result.tag);
        }
        console.error("Refreshing tags after creation failed", error);
      }

      if (!availableTags.some((tag) => tag.id === result.tag.id)) {
        availableTags.push(result.tag);
      }
      renderTagOptions();
      if (!selectedTags.some((tag) => tag.id === result.tag.id)) {
        selectedTags.push(result.tag);
        tagsEdited = true;
        renderSelectedTags();
      }
      $("newTagName").value = "";
      $("newTagCategory").value = "";
      if (result.created === false) {
        showTagStatus(
          `Ce tag existait déjà dans cette catégorie. Il a été réutilisé et ajouté à la fiche. Enregistre le livre pour sauvegarder son association.${refreshError
            ? ` La liste n’a pas pu être actualisée : ${refreshError}`
            : ""}`,
          Boolean(refreshError)
        );
      } else {
        showTagStatus(
          `Tag créé et ajouté à la fiche. Enregistre le livre pour sauvegarder son association.${refreshError
            ? ` La liste n’a pas pu être actualisée : ${refreshError}`
            : ""}`,
          Boolean(refreshError)
        );
      }
    } catch (error) {
      showTagStatus(error.message || "Impossible de créer le tag.", true);
      console.error("tags_create failed", error);
    } finally {
      button.disabled = false;
    }
  }

  const removeTag = target.closest("[data-remove-tag]");
  if (removeTag && accessLevel === "edit") {
    selectedTags.splice(Number(removeTag.dataset.removeTag), 1);
    tagsEdited = true;
    renderSelectedTags();
  }

  if (target.closest("#cancelWorkEditButton") && accessLevel === "edit") {
    const form = $("workForm");
    if (form?.dataset.mode === "create") closeWorkDetails();
    else if (form) openWorkDetails($("workId").value);
  }
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-rich-editor]")) {
    event.target.removeAttribute("aria-invalid");
    return;
  }
  if (event.target.id !== "authorName") return;
  selectedAuthorSuggestion = null;
  updateAuthorSuggestions(event.target.value);
});

document.addEventListener("keydown", async (event) => {
  const richTextEditor = event.target.closest("[data-rich-editor]");
  if (richTextEditor && (event.ctrlKey || event.metaKey)) {
    const key = event.key.toLowerCase();
    const command = key === "b"
      ? "bold"
      : key === "i"
      ? "italic"
      : key === "u"
      ? "underline"
      : key === "z" && event.shiftKey
      ? "redo"
      : key === "z"
      ? "undo"
      : key === "y"
      ? "redo"
      : key === "x" && event.shiftKey
      ? "strikeThrough"
      : null;
    if (command) {
      event.preventDefault();
      executeRichTextCommand(richTextEditor, command);
    }
    return;
  }
  if (event.target.id !== "authorName") return;
  if (event.key === "Escape") {
    if (authorSuggestions.length) {
      event.preventDefault();
      closeAuthorSuggestions();
    }
    return;
  }
  if (event.key === "ArrowDown" && authorSuggestions.length) {
    event.preventDefault();
    setActiveAuthorSuggestion(activeAuthorSuggestionIndex + 1);
    return;
  }
  if (event.key === "ArrowUp" && authorSuggestions.length) {
    event.preventDefault();
    setActiveAuthorSuggestion(
      activeAuthorSuggestionIndex < 0
        ? authorSuggestions.length - 1
        : activeAuthorSuggestionIndex - 1,
    );
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    if (authorSuggestions.length) {
      selectAuthorSuggestion(
        authorSuggestions[activeAuthorSuggestionIndex < 0
          ? 0
          : activeAuthorSuggestionIndex],
      );
      return;
    }
    await addAuthorFromInput();
  }
});

let detailsPositionFrame = 0;
window.addEventListener("resize", () => {
  if (detailsPositionFrame) cancelAnimationFrame(detailsPositionFrame);
  detailsPositionFrame = requestAnimationFrame(() => {
    detailsPositionFrame = 0;
    positionWorkDetailsInGrid();
  });
});

[
  "search",
  "workTypeFilter",
  "priorityFilter",
  "ownershipFilter",
  "readingStatusFilter",
  "workSort"
].forEach((id) => {
  $(id).addEventListener("input", renderWorks);
  $(id).addEventListener("change", renderWorks);
});
