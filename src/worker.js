const CONTENT_REPO = "KDNMGames/BookCheef_DataBase";
const CONTENT_RELEASE_TAG = "bookcheef-content-archive-2026-11-25";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["docx","pdf","json","txt","html","htm","md","markdown","rtf","epub","png","jpg","jpeg","webp","gif","bmp","avif"]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function safeFilename(value) {
  const name = String(value || "book-file").normalize("NFKC").split(/[\\/]/).pop();
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120) || "book-file";
}

function validateStoryJson(raw) {
  const rootKeys = new Set(["format","version","title","description","author","category","age","genre","series","is_free","is_interactive","start","chapters","nodes","questions","reader_questions","footnotes","notes","footnote_style","footnoteStyle","book_content","content","cover_url","search_tags"]);
  const sceneKeys = new Set(["id","title","text","content","image_start","image_start_alt","image_end","image_end_alt","imageStart","imageStartAlt","imageEnd","imageEndAlt","choices"]);
  const choiceKeys = new Set(["label","text","target","to","buttonColor","textColor"]);
  const questionKeys = new Set(["question","answer"]);
  const footnoteKeys = new Set(["word","term","text","note","definition"]);
  const styleKeys = new Set(["title","markerColor","markerBackground","markerShape","background","textColor","borderColor","titleColor"]);
  const forbidden = new Set(["__proto__","prototype","constructor"]);
  const fail = message => { throw new Error(message); };
  const string = (value, label, max, optional = false) => {
    if (value === undefined && optional) return;
    if (typeof value !== "string" || value.length > max) fail("Некорректное поле: " + label);
  };
  const safeUrl = (value, label) => {
    if (value === undefined || value === "") return;
    string(value, label, 2048);
    if (/[\u0000-\u0020\\]/.test(value) || value.startsWith("//")) fail("Недопустимый адрес: " + label);
    if (value.startsWith("/")) {
      if (value.startsWith("/\\")) fail("Недопустимый локальный адрес: " + label);
      return;
    }
    let parsed;
    try { parsed = new URL(value); } catch { fail("Некорректный адрес: " + label); }
    if (!["http:","https:"].includes(parsed.protocol) || parsed.username || parsed.password) fail("Разрешены только безопасные HTTP(S)-адреса: " + label);
  };
  const walk = (value, depth = 0, count = { value: 0 }) => {
    if (depth > 12) fail("JSON слишком глубоко вложен.");
    if (++count.value > 20000) fail("В JSON слишком много элементов.");
    if (Array.isArray(value)) {
      if (value.length > 1000) fail("В JSON слишком много элементов.");
      for (const item of value) walk(item, depth + 1, count);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (forbidden.has(key.toLowerCase())) fail("JSON содержит запрещённое системное поле.");
      walk(child, depth + 1, count);
    }
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("JSON должен содержать объект.");
  walk(raw);
  for (const key of Object.keys(raw)) if (!rootKeys.has(key)) fail("Неизвестное поле JSON: " + key);
  if (raw.format !== undefined && raw.format !== "bookcheef-story") fail("Ожидается формат bookcheef-story.");
  if (raw.version !== undefined && ![1,2].includes(raw.version)) fail("Неподдерживаемая версия JSON.");
  for (const key of ["title","description","author","category","age","genre","series","book_content","content"]) {
    if (raw[key] !== undefined) string(raw[key], key, key === "book_content" || key === "content" ? 2000000 : key === "title" ? 300 : 5000);
  }
  for (const key of ["is_free","is_interactive"]) if (raw[key] !== undefined && typeof raw[key] !== "boolean") fail("Поле " + key + " должно быть логическим.");
  if (raw.search_tags !== undefined && (!Array.isArray(raw.search_tags) || raw.search_tags.length > 100 || raw.search_tags.some(tag => typeof tag !== "string" || tag.length > 80))) fail("Некорректные теги поиска.");
  const safeColor = value => typeof value === "string" && (/^#[0-9a-f]{3,8}$/i.test(value) || ["white","black","transparent","red","blue","gold"].includes(value.toLowerCase()));
  safeUrl(raw.cover_url, "cover_url");
  if (raw.nodes !== undefined && raw.chapters !== undefined) fail("Укажи либо nodes, либо chapters, но не оба поля.");
  const scenes = raw.nodes ?? raw.chapters;
  if (scenes !== undefined) {
    if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 500) fail("Некорректный список глав.");
    const ids = [];
    for (const [index, scene] of scenes.entries()) {
      if (!scene || typeof scene !== "object" || Array.isArray(scene)) fail("Некорректная глава.");
      for (const key of Object.keys(scene)) if (!sceneKeys.has(key)) fail("Неизвестное поле главы: " + key);
      if (scene.id !== undefined) string(scene.id, "id главы", 120);
      if (scene.title !== undefined) string(scene.title, "название главы", 300);
      const body = scene.text ?? scene.content ?? "";
      string(body, "текст главы", 500000);
      for (const key of ["image_start","image_end","imageStart","imageEnd"]) safeUrl(scene[key], key);
      for (const key of ["image_start_alt","image_end_alt","imageStartAlt","imageEndAlt"]) string(scene[key], key, 500, true);
      ids.push(String(scene.id || "chapter-" + (index + 1)));
      if (scene.choices !== undefined) {
        if (!Array.isArray(scene.choices) || scene.choices.length > 30) fail("Некорректные варианты выбора.");
        for (const choice of scene.choices) {
          if (!choice || typeof choice !== "object" || Array.isArray(choice)) fail("Некорректный вариант выбора.");
          for (const key of Object.keys(choice)) if (!choiceKeys.has(key)) fail("Неизвестное поле выбора: " + key);
          for (const key of ["label","text","target","to"]) if (choice[key] !== undefined) string(choice[key], key, 1000);
          for (const key of ["buttonColor","textColor"]) if (choice[key] !== undefined && !safeColor(choice[key])) fail("Некорректный цвет варианта выбора.");
        }
      }
    }
    if (new Set(ids).size !== ids.length) fail("ID глав должны быть уникальными.");
    const startId = String(raw.start || ids[0] || "");
    if (!ids.includes(startId)) fail("Начальная глава не найдена.");
    for (const scene of scenes) for (const choice of scene.choices || []) {
      const target = String(choice.target ?? choice.to ?? "");
      if (!ids.includes(target)) fail("Переход ведёт на неизвестную главу.");
    }
  }
  for (const key of ["questions","reader_questions"]) if (raw[key] !== undefined) {
    if (!Array.isArray(raw[key]) || raw[key].length > 100) fail("Некорректные вопросы читателю.");
    for (const item of raw[key]) {
      if (typeof item === "string") { if (item.length > 2000) fail("Слишком длинный вопрос."); continue; }
      if (!item || typeof item !== "object" || Array.isArray(item)) fail("Некорректный вопрос.");
      for (const field of Object.keys(item)) if (!questionKeys.has(field)) fail("Неизвестное поле вопроса: " + field);
      for (const field of ["question","answer"]) string(item[field], field, 2000, true);
    }
  }
  for (const key of ["footnotes","notes"]) if (raw[key] !== undefined) {
    if (!Array.isArray(raw[key]) || raw[key].length > 200) fail("Некорректные сноски.");
    for (const item of raw[key]) {
      if (typeof item === "string") { if (item.length > 3000) fail("Слишком длинная сноска."); continue; }
      if (!item || typeof item !== "object" || Array.isArray(item)) fail("Некорректная сноска.");
      for (const field of Object.keys(item)) if (!footnoteKeys.has(field)) fail("Неизвестное поле сноски: " + field);
      for (const field of footnoteKeys) string(item[field], field, 3000, true);
    }
  }
  for (const key of ["footnote_style","footnoteStyle"]) if (raw[key] !== undefined) {
    const style = raw[key];
    if (!style || typeof style !== "object" || Array.isArray(style)) fail("Некорректное оформление сносок.");
    for (const field of Object.keys(style)) if (!styleKeys.has(field)) fail("Неизвестное поле оформления: " + field);
    for (const field of ["title"]) string(style[field], field, 200, true);
    for (const field of ["markerColor","markerBackground","background","textColor","borderColor","titleColor"]) if (style[field] !== undefined && !safeColor(style[field])) fail("Некорректный цвет оформления сносок.");
    if (style.markerShape !== undefined && !["round","square","pill"].includes(style.markerShape)) fail("Некорректная форма маркера сноски.");
  }
}
async function authenticate(request, env, requireAuthor = true) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error("Требуется авторизация.");
  const headers = { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + token };
  const userResponse = await fetch(env.SUPABASE_URL + "/auth/v1/user", { headers });
  if (!userResponse.ok) throw new Error("Сессия истекла. Войди снова.");
  const user = await userResponse.json();
  if (!requireAuthor) return { user, headers };
  const [rolesResponse, adminResponse] = await Promise.all([
    fetch(env.SUPABASE_URL + "/rest/v1/user_collaboration_roles?select=role&user_id=eq." + encodeURIComponent(user.id), { headers }),
    fetch(env.SUPABASE_URL + "/rest/v1/rpc/is_bookcheef_admin", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: "{}" }),
  ]);
  const roles = rolesResponse.ok ? await rolesResponse.json() : [];
  const isAdmin = adminResponse.ok ? await adminResponse.json() === true : false;
  if (!rolesResponse.ok && !isAdmin) throw new Error("Не удалось проверить права аккаунта.");
  if (requireAuthor && !isAdmin && !roles.some(row => row.role === "author")) throw new Error("Загрузка файлов доступна только авторам.");
  return { user, headers };
}

