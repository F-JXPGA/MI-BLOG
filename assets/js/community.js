import { getSupabaseClient, isSupabaseConfigured } from "./supabase-client.js";

const panel = document.querySelector(".community-panel");
const tableName = panel.dataset.table;
const postKind = panel.dataset.kind;
const authForm = document.querySelector("#auth-form");
const emailInput = document.querySelector("#auth-email");
const usernameField = document.querySelector("#username-field");
const usernameInput = document.querySelector("#auth-username");
const passwordInput = document.querySelector("#auth-password");
const authTitle = document.querySelector("#auth-title");
const authDescription = document.querySelector("#auth-description");
const authPanel = document.querySelector(".auth-panel");
const authSubmit = document.querySelector("#auth-submit");
const authToggle = document.querySelector("#auth-toggle");
const authResend = document.querySelector("#auth-resend");
const authStatus = document.querySelector("#auth-status");
const signedInPanel = document.querySelector("#community-signed-in");
const currentUserLabel = document.querySelector("#community-user");
const signOutButton = document.querySelector("#sign-out");
const postForm = document.querySelector("#community-form");
const postAs = document.querySelector("#post-as");
const postContent = document.querySelector("#post-content");
const postFooter = postForm.querySelector(".form-footer");
const postSubmit = document.querySelector("#post-submit");
const postStatus = document.querySelector("#post-status");
const commentGuestComposer = document.querySelector("#comment-guest-composer");
const commentGuestInput = document.querySelector("#comment-guest-input");
const entriesList = document.querySelector("#entries-list");
const deletedEntriesList = document.querySelector("#deleted-entries-list");
const activeEntryCount = document.querySelector("#active-entry-count");
const entryCount = document.querySelector("#entry-count");
const drawerEntryCount = document.querySelector("#drawer-entry-count");
const commentsDrawer = document.querySelector("#comments-drawer");
const commentsDrawerToggle = document.querySelector("#comments-drawer-toggle");
const commentsDrawerClose = document.querySelector("#comments-drawer-close");
const commentsDrawerBackdrop = document.querySelector("#comments-drawer-backdrop");
const messageHistoryButton = document.querySelector("#message-history-button");
const commentsDrawerTitle = document.querySelector("#comments-drawer-title");
const messagesPagination = document.querySelector("#messages-pagination");
const loadMoreMessages = document.querySelector("#load-more-messages");
const replyingTo = document.querySelector("#replying-to");
const cancelReply = document.querySelector("#cancel-reply");
const isMessagePanel = postKind === "mensaje";

let supabase;
let signupMode = false;
let currentUser;
let currentUsername;
let currentIsAdmin = false;
const isCommentsPanel = tableName === "comments";
let replyParent = null;
let authRequested = false;
let entriesById = new Map();
let activeInlineReply = null;
let loadedEntries = [];
let displayedRootCount = 0;
let totalRootCount = 0;
const messagePageSize = 10;
let messageLoadVersion = 0;
const expandedThreads = new Set();
let commentsDrawerMode = "history";
const messageHistoryDraftKey = "community-message-draft";
let messageHistoryDraft = sessionStorage.getItem(messageHistoryDraftKey) || crypto.randomUUID();
let messageHistoryValue = "";
let publishedHistoryByDraft = new Map();
sessionStorage.setItem(messageHistoryDraftKey, messageHistoryDraft);

function readLocalMessageHistory() {
  try {
    return JSON.parse(localStorage.getItem("community-message-history") || "[]");
  } catch {
    return [];
  }
}

function saveLocalMessageHistory(history) {
  localStorage.setItem("community-message-history", JSON.stringify(history.slice(-5000)));
}

async function recordMessageEdit(action, character, position, content) {
  const change = {
    draft_id: messageHistoryDraft,
    author_id: currentUser?.id ?? null,
    username: currentUsername || "Usuario",
    action,
    character,
    position,
    content,
    created_at: new Date().toISOString(),
  };
  const history = readLocalMessageHistory();
  history.push(change);
  saveLocalMessageHistory(history);

  if (!supabase || !currentUser) return;
  await supabase.from("comment_edit_history").insert({
    draft_id: change.draft_id,
    author_id: change.author_id,
    username: change.username,
    action: change.action,
    character: change.character,
    position: change.position,
    content: change.content,
  });
}

function trackMessageChanges(previous, current) {
  let start = 0;
  while (start < previous.length && start < current.length && previous[start] === current[start]) start++;

  let previousEnd = previous.length;
  let currentEnd = current.length;
  while (previousEnd > start && currentEnd > start && previous[previousEnd - 1] === current[currentEnd - 1]) {
    previousEnd--;
    currentEnd--;
  }

  if (previousEnd > start) {
    for (let index = previousEnd - 1; index >= start; index--) {
      void recordMessageEdit("eliminar", previous[index], index + 1, previous.slice(0, index));
    }
  }

  if (currentEnd > start) {
    const added = current.slice(start, currentEnd);
    [...added].forEach((character, offset) => {
      void recordMessageEdit(
        "escribir",
        character,
        start + offset + 1,
        current.slice(0, start + offset + 1),
      );
    });
  }
}

