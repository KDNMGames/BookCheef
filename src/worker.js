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
  const forbidden = new Set(["__proto__","prototype","constructor","script","javascript","onload","onerror","eval","function","import","require"]);
  const walk = (value, depth = 0) => {
    if (depth > 10) throw new Error("JSON слишком глубоко вложен.");
    if (Array.isArray(value)) {
      if (value.length > 1000) throw new Error("В JSON слишком много элементов.");
      for (const item of value) walk(item, depth + 1);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (forbidden.has(key.toLowerCase())) throw new Error("JSON содержит запрещённое поле.");
      walk(child, depth + 1);
    }
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("JSON должен содержать объект.");
  walk(raw);
  for (const key of Object.keys(raw)) if (!rootKeys.has(key)) throw new Error("Неизвестное поле JSON: " + key);
  if (raw.format && raw.format !== "bookcheef-story") throw new Error("Ожидается формат bookcheef-story.");
  if (raw.title !== undefined && (typeof raw.title !== "string" || raw.title.length > 300)) throw new Error("Некорректное название в JSON.");
  for (const key of ["description","author","category","age","genre","series","book_content","content","cover_url"]) {
    if (raw[key] !== undefined && (typeof raw[key] !== "string" || raw[key].length > (key === "book_content" || key === "content" ? 5000000 : 5000))) throw new Error("Некорректное поле JSON: " + key);
  }
  if (raw.is_free !== undefined && typeof raw.is_free !== "boolean") throw new Error("Поле is_free должно быть логическим.");
  if (raw.is_interactive !== undefined && typeof raw.is_interactive !== "boolean") throw new Error("Поле is_interactive должно быть логическим.");
  if (raw.search_tags !== undefined && (!Array.isArray(raw.search_tags) || raw.search_tags.length > 100 || raw.search_tags.some(tag => typeof tag !== "string" || tag.length > 80))) throw new Error("Некорректные теги поиска.");
  const safeColor = value => typeof value === "string" && (/^#[0-9a-f]{3,8}$/i.test(value) || ["white","black","transparent","red","blue","gold"].includes(value.toLowerCase()));
  if (raw.cover_url && !(String(raw.cover_url).startsWith("/") || /^https?:\/\//i.test(raw.cover_url))) throw new Error("Обложка должна использовать HTTP(S) или локальный путь.");


  const isNodes = Array.isArray(raw.nodes);
  const scenes = Array.isArray(raw.nodes) ? raw.nodes : raw.chapters;
  if (scenes !== undefined) {
    if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 500) throw new Error("Некорректный список глав.");
    for (const scene of scenes) {
      if (!scene || typeof scene !== "object" || Array.isArray(scene)) throw new Error("Некорректная глава.");
      for (const key of Object.keys(scene)) if (!sceneKeys.has(key)) throw new Error("Неизвестное поле главы: " + key);
      if (typeof (scene.text ?? scene.content ?? "") !== "string" || String(scene.text ?? scene.content ?? "").length > 500000) throw new Error("Слишком большой текст главы.");
      for (const imageKey of ["image_start","image_end","imageStart","imageEnd"]) if (scene[imageKey] && !(String(scene[imageKey]).startsWith("/") || /^https?:\/\//i.test(scene[imageKey]))) throw new Error("Иллюстрации должны использовать HTTP(S) или локальный путь.");

      if (scene.choices !== undefined) {
        if (!Array.isArray(scene.choices) || scene.choices.length > 30) throw new Error("Некорректные варианты выбора.");
        for (const choice of scene.choices) {
          if (!choice || typeof choice !== "object" || Array.isArray(choice)) throw new Error("Некорректный вариант выбора.");
          for (const key of Object.keys(choice)) if (!choiceKeys.has(key)) throw new Error("Неизвестное поле выбора: " + key);
          for (const colorKey of ["buttonColor","textColor"]) if (choice[colorKey] !== undefined && !safeColor(choice[colorKey])) throw new Error("Некорректный цвет варианта выбора.");

        }
      }
    }
    const ids = scenes.map((scene, index) => String(scene?.id || ("chapter-" + (index + 1))));
    if (new Set(ids).size !== ids.length) throw new Error("ID глав должны быть уникальными.");
    const start = String(raw.start || ids[0] || "");
    if (!ids.includes(start)) throw new Error("Начальная глава не найдена.");
    for (const scene of scenes) for (const choice of scene.choices || []) {
      const target = String(choice.target ?? choice.to ?? "");
      if (!ids.includes(target)) throw new Error("Переход ведёт на неизвестную главу.");
    }
  }
  for (const key of ["questions","reader_questions"]) {
    if (raw[key] !== undefined) {
      if (!Array.isArray(raw[key]) || raw[key].length > 100) throw new Error("Некорректные вопросы читателю.");
      for (const item of raw[key]) {
        if (typeof item === "string") continue;
        if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Некорректный вопрос.");
        for (const field of Object.keys(item)) if (!questionKeys.has(field)) throw new Error("Неизвестное поле вопроса: " + field);
      }
    }
  }
  for (const footnoteKey of ["footnotes","notes"]) if (raw[footnoteKey] !== undefined) {
    if (!Array.isArray(raw[footnoteKey]) || raw[footnoteKey].length > 200) throw new Error("Некорректные сноски.");
    for (const item of raw[footnoteKey]) {
      if (typeof item === "string") continue;
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Некорректная сноска.");
      for (const field of Object.keys(item)) if (!footnoteKeys.has(field)) throw new Error("Неизвестное поле сноски: " + field);
    }
  }
  for (const styleKey of ["footnote_style","footnoteStyle"]) if (raw[styleKey] !== undefined) {
    if (!raw[styleKey] || typeof raw[styleKey] !== "object" || Array.isArray(raw[styleKey])) throw new Error("Некорректное оформление сносок.");
    for (const field of Object.keys(raw[styleKey])) if (!styleKeys.has(field)) throw new Error("Неизвестное поле оформления: " + field);
    for (const field of ["markerColor","markerBackground","background","textColor","borderColor","titleColor"]) if (raw[styleKey][field] !== undefined && !safeColor(raw[styleKey][field])) throw new Error("Некорректный цвет оформления сносок.");
    if (raw[styleKey].markerShape !== undefined && !["round","square","pill"].includes(raw[styleKey].markerShape)) throw new Error("Некорректная форма маркера сноски.");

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/content/upload" && request.method === "POST") return uploadFile(request, env);
    if (url.pathname === "/api/content/file" && request.method === "GET") return serveBookFile(request, env, url.searchParams.get("bookId") || "");
    if (url.pathname === "/api/content/submission-file" && request.method === "GET") return serveSubmissionFile(request, env, url.searchParams.get("submissionId") || "");
    if (url.pathname.startsWith("/api/")) return json({ error: "API route not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