async function githubUploadAsset(file, assetName, env) {
  const releaseResponse = await fetch("https://api.github.com/repos/" + CONTENT_REPO + "/releases/tags/" + CONTENT_RELEASE_TAG, {
    headers: {
      authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "BookCheef-Cloudflare-Worker",
    },
  });
  if (!releaseResponse.ok) throw new Error("Не удалось открыть GitHub-релиз для файлов (" + releaseResponse.status + ").");
  const release = await releaseResponse.json();
  const uploadBase = String(release.upload_url || "").replace(/\{\?name,label\}$/, "");
  if (!uploadBase) throw new Error("У GitHub-релиза отсутствует адрес загрузки.");
  const uploadUrl = new URL(uploadBase);
  uploadUrl.searchParams.set("name", assetName);
  const response = await fetch(uploadUrl.toString(), {
    method: "POST",
    headers: {
      authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN,
      accept: "application/vnd.github+json",
      "content-type": "application/octet-stream",
      "x-github-api-version": "2022-11-28",
      "user-agent": "BookCheef-Cloudflare-Worker",
    },
    body: file,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error("GitHub не принял файл (" + response.status + "): " + detail.slice(0, 240));
  }
  return await response.json();
}

async function uploadFile(request, env) {
  if (!env.GITHUB_CONTENT_TOKEN || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ error: "Серверное хранилище пока не настроено." }, 503);
  let auth;
  try { auth = await authenticate(request, env); } catch (error) { return json({ error: error.message }, 401); }
  let form;
  try { form = await request.formData(); } catch { return json({ error: "Ожидается multipart/form-data." }, 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "Файл не найден." }, 400);
  if (file.size < 1 || file.size > MAX_FILE_BYTES) return json({ error: "Файл должен быть размером не более 10 МБ." }, 413);
  const name = safeFilename(file.name);
  const ext = name.split(".").pop().toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: "Этот формат файла не поддерживается." }, 415);
  const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (ext === "pdf" && !(signature[0] === 0x25 && signature[1] === 0x50 && signature[2] === 0x44 && signature[3] === 0x46 && signature[4] === 0x2d)) return json({ error: "Файл не похож на PDF." }, 415);
  if (["docx","epub"].includes(ext) && !(signature[0] === 0x50 && signature[1] === 0x4b && signature[2] === 0x03 && signature[3] === 0x04)) return json({ error: "Файл не похож на DOCX/EPUB." }, 415);
  if (ext === "json") {
    try { validateStoryJson(JSON.parse(await file.text())); }
    catch (error) { return json({ error: "JSON не прошёл проверку: " + error.message }, 400); }
  }
  const assetName = auth.user.id + "-" + crypto.randomUUID() + "-" + name;
  try {
    const asset = await githubUploadAsset(file, assetName, env);
    const path = "release-assets/" + auth.user.id + "/" + asset.id + "/" + assetName;
    return json({ path, name, type: ext, size: file.size, storage: "github" });
  } catch (error) {
    return json({ error: error.message || "Не удалось сохранить файл в GitHub." }, 502);
  }
}