async function renderMessageHistory() {
  const localHistory = readLocalMessageHistory();
  let serverHistory = [];
  if (supabase && currentUser) {
    const query = supabase
      .from("comment_edit_history")
      .select("draft_id, author_id, username, action, character, position, content, created_at")
      .order("created_at", { ascending: true });
    if (!currentIsAdmin) query.eq("author_id", currentUser.id);
    const { data, error } = await query;
    if (!error) serverHistory = data ?? [];
  }

  const history = [...serverHistory, ...localHistory.filter((event) =>
    !serverHistory.some((serverEvent) =>
      serverEvent.draft_id === event.draft_id &&
      serverEvent.action === event.action &&
      serverEvent.character === event.character &&
      serverEvent.position === event.position &&
      serverEvent.content === event.content,
    ),
  )].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  deletedEntriesList.replaceChildren();
  if (history.length === 0) {
    deletedEntriesList.append(makeEmptyMessage("No hay cambios registrados."));
    return;
  }

  const eventsByDraft = new Map();
  history.forEach((event) => {
    if (!eventsByDraft.has(event.draft_id)) eventsByDraft.set(event.draft_id, []);
    eventsByDraft.get(event.draft_id).push(event);
  });

  [...eventsByDraft.values()]
    .sort((a, b) => {
      const aLatest = a[a.length - 1]?.created_at ?? a[0]?.created_at;
      const bLatest = b[b.length - 1]?.created_at ?? b[0]?.created_at;
      return new Date(bLatest).getTime() - new Date(aLatest).getTime();
    })
    .forEach((events) => {
      const item = document.createElement("article");
      item.className = "message-history-entry";

      const headerRow = document.createElement("div");
      headerRow.className = "message-history-header-row";
      const header = document.createElement("strong");
      header.className = "message-history-header";
      const firstEventTime = new Intl.DateTimeFormat("es", {
        dateStyle: "medium",
        timeStyle: "medium",
      }).format(new Date(events[0].created_at));
      header.textContent = `${events[0].username || "Usuario"} · ${firstEventTime}`;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "message-history-toggle";
      toggle.textContent = "+";
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Expandir historial de este mensaje");
      headerRow.append(header, toggle);
      item.append(headerRow);

      const changes = document.createElement("div");
      changes.className = "message-history-changes";
      changes.hidden = true;
      toggle.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!expanded));
        toggle.textContent = expanded ? "+" : "−";
        toggle.setAttribute("aria-label", expanded
          ? "Expandir historial de este mensaje"
          : "Minimizar historial de este mensaje");
        changes.hidden = expanded;
      });

      let lastSnapshot = "";
      events.forEach((event) => {
        const snapshot = event.content;
        if (snapshot === lastSnapshot) return;
        lastSnapshot = snapshot;
        const change = document.createElement("span");
        change.className = "message-history-change";
        change.textContent = snapshot || "(vacío)";
        changes.append(change);
      });
      item.append(changes);

      deletedEntriesList.append(item);
    });
}

async function loadPublishedMessageHistory(entries) {
  publishedHistoryByDraft = new Map();
  const draftIds = [...new Set(entries.map((entry) => entry.draft_id).filter(Boolean))];
  if (draftIds.length === 0) return;

  let events = readLocalMessageHistory().filter((event) => draftIds.includes(event.draft_id));
  if (supabase && currentUser) {
    const { data, error } = await supabase
      .from("comment_edit_history")
      .select("draft_id, username, action, character, position, content, created_at")
      .in("draft_id", draftIds);
    if (!error) {
      const serverEvents = data ?? [];
      events = [...events.filter((localEvent) =>
        !serverEvents.some((serverEvent) =>
          serverEvent.draft_id === localEvent.draft_id &&
          serverEvent.action === localEvent.action &&
          serverEvent.character === localEvent.character &&
          serverEvent.position === localEvent.position &&
          serverEvent.content === localEvent.content
        ),
      ), ...serverEvents];
    }
  }

  events.forEach((event) => {
    if (!publishedHistoryByDraft.has(event.draft_id)) publishedHistoryByDraft.set(event.draft_id, []);
    publishedHistoryByDraft.get(event.draft_id).push(event);
  });
  publishedHistoryByDraft.forEach((draftEvents) => {
    draftEvents.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  });
}