async function serveBookFile(request, env, bookId) {
  if (!/^[0-9a-f-]{36}$/i.test(bookId)) return json({ error: "Некорректный ID книги." }, 400);
  if (!env.GITHUB_CONTENT_TOKEN || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ error: "Серверное хранилище пока не настроено." }, 503);
  let readerHeaders;
  if (request.headers.get("authorization")) {
    try { const auth = await authenticate(request, env, false); readerHeaders = auth.headers; }
    catch (error) { return json({ error: error.message }, 401); }
  } else {
    readerHeaders = { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + env.SUPABASE_ANON_KEY };
  }
  const contentResponse = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/get_book_content", {
    method: "POST",
    headers: { ...readerHeaders, "content-type": "application/json" },
    body: JSON.stringify({ target_book_id: bookId }),
  });
  if (!contentResponse.ok) return json({ error: "Книга недоступна или подписка Pro не активна." }, 403);
  const book = await contentResponse.json();
  const path = String(book?.book_file_path || "");
  const assetMatch = path.match(/^release-assets\/([0-9a-f-]{36})\/(\d+)\/([a-zA-Z0-9._-]+)$/i);
  if (book?.book_file_storage !== "github" || !assetMatch) {
    return json({ error: "Файл книги не найден в GitHub-хранилище." }, 404);
  }
  const github = await fetch("https://api.github.com/repos/" + CONTENT_REPO + "/releases/assets/" + assetMatch[2], {
    headers: {
      authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN,
      accept: "application/octet-stream",
      "x-github-api-version": "2022-11-28",
      "user-agent": "BookCheef-Cloudflare-Worker",
    },
  });
  if (!github.ok) return json({ error: "Не удалось получить файл из GitHub (" + github.status + ")." }, 502);
  const ext = String(book.book_file_type || "").toLowerCase();
  const mimeMap = { pdf:"application/pdf", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document", json:"application/json; charset=utf-8", txt:"text/plain; charset=utf-8", html:"text/html; charset=utf-8", htm:"text/html; charset=utf-8", md:"text/markdown; charset=utf-8", markdown:"text/markdown; charset=utf-8", rtf:"application/rtf", epub:"application/epub+zip", png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", webp:"image/webp", gif:"image/gif", bmp:"image/bmp", avif:"image/avif" };
  const mime = mimeMap[ext] || "application/octet-stream";
  const disposition = ["pdf","png","jpg","jpeg","webp","gif","bmp","avif"].includes(ext) ? "inline" : "attachment";
  return new Response(github.body, {
    headers: {
      "content-type": mime,
      "content-disposition": disposition + '; filename="' + safeFilename(book.book_file_name || ("book." + ext)) + '"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      ...(ext === "json" ? { "content-security-policy": "default-src 'none'; sandbox" } : {}),
    },
  });
}