function makePublishedHistoryButton(entry, article) {
  const events = publishedHistoryByDraft.get(entry.draft_id) ?? [];
  const hasChanges = events.some((event) => event.action === "escribir" || event.action === "eliminar");
  if (!hasChanges) return;

  const historyButton = document.createElement("button");
  historyButton.type = "button";
  historyButton.className = "published-message-history-button";
  historyButton.textContent = "↶";
  historyButton.title = "Ver historial de cambios";
  historyButton.setAttribute("aria-label", "Ver historial de cambios");
  historyButton.setAttribute("aria-expanded", "false");

  const historyPanel = document.createElement("div");
  historyPanel.className = "published-message-history";
  historyPanel.hidden = true;

  let lastSnapshot = "";
  events.forEach((event) => {
    if (event.action === "enviar" || event.content === lastSnapshot) return;
    lastSnapshot = event.content;
    const line = document.createElement("span");
    line.textContent = event.content || "(vacío)";
    historyPanel.append(line);
  });

  historyButton.addEventListener("click", () => {
    const expanded = historyButton.getAttribute("aria-expanded") === "true";
    historyButton.setAttribute("aria-expanded", String(!expanded));
    historyButton.textContent = expanded ? "↶" : "−";
    historyPanel.hidden = expanded;
  });
  article.append(historyButton, historyPanel);
}

function setCommentsDrawer(open) {
  if (!isCommentsPanel || !commentsDrawer) return;
  if (!currentIsAdmin && open) return;
  commentsDrawer.hidden = !open;
  if (commentsDrawerBackdrop) commentsDrawerBackdrop.hidden = !open;
  commentsDrawerToggle?.setAttribute("aria-expanded", String(open));
  messageHistoryButton?.setAttribute("aria-expanded", String(open));
  commentsDrawer.classList.toggle("is-open", open);
  document.body.classList.toggle("comments-drawer-open", open);
  if (open && commentsDrawerMode === "history") void renderMessageHistory();
}

function showDeletedComments() {
  commentsDrawerMode = "deleted";
  if (commentsDrawerTitle) commentsDrawerTitle.textContent = "Comentarios eliminados";
  if (!deletedEntriesList) return;
  void loadEntries();
}

function showMessageHistory() {
  commentsDrawerMode = "history";
  if (commentsDrawerTitle) commentsDrawerTitle.textContent = "Historial de escritura";
}

if (isCommentsPanel) {
  commentsDrawerToggle?.addEventListener("click", () => {
    showDeletedComments();
    setCommentsDrawer(commentsDrawer.hidden);
  });
  messageHistoryButton?.addEventListener("click", () => {
    showMessageHistory();
    setCommentsDrawer(commentsDrawer.hidden);
  });
  commentsDrawerClose?.addEventListener("click", () => setCommentsDrawer(false));
  commentsDrawerBackdrop?.addEventListener("click", () => setCommentsDrawer(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setCommentsDrawer(false);
  });
}

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

function setAuthMode(isSignup) {
  signupMode = isSignup;
  authResend.hidden = true;
  usernameField.hidden = !signupMode;
  usernameInput.required = signupMode;
  passwordInput.autocomplete = signupMode ? "new-password" : "current-password";
  authTitle.textContent = signupMode ? "Crear una cuenta" : "Inicia sesión";
  authDescription.textContent = signupMode
    ? "Tu cuenta servirá para participar en Comentarios y Mensajes."
    : `Usa tu cuenta para ${postKind === "comentario" ? "comentar y responder." : "publicar y responder mensajes."}`;
  authSubmit.textContent = signupMode ? "Crear cuenta" : "Iniciar sesión";
  authToggle.textContent = signupMode
    ? "¿Ya tienes cuenta? Inicia sesión"
    : "¿Primera vez? Crear cuenta";
  setStatus(authStatus, "");
}

function clearReply() {
  replyParent = null;
  activeInlineReply?.remove();
  activeInlineReply = null;
  replyingTo.hidden = true;
  replyingTo.textContent = "";
  cancelReply.hidden = true;
  const submitLabel = postSubmit.querySelector(".message-submit-label");
  if (submitLabel) {
    submitLabel.textContent = `Publicar ${postKind}`;
    postSubmit.setAttribute("aria-label", `Publicar ${postKind}`);
  } else {
    postSubmit.textContent = `Publicar ${postKind}`;
  }
}

function entryElementId(entryId) {
  return `${tableName}-${entryId}`;
}

async function loadAuthorRoles(entries) {
  const authorIds = [...new Set(entries.map((entry) => entry.author_id).filter(Boolean))];
  if (authorIds.length === 0) return;
  const adminIds = new Set(
    currentIsAdmin && authorIds.includes(currentUser?.id)
      ? [currentUser.id]
      : [],
  );
  entries.forEach((entry) => {
    entry.is_admin = Boolean(entry.author_id && adminIds.has(entry.author_id));
  });
}

function makeEntry(entry, childrenByParent = new Map(), ancestors = new Set()) {
  if (ancestors.has(entry.id)) return document.createDocumentFragment();
  const nextAncestors = new Set(ancestors).add(entry.id);
  const article = document.createElement("article");
  article.className = "comment";
  article.id = entryElementId(entry.id);
  article.tabIndex = -1;

  if (entry.parent_id !== null) {
    const parentEntry = entriesById.get(entry.parent_id);
    if (parentEntry) {
      const replyContext = document.createElement("a");
      replyContext.className = "reply-context";
      replyContext.href = `#${entryElementId(parentEntry.id)}`;
      replyContext.textContent = `↪ Respuesta a @${parentEntry.username}`;
      article.append(replyContext);
    }
  }

  const avatar = document.createElement("span");
  avatar.className = "comment-avatar";
  avatar.textContent = entry.username
    ? entry.username.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()
    : "?";
  avatar.setAttribute("aria-hidden", "true");
  article.append(avatar);

  const meta = document.createElement("div");
  meta.className = "comment-meta";
  const username = document.createElement("strong");
  username.className = "comment-name";
  if (entry.deleted_at) username.classList.add("is-deleted-name");
  username.textContent = entry.username;
  if (entry.is_admin) {
    const moderatorBadge = document.createElement("span");
    moderatorBadge.className = "moderator-badge";
    moderatorBadge.textContent = "Moderador";
    meta.append(username, moderatorBadge);
  } else {
    meta.append(username);
  }
  const date = document.createElement("time");
  date.className = "comment-date";
  date.dateTime = entry.created_at;
  date.textContent = new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(
    new Date(entry.created_at),
  );
  meta.append(date);

  const content = document.createElement("p");
  content.className = "comment-content";
  content.classList.add("is-collapsed");
  content.textContent = entry.content;
  if (entry.deleted_at) article.classList.add("is-deleted");
  article.append(meta, content);

  makePublishedHistoryButton(entry, article);

  if (entry.deleted_at) {
    const timeline = document.createElement("p");
    timeline.className = "deleted-timeline";
    const created = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.created_at));
    const deleted = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.deleted_at));
    timeline.textContent = `Escrito: ${created} · Eliminado: ${deleted}`;
    article.append(timeline);
  }

  let deletedRevealButton = null;
  if (entry.deleted_at && currentIsAdmin) {
    deletedRevealButton = document.createElement("button");
    deletedRevealButton.type = "button";
    deletedRevealButton.className = "deleted-reveal-button";
    deletedRevealButton.textContent = "▼";
    deletedRevealButton.title = "Mostrar mensaje eliminado";
    deletedRevealButton.setAttribute("aria-label", "Mostrar mensaje eliminado");
    deletedRevealButton.setAttribute("aria-expanded", "false");
    deletedRevealButton.addEventListener("click", () => {
      const shown = article.classList.toggle("show-deleted-content");
      deletedRevealButton.textContent = shown ? "▲" : "▼";
      deletedRevealButton.title = shown ? "Contraer mensaje eliminado" : "Mostrar mensaje eliminado";
      deletedRevealButton.setAttribute("aria-label", shown ? "Contraer mensaje eliminado" : "Mostrar mensaje eliminado");
      deletedRevealButton.setAttribute("aria-expanded", String(shown));
    });
    article.append(deletedRevealButton);
  }

  let moderationButton = null;
  if (currentIsAdmin) {
    moderationButton = document.createElement("button");
    moderationButton.type = "button";
    moderationButton.className = entry.deleted_at ? "restore-button" : "delete-button";
    moderationButton.textContent = entry.deleted_at ? "Restaurar" : "Eliminar";
    moderationButton.addEventListener("click", () => setEntryDeleted(entry, !entry.deleted_at));
  }

  const readMoreButton = document.createElement("button");
  readMoreButton.className = "comment-read-more";
  readMoreButton.type = "button";
  readMoreButton.textContent = "Leer más";
  readMoreButton.setAttribute("aria-expanded", "false");
  readMoreButton.hidden = true;
  readMoreButton.addEventListener("click", () => {
    const expanded = content.classList.toggle("is-expanded");
    readMoreButton.textContent = expanded ? "Leer menos" : "Leer más";
    readMoreButton.setAttribute("aria-expanded", String(expanded));
  });
  requestAnimationFrame(() => {
    readMoreButton.hidden = content.scrollHeight <= content.clientHeight + 1;
    if (!readMoreButton.hidden && !readMoreButton.isConnected) actions.append(readMoreButton);
  });

  const replyButton = document.createElement("button");
  replyButton.className = "reply-button";
  replyButton.type = "button";
  replyButton.textContent = "Responder";
  replyButton.addEventListener("click", () => {
    if (isMessagePanel) {
      if (currentUser) {
        openMessageReply(entry, replyButton);
      } else {
        replyParent = entry;
        authRequested = true;
        authPanelVisibility(true);
        setStatus(authStatus, "Inicia sesión para responder a este mensaje.");
        emailInput.focus();
      }
      return;
    }

    replyParent = entry;
    replyingTo.textContent = `Respondiendo a ${entry.username}`;
    replyingTo.hidden = false;
    cancelReply.hidden = false;
    postSubmit.textContent = `Publicar respuesta`;
    postContent.focus();
  });
  const actions = document.createElement("div");
  actions.className = "comment-actions-footer";
  if (!readMoreButton.hidden) actions.append(readMoreButton);
  if (moderationButton) actions.append(moderationButton);
  if (!isMessagePanel || currentUser) actions.append(replyButton);
  article.append(actions);

  const nestedEntries = childrenByParent.get(entry.id) ?? [];
  if (nestedEntries.length > 0) {
    const nested = document.createElement("div");
    nested.className = "comment-children";
    if (isMessagePanel) {
      nested.hidden = !expandedThreads.has(entry.id);
      const responseCount = countDescendants(entry.id, childrenByParent);
      const toggleReplies = document.createElement("button");
      toggleReplies.className = "thread-toggle";
      toggleReplies.type = "button";
      toggleReplies.textContent = nested.hidden
        ? `Ver ${responseCount} ${responseCount === 1 ? "respuesta" : "respuestas"}`
        : "Ocultar respuestas";
      toggleReplies.setAttribute("aria-expanded", String(!nested.hidden));
      toggleReplies.addEventListener("click", () => {
        nested.hidden = !nested.hidden;
        if (nested.hidden) expandedThreads.delete(entry.id);
        else expandedThreads.add(entry.id);
        toggleReplies.textContent = nested.hidden
          ? `Ver ${responseCount} ${responseCount === 1 ? "respuesta" : "respuestas"}`
          : "Ocultar respuestas";
        toggleReplies.setAttribute("aria-expanded", String(!nested.hidden));
      });
      article.append(toggleReplies);
    }
    for (const child of nestedEntries) {
      nested.append(makeEntry(child, childrenByParent, nextAncestors));
    }
    article.append(nested);
  }

  return article;
}