async function serveSubmissionFile(request, env, submissionId) {
  if (!/^[0-9a-f-]{36}$/i.test(submissionId)) return json({ error: "Некорректный ID заявки." }, 400);
  if (!env.GITHUB_CONTENT_TOKEN || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ error: "Серверное хранилище пока не настроено." }, 503);
  let auth;
  try { auth = await authenticate(request, env, false); } catch (error) { return json({ error: error.message }, 401); }
  const rowResponse = await fetch(env.SUPABASE_URL + "/rest/v1/user_book_submissions?id=eq." + encodeURIComponent(submissionId) + "&select=id,user_id,book_file_path,book_file_storage,book_file_type,book_file_name", { headers: auth.headers });
  if (!rowResponse.ok) return json({ error: "Нет доступа к заявке автора." }, 403);
  const rows = await rowResponse.json();
  const row = rows?.[0];
  if (!row) return json({ error: "Заявка или файл не найдены." }, 404);
  if (row.user_id !== auth.user.id) {
    const [rolesResponse, adminResponse] = await Promise.all([
      fetch(env.SUPABASE_URL + "/rest/v1/user_collaboration_roles?select=role&user_id=eq." + encodeURIComponent(auth.user.id), { headers: auth.headers }),
      fetch(env.SUPABASE_URL + "/rest/v1/rpc/is_bookcheef_admin", { method: "POST", headers: { ...auth.headers, "content-type": "application/json" }, body: "{}" }),
    ]);
    const roles = rolesResponse.ok ? await rolesResponse.json() : [];
    const isAdmin = adminResponse.ok ? await adminResponse.json() === true : false;
    if (!isAdmin && !roles.some(item => item.role === "moderator")) return json({ error: "Файл доступен автору, модераторам и администраторам." }, 403);
  }
  const path = String(row.book_file_path || "");
  const assetMatch = path.match(/^release-assets\/([0-9a-f-]{36})\/(\d+)\/([a-zA-Z0-9._-]+)$/i);
  if (row.book_file_storage !== "github" || !assetMatch) return json({ error: "Файл заявки не найден в GitHub-хранилище." }, 404);
  if (assetMatch[1] !== row.user_id) return json({ error: "Файл не принадлежит этой заявке." }, 403);
  const github = await fetch("https://api.github.com/repos/" + CONTENT_REPO + "/releases/assets/" + assetMatch[2], {
    headers: {
      authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN,
      accept: "application/octet-stream",
      "x-github-api-version": "2022-11-28",
      "user-agent": "BookCheef-Cloudflare-Worker",
    },
  });
  if (!github.ok) return json({ error: "Не удалось получить файл из GitHub (" + github.status + ")." }, 502);
  const ext = String(row.book_file_type || "").toLowerCase();
  const mimeMap = { pdf:"application/pdf", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document", json:"application/json; charset=utf-8", txt:"text/plain; charset=utf-8", html:"text/html; charset=utf-8", htm:"text/html; charset=utf-8", md:"text/markdown; charset=utf-8", markdown:"text/markdown; charset=utf-8", rtf:"application/rtf", epub:"application/epub+zip" };
  const disposition = ext === "pdf" ? "inline" : "attachment";
  return new Response(github.body, { headers: { "content-type": mimeMap[ext] || "application/octet-stream", "content-disposition": disposition + '; filename="' + safeFilename(row.book_file_name || ("book." + ext)) + '"', "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}


function encodeBase64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function aiCodeProxy(request, env) {
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (!env.GITHUB_CONTENT_TOKEN || !env.SUPABASE_URL) return json({ error: "GitHub code integration is not configured." }, 503);
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return json({ error: "Bearer token required." }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const path = String(body.path || "");
  const method = String(body.method || "GET").toUpperCase();
  const segments = path.split("/");
  if (!path || path.startsWith("/") || segments.some(part => !part || part === "." || part === ".." || part.toLowerCase().startsWith(".env") || /secret|credential|private[.]key/i.test(part)) || segments.some(part => !/^[A-Za-z0-9._-]+$/.test(part))) return json({ error: "Invalid source path." }, 400);
  if (!["GET", "PUT"].includes(method)) return json({ error: "Only GET and PUT are supported." }, 405);
  if (method === "PUT" && (typeof body.content !== "string" || body.content.length > 1000000 || !String(body.message || "").trim())) return json({ error: "Invalid code update payload." }, 400);
  const connectId = String(body.connectId || "");
  if (connectId && !/^[0-9a-f-]{36}$/i.test(connectId)) return json({ error: "Invalid agent connection ID." }, 400);
  const mcpPath = connectId ? "/mcp/" + connectId : "/mcp";
  const mcpResponse = await fetch(env.SUPABASE_URL + "/functions/v1/bookcheef-ai-mcp" + mcpPath, {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  if (!mcpResponse.ok) return json({ error: "Agent authentication failed." }, 401);
  const mcpData = await mcpResponse.json();
  const requiredTool = method === "GET" ? "read_site_code" : "update_site_code";
  if (!(mcpData?.result?.tools || []).some(tool => tool.name === requiredTool)) return json({ error: "This agent does not have permission to access source code." }, 403);
  const url = "https://api.github.com/repos/KDNMGames/BookCheef/contents/" + segments.map(encodeURIComponent).join("/");
  const githubHeaders = { authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "BookCheef-AI-Agent" };
  if (method === "GET") {
    const response = await fetch(url, { headers: githubHeaders });
    const data = await response.json();
    if (!response.ok) return json({ error: data.message || "GitHub read failed." }, response.status);
    const binary = atob(String(data.content || "").replaceAll("\n", "").replaceAll("\r", ""));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return json({ path, content: new TextDecoder().decode(bytes), sha: data.sha });
  }
  const currentResponse = await fetch(url, { headers: githubHeaders });
  const current = await currentResponse.json();
  if (!currentResponse.ok || !current.sha) return json({ error: current.message || "File not found in GitHub." }, currentResponse.status || 404);
  const updateResponse = await fetch(url, { method: "PUT", headers: { ...githubHeaders, "content-type": "application/json" }, body: JSON.stringify({ message: String(body.message).slice(0, 180), content: encodeBase64Utf8(body.content), sha: current.sha, branch: "main" }) });
  const updated = await updateResponse.json();
  if (!updateResponse.ok) return json({ error: updated.message || "GitHub update failed." }, updateResponse.status);
  return json({ path, commit: updated.commit?.html_url || null, sha: updated.content?.sha || null });
}

async function aiBookFile(request, env) {
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (!env.GITHUB_CONTENT_TOKEN || !env.SUPABASE_URL) return json({ error: "Book file storage is not configured." }, 503);
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return json({ error: "Bearer token required." }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const path = String(body.path || "");
  const ext = String(body.type || "").toLowerCase();
  const segments = path.split("/");
  const validUuid = /^[0-9a-f-]{36}$/i.test(segments[1] || "");
  const validAsset = /^[0-9]+$/.test(segments[2] || "");
  if (segments.length !== 4 || segments[0] !== "release-assets" || !validUuid || !validAsset || !/^[A-Za-z0-9._-]+$/.test(segments[3] || "") || !["html","htm","txt","md","markdown","json"].includes(ext)) return json({ error: "Unsupported or invalid book file." }, 400);
  const connectId = String(body.connectId || "");
  if (connectId && !/^[0-9a-f-]{36}$/i.test(connectId)) return json({ error: "Invalid agent connection ID." }, 400);
  const mcpPath = connectId ? "/mcp/" + connectId : "/mcp";
  const check = await fetch(env.SUPABASE_URL + "/functions/v1/bookcheef-ai-mcp" + mcpPath, {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  if (!check.ok) return json({ error: "Agent authentication failed." }, 401);
  const mcp = await check.json();
  if (!(mcp?.result?.tools || []).some(tool => tool.name === "read_book")) return json({ error: "This agent cannot read books." }, 403);
  const response = await fetch("https://api.github.com/repos/KDNMGames/BookCheef_DataBase/releases/assets/" + segments[2], {
    headers: { authorization: "Bearer " + env.GITHUB_CONTENT_TOKEN, accept: "application/octet-stream", "x-github-api-version": "2022-11-28", "user-agent": "BookCheef-AI-Agent" },
  });
  if (!response.ok) return json({ error: "Unable to retrieve book file (" + response.status + ")." }, 502);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 4000000) return json({ error: "Book file is too large to return through this tool." }, 413);
  return json({ path, type: ext, content: new TextDecoder().decode(bytes) });
}

async function proxyMcpRoute(request, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ error: "MCP service is not configured." }, 503);
  const incoming = new URL(request.url);
  const target = new URL(env.SUPABASE_URL + "/functions/v1/bookcheef-ai-mcp" + incoming.pathname + incoming.search);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("cf-connecting-ip");
  // Supabase's API gateway otherwise mistakes a custom MCP Bearer token for an API key.
  // Send the public project key separately so the function receives the original OAuth token.
  headers.set("apikey", env.SUPABASE_ANON_KEY);
  const upstream = await fetch(target.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  });
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set("cache-control", "no-store");
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ai/code" && request.method === "POST") return aiCodeProxy(request, env);
    if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/") ||
        url.pathname.startsWith("/oauth/") || url.pathname.startsWith("/bridge/") || url.pathname.startsWith("/.well-known/oauth-")) {
      return proxyMcpRoute(request, env);
    }
    if (url.pathname === "/api/ai/book-file" && request.method === "POST") return aiBookFile(request, env);
    if (url.pathname === "/api/content/upload" && request.method === "POST") return uploadFile(request, env);
    if (url.pathname === "/api/content/file" && request.method === "GET") return serveBookFile(request, env, url.searchParams.get("bookId") || "");
    if (url.pathname === "/api/content/submission-file" && request.method === "GET") return serveSubmissionFile(request, env, url.searchParams.get("submissionId") || "");
    if (url.pathname.startsWith("/api/")) return json({ error: "API route not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