function openMessageReply(entry, replyButton) {
  if (activeInlineReply?.dataset.parentId === String(entry.id)) {
    clearReply();
    return;
  }

  clearReply();
  replyParent = entry;
  const form = document.createElement("form");
  form.className = "inline-reply-form";
  form.dataset.parentId = String(entry.id);

  const label = document.createElement("label");
  label.textContent = `Respondiendo a @${entry.username}`;
  const textarea = document.createElement("textarea");
  textarea.name = "content";
  textarea.rows = 3;
  textarea.maxLength = 1000;
  textarea.required = true;
  textarea.placeholder = "Escribe tu respuesta...";
  label.append(textarea);

  const footer = document.createElement("div");
  footer.className = "inline-reply-actions";
  const cancel = document.createElement("button");
  cancel.className = "cancel-reply";
  cancel.type = "button";
  cancel.textContent = "Cancelar";
  cancel.addEventListener("click", clearReply);
  const submit = document.createElement("button");
  submit.className = "submit-button";
  submit.type = "submit";
  submit.textContent = "Publicar respuesta";
  footer.append(cancel, submit);

  const status = document.createElement("p");
  status.className = "form-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  form.append(label, footer, status);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const content = textarea.value.trim();
    if (!currentUser || !content) return;

    submit.disabled = true;
    setStatus(status, "Publicando respuesta…");
    try {
      let { error } = await supabase.from(tableName).insert({
        parent_id: entry.id,
        username: currentUsername,
        content,
        author_id: currentUser.id,
        draft_id: messageHistoryDraft,
      });
      if (error?.message?.includes("draft_id")) {
        ({ error } = await supabase.from(tableName).insert({
          parent_id: entry.id,
          username: currentUsername,
          content,
          author_id: currentUser.id,
        }));
      }
      if (error) throw error;
      let rootId = entry.id;
      let parentId = entry.parent_id;
      while (parentId !== null) {
        const parentEntry = entriesById.get(parentId);
        if (!parentEntry) break;
        rootId = parentEntry.id;
        parentId = parentEntry.parent_id;
      }
      expandedThreads.add(rootId);
      clearReply();
      await loadEntries();
      setStatus(postStatus, "Tu respuesta se publicó.");
    } catch (error) {
      setStatus(status, `No se pudo publicar la respuesta: ${error.message}`, true);
    } finally {
      submit.disabled = false;
    }
  });

  activeInlineReply = form;
  replyButton.after(form);
  textarea.focus();
}

function countDescendants(entryId, childrenByParent, ancestors = new Set()) {
  if (ancestors.has(entryId)) return 0;
  const nextAncestors = new Set(ancestors).add(entryId);
  const children = childrenByParent.get(entryId) ?? [];
  return children.reduce(
    (total, child) => total + 1 + countDescendants(child.id, childrenByParent, nextAncestors),
    0,
  );
}

async function loadMessageThreadReplies(rootIds) {
  const entries = [];
  let parentIds = rootIds;

  while (parentIds.length > 0) {
    const nextParentIds = [];
    for (let index = 0; index < parentIds.length; index += 100) {
      const parentBatch = parentIds.slice(index, index + 100);
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from(tableName)
          .select(currentUser
            ? "id, parent_id, username, content, created_at, author_id, deleted_at, draft_id"
            : "id, parent_id, username, content, created_at, author_id")
          .in("parent_id", parentBatch)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        entries.push(...data);
        nextParentIds.push(...data.map((entry) => entry.id));
        if (data.length < 1000) break;
        offset += 1000;
      }
    }
    parentIds = nextParentIds;
  }

  return entries;
}

async function setEntryDeleted(entry, deleted) {
  if (!currentIsAdmin) return;
  const { error } = await supabase
    .from(tableName)
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq("id", entry.id);
  if (error) {
    setStatus(postStatus, `No se pudo ${deleted ? "eliminar" : "restaurar"}: ${error.message}`, true);
    return;
  }
  await loadEntries();
}

async function loadEntries() {
  if (isMessagePanel) {
    await loadMessageEntries();
    return;
  }

  const commentsColumns = currentUser
    ? "id, parent_id, username, content, created_at, author_id, deleted_at, draft_id"
    : "id, parent_id, username, content, created_at, author_id";
  let { data, error } = await supabase
    .from(tableName)
    .select(commentsColumns)
    .order("created_at", { ascending: true });
  if (error?.message?.includes("draft_id")) {
    ({ data, error } = await supabase
      .from(tableName)
      .select("id, parent_id, username, content, created_at, author_id, deleted_at")
      .order("created_at", { ascending: true }));
  }

  if (error) {
    setStatus(postStatus, `No se pudieron cargar ${postKind}s: ${error.message}`, true);
    return;
  }
  await loadAuthorRoles(data ?? []);
  await loadPublishedMessageHistory(data ?? []);

  entriesList.replaceChildren();
  if (deletedEntriesList) deletedEntriesList.replaceChildren();

  if (isCommentsPanel) {
    const activeData = data.filter((entry) => !entry.deleted_at);
    const deletedData = data
      .filter((entry) => entry.deleted_at)
      .sort((a, b) => new Date(b.deleted_at).getTime() - new Date(a.deleted_at).getTime());
    entriesById = new Map(data.map((entry) => [entry.id, entry]));
    if (activeEntryCount) activeEntryCount.textContent = String(activeData.length);
    if (entryCount) entryCount.textContent = String(deletedData.length);
    if (drawerEntryCount) drawerEntryCount.textContent = String(deletedData.length);

    if (activeData.length === 0) {
      entriesList.append(makeEmptyMessage("Aún no hay opiniones publicadas."));
    } else {
      renderEntryThreads(activeData, entriesList);
    }

    if (deletedEntriesList) {
      if (deletedData.length === 0) {
        deletedEntriesList.append(makeEmptyMessage("No hay comentarios eliminados."));
      } else {
        renderEntryThreads(deletedData, deletedEntriesList);
      }
    }
    return;
  }

  const visibleData = data.filter((entry) => !entry.deleted_at);
  entriesById = new Map(visibleData.map((entry) => [entry.id, entry]));
  if (visibleData.length === 0) {
    entriesList.append(makeEmptyMessage("Aún no hay mensajes."));
    return;
  }
  renderEntryThreads(visibleData, entriesList);
}

function makeEmptyMessage(message) {
  const empty = document.createElement("p");
  empty.className = "comments-placeholder";
  empty.textContent = message;
  return empty;
}

function renderEntryThreads(data, targetList = entriesList) {
  const childrenByParent = new Map();
  for (const entry of data) {
    if (entry.parent_id === null) continue;
    const children = childrenByParent.get(entry.parent_id) ?? [];
    children.push(entry);
    childrenByParent.set(entry.parent_id, children);
  }
  const entryIds = new Set(data.map((entry) => entry.id));
  const roots = data.filter((entry) => entry.parent_id === null || !entryIds.has(entry.parent_id));
  for (const root of roots) {
    if (isMessagePanel) {
      const descendants = [];
      const visited = new Set([root.id]);
      const pending = [...(childrenByParent.get(root.id) ?? [])].reverse();
      while (pending.length > 0) {
        const child = pending.pop();
        if (visited.has(child.id)) continue;
        visited.add(child.id);
        descendants.push(child);
        const nestedChildren = childrenByParent.get(child.id) ?? [];
        for (let index = nestedChildren.length - 1; index >= 0; index--) {
          pending.push(nestedChildren[index]);
        }
      }

      const flatThread = new Map();
      if (descendants.length > 0) flatThread.set(root.id, descendants);
      targetList.append(makeEntry(root, flatThread));
      continue;
    }

    targetList.append(makeEntry(root, childrenByParent));
  }
}

async function loadMessageEntries({ append = false } = {}) {
  const loadVersion = ++messageLoadVersion;
  const start = append ? displayedRootCount : 0;
  let [rootResult, totalResult] = await Promise.all([
    supabase
      .from(tableName)
      .select(currentUser
        ? "id, parent_id, username, content, created_at, author_id, deleted_at, draft_id"
        : "id, parent_id, username, content, created_at, author_id", { count: "exact" })
      .is("parent_id", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + messagePageSize - 1),
    supabase.from(tableName).select("id", { count: "exact", head: true }),
  ]);
  if (rootResult.error?.message?.includes("draft_id")) {
    [rootResult, totalResult] = await Promise.all([
      supabase
        .from(tableName)
        .select("id, parent_id, username, content, created_at, author_id", { count: "exact" })
        .is("parent_id", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(start, start + messagePageSize - 1),
      supabase.from(tableName).select("id", { count: "exact", head: true }),
    ]);
  }
  if (loadVersion !== messageLoadVersion) return;
  const { data: roots, count, error } = rootResult;

  if (error) {
    setStatus(postStatus, `No se pudieron cargar mensajes: ${error.message}`, true);
    return;
  }
  if (totalResult.error) {
    setStatus(postStatus, `No se pudo contar los mensajes: ${totalResult.error.message}`, true);
    return;
  }

  totalRootCount = count ?? 0;
  const totalMessageCount = totalResult.count ?? 0;
  if (!append) {
    loadedEntries = [];
    displayedRootCount = 0;
  }

  try {
    const replies = await loadMessageThreadReplies(roots.map((entry) => entry.id));
    if (loadVersion !== messageLoadVersion) return;
    loadedEntries = [...loadedEntries, ...roots, ...replies];
    await loadAuthorRoles(loadedEntries);
    await loadPublishedMessageHistory(loadedEntries);
    displayedRootCount += roots.length;
    entriesById = new Map(loadedEntries.map((entry) => [entry.id, entry]));
    entryCount.textContent = String(totalMessageCount);
    entriesList.replaceChildren();

    if (totalRootCount === 0) {
      const empty = document.createElement("p");
      empty.className = "comments-placeholder";
      empty.textContent = "Aún no hay mensajes. ¡Puedes dejar el primero!";
      entriesList.append(empty);
    } else {
      renderEntryThreads(loadedEntries);
    }
    messagesPagination.hidden = displayedRootCount >= totalRootCount;
  } catch (replyError) {
    setStatus(postStatus, `No se pudieron cargar las respuestas: ${replyError.message}`, true);
  }
}

loadMoreMessages?.addEventListener("click", async () => {
  loadMoreMessages.disabled = true;
  try {
    await loadMessageEntries({ append: true });
  } finally {
    loadMoreMessages.disabled = false;
  }
});

async function updateSignedInState(user) {
  const pendingMessageReply = isMessagePanel ? replyParent : null;
  currentUser = user;
  window.dispatchEvent(new CustomEvent("community:session-changed", {
    detail: { user: currentUser },
  }));
  replyParent = null;
  clearReply();
  replyParent = pendingMessageReply;

  if (!currentUser) {
    currentUsername = "";
    currentIsAdmin = false;
    authPanelVisibility(isCommentsPanel ? false : false);
    showCommentsAccessState(false);
    await loadEntries();
    return;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("username, is_admin")
    .eq("user_id", currentUser.id)
    .single();

  if (error) {
    setStatus(authStatus, `No se pudo cargar el perfil: ${error.message}`, true);
    authPanelVisibility(true);
    return;
  }

  currentUsername = data.username;
  currentIsAdmin = data.is_admin === true;
  currentUserLabel.textContent = `Sesión iniciada como @${currentUsername}`;
  postAs.textContent = `Publicando como @${currentUsername}`;
  authPanelVisibility(false);
  showCommentsAccessState(currentIsAdmin);
  await loadEntries();
  if (pendingMessageReply) {
    const entry = entriesById.get(pendingMessageReply.id);
    const article = document.getElementById(entryElementId(pendingMessageReply.id));
    const replyButton = article?.querySelector(".reply-button");
    if (entry && replyButton) openMessageReply(entry, replyButton);
  }
}

function showCommentsAccessState(isAdmin) {
  if (!isCommentsPanel) return;
  if (commentsDrawerToggle) commentsDrawerToggle.hidden = !isAdmin;
  if (messageHistoryButton) messageHistoryButton.hidden = !isAdmin;
  if (!isAdmin) {
    setCommentsDrawer(false);
    postForm.hidden = !currentUser;
    commentGuestComposer.hidden = Boolean(currentUser);
  }
}

function requestCommentAuth() {
  if (currentUser || !isCommentsPanel) return;
  authRequested = true;
  authPanelVisibility(true);
}

if (commentGuestInput) {
  commentGuestInput.addEventListener("focus", requestCommentAuth);
  commentGuestInput.addEventListener("click", requestCommentAuth);
}

postContent.addEventListener("input", () => {
  const current = postContent.value;
  const clearedCompletely = messageHistoryValue.length > 0 && current.length === 0;
  trackMessageChanges(messageHistoryValue, current);
  messageHistoryValue = current;

  if (clearedCompletely) {
    messageHistoryDraft = crypto.randomUUID();
    sessionStorage.setItem(messageHistoryDraftKey, messageHistoryDraft);
    messageHistoryValue = "";
  }
});

function authPanelVisibility(showAuth) {
  if (isMessagePanel) {
    authPanel.hidden = Boolean(currentUser) || !showAuth;
  } else {
    authPanel.hidden = !showAuth;
  }

  if (isCommentsPanel && commentGuestInput) {
    commentGuestComposer.hidden = showAuth || Boolean(currentUser);
  }
  signedInPanel.hidden = !currentUser;
  postForm.hidden = showAuth && !isMessagePanel;
  if (isMessagePanel) {
    postAs.hidden = showAuth;
    postFooter.hidden = showAuth;
    postSubmit.hidden = showAuth;
    postStatus.hidden = showAuth;
  }
}

authToggle.addEventListener("click", () => setAuthMode(!signupMode));
cancelReply.addEventListener("click", clearReply);

if (isMessagePanel) {
  postContent.addEventListener("focus", () => {
    if (currentUser) return;
    window.alert("Inicia sesión o crea una cuenta para escribir y publicar mensajes.");
    authRequested = true;
    authPanelVisibility(true);
    postContent.blur();
  });
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return;

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const username = usernameInput.value.trim();
  if (signupMode && !/^[A-Za-z0-9_.-]{3,24}$/.test(username)) {
    setStatus(authStatus, "El nombre debe tener entre 3 y 24 letras, números, puntos, guiones o guiones bajos.", true);
    return;
  }

  authSubmit.disabled = true;
  setStatus(authStatus, signupMode ? "Creando tu cuenta…" : "Iniciando sesión…");

  try {
    if (signupMode) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username } },
      });
      if (error) throw error;

      if (data.session) {
        setStatus(authStatus, "Cuenta creada. Ya puedes participar.");
      } else {
        setAuthMode(false);
        emailInput.value = email;
        passwordInput.value = "";
        authResend.hidden = false;
        setStatus(authStatus, "Cuenta creada. Revisa tu bandeja de entrada y spam, abre el enlace de confirmación y luego inicia sesión.");
      }
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed")) {
        emailInput.value = email;
        authResend.hidden = false;
        setStatus(authStatus, "Tu correo aún no está confirmado. Revisa tu bandeja de entrada y spam, o solicita otro correo de confirmación.", true);
        return;
      }
      throw error;
    }
    passwordInput.value = "";
    setStatus(authStatus, "Sesión iniciada.");
  } catch (error) {
    setStatus(authStatus, `No se pudo completar la solicitud: ${error.message}`, true);
  } finally {
    authSubmit.disabled = false;
  }
});

authResend.addEventListener("click", async () => {
  const email = emailInput.value.trim().toLowerCase();
  if (!emailInput.validity.valid || !email) {
    emailInput.reportValidity();
    setStatus(authStatus, "Escribe el mismo correo con el que creaste la cuenta.", true);
    emailInput.focus();
    return;
  }

  authResend.disabled = true;
  setStatus(authStatus, "Enviando correo de confirmación…");
  try {
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) throw error;
    setStatus(authStatus, "Solicitud enviada. Revisa tu correo y spam; después abre el enlace más reciente para confirmar la cuenta.");
  } catch (error) {
    setStatus(authStatus, `No se pudo reenviar el correo: ${error.message}`, true);
  } finally {
    authResend.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) setStatus(postStatus, `No se pudo cerrar la sesión: ${error.message}`, true);
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const content = postContent.value.trim();
  if (!currentUser || !content) return;

  postSubmit.disabled = true;
  setStatus(postStatus, `Publicando ${postKind}…`);
  try {
    const entry = {
      username: currentUsername,
      content,
      author_id: currentUser.id,
      draft_id: messageHistoryDraft,
    };
    entry.parent_id = null;

    let { error } = await supabase.from(tableName).insert(entry);
    if (error?.message?.includes("draft_id")) {
      const fallbackEntry = { username: entry.username, content: entry.content, author_id: entry.author_id, parent_id: null };
      ({ error } = await supabase.from(tableName).insert(fallbackEntry));
    }
    if (error) throw error;

    postContent.value = "";
    await recordMessageEdit("enviar", "", postContent.selectionStart, content);
    messageHistoryDraft = crypto.randomUUID();
    sessionStorage.setItem(messageHistoryDraftKey, messageHistoryDraft);
    messageHistoryValue = "";
    clearReply();
    await loadEntries();
    setStatus(postStatus, `Tu ${postKind} se publicó.`);
  } catch (error) {
    setStatus(postStatus, `No se pudo publicar ${postKind}: ${error.message}`, true);
  } finally {
    postSubmit.disabled = false;
  }
});

async function initializeCommunity() {
  if (!isSupabaseConfigured()) {
    setStatus(authStatus, "Configura la URL y la clave pública de Supabase en assets/js/config.js para iniciar sesión.", true);
    authSubmit.disabled = true;
    authToggle.disabled = true;
    authPanelVisibility(false);
    entriesList.replaceChildren();
    const message = document.createElement("p");
    message.className = "comments-placeholder";
    message.textContent = "Conecta Supabase para cargar y publicar.";
    entriesList.append(message);
    return;
  }

  try {
    supabase = await getSupabaseClient();

    supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => updateSignedInState(session?.user ?? null), 0);
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await updateSignedInState(data.session?.user ?? null);
  } catch (error) {
    setStatus(authStatus, `No se pudo conectar con Supabase: ${error.message}`, true);
  }
}

initializeCommunity();
