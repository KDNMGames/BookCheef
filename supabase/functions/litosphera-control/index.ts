import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BOT_TOKEN = Deno.env.get("LITOSPHERA_CONTROL_BOT_TOKEN")!;
const WEBHOOK_SECRET = Deno.env.get("LITOSPHERA_CONTROL_WEBHOOK_SECRET")!;
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const API = `https://api.telegram.org/bot${BOT_TOKEN}`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
async function tg(method: string, payload: Record<string, unknown>) {
  const r = await fetch(`${API}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!data.ok) console.error("Telegram API error", method, data.description);
  return data;
}
async function send(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return await tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });
}
async function isAdmin(id: number) {
  const { data } = await db.from("litosphera_control_admins").select("role,is_active")
    .eq("telegram_user_id", id).maybeSingle();
  return data?.is_active ? data.role as string : null;
}
async function log(actor: number, event: string, target = "", details: Record<string, unknown> = {}) {
  await db.from("litosphera_control_event_log").insert({
    actor_telegram_user_id: actor, event_type: event, target, details,
  });
}
function helpText() {
  return [
    "<b>LitoSphera Control</b>",
    "Команды:",
    "/id — показать ваш Telegram ID",
    "/bots — список подключённых ботов",
    "/addbot @username | Название | описание — добавить бота в реестр",
    "/access @bot — список людей с доступом",
    "/grant @bot ID роль [@username] — выдать доступ",
    "/revoke @bot ID — отозвать доступ",
    "/admins — список администраторов центра",
    "/addadmin ID [@username] — добавить администратора (только владелец)",
    "/removeadmin ID — удалить администратора (только владелец)",
    "/alerts — открытые уведомления",
    "/alert Заголовок | Описание | URL — создать уведомление",
    "/resolve ID — закрыть уведомление",
    "/help — эта справка",
    "",
    "Роли доступа: owner, admin, operator, reviewer, viewer, notifications.",
    "Управление здесь — это внутренний реестр полномочий ЛитоСферы. Оно не меняет владельца бота в Telegram и не передаёт Telegram-токены.",
  ].join("\n");
}
async function handleCommand(chatId: number, userId: number, username: string, text: string) {
  const role = await isAdmin(userId);
  if (!role) {
    await send(chatId, "⛔ Доступ закрыт. Ваш Telegram ID: <code>" + userId + "</code>. Попросите владельца центра добавить вас.");
    return;
  }
  const [rawCmd, ...rest] = text.trim().split(/\s+/);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const argText = text.trim().slice(rawCmd.length).trim();
  if (cmd === "/start" || cmd === "/help") { await send(chatId, helpText()); return; }
  if (cmd === "/id") { await send(chatId, `Ваш Telegram ID: <code>${userId}</code>\nUsername: ${username ? "@" + esc(username) : "не задан"}`); return; }
  if (cmd === "/bots") {
    const { data } = await db.from("litosphera_control_bots").select("bot_key,username,display_name,status,description").order("display_name");
    const lines = (data ?? []).map((b: any) => `• <b>${esc(b.display_name || b.username)}</b> — @${esc(b.username)}\n  ключ: <code>${esc(b.bot_key)}</code> · ${esc(b.status)}\n  ${esc(b.description)}`);
    await send(chatId, lines.length ? lines.join("\n\n") : "Реестр пока пуст."); return;
  }
  if (cmd === "/addbot") {
    if (role !== "owner" && role !== "admin") { await send(chatId, "Недостаточно прав."); return; }
    const parts = argText.split("|").map(x => x.trim());
    const botUsername = (parts[0] ?? "").replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "");
    if (!botUsername || !botUsername.toLowerCase().endsWith("bot")) { await send(chatId, "Формат: /addbot @username | Название | описание"); return; }
    const key = botUsername.toLowerCase().replace(/bot$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || botUsername.toLowerCase();
    const { error } = await db.from("litosphera_control_bots").upsert({
      bot_key: key, username: botUsername, display_name: parts[1] || botUsername,
      description: parts[2] || "", created_by: userId, status: "active", updated_at: new Date().toISOString(),
    }, { onConflict: "bot_key" });
    if (error) { await send(chatId, "Не удалось добавить бота: " + esc(error.message)); return; }
    await db.from("litosphera_control_bot_access").upsert({
      bot_key: key, telegram_user_id: userId, username, permission: "owner", is_active: true, granted_by: userId,
    }, { onConflict: "bot_key,telegram_user_id" });
    await log(userId, "bot_added", key, { username: botUsername });
    await send(chatId, `Бот добавлен: @${esc(botUsername)}\nКлюч: <code>${esc(key)}</code>`);
    return;
  }
  if (cmd === "/access") {
    const botName = (rest[0] ?? "").replace(/^@/, "").toLowerCase();
    if (!botName) { await send(chatId, "Формат: /access @bot"); return; }
    const { data: bot } = await db.from("litosphera_control_bots").select("bot_key,username,display_name").ilike("username", botName).maybeSingle();
    if (!bot) { await send(chatId, "Бот не найден в реестре."); return; }
    const { data } = await db.from("litosphera_control_bot_access").select("telegram_user_id,username,permission,is_active").eq("bot_key", bot.bot_key).order("permission");
    const lines = (data ?? []).map((u: any) => `• <code>${u.telegram_user_id}</code> ${u.username ? "(@" + esc(u.username) + ")" : ""} — ${esc(u.permission)} ${u.is_active ? "" : "(отключён)"}`);
    await send(chatId, `<b>${esc(bot.display_name)}</b> (@${esc(bot.username)})\n${lines.join("\n") || "Пока никто не добавлен."}`); return;
  }
  if (cmd === "/grant") {
    if (role !== "owner" && role !== "admin") { await send(chatId, "Недостаточно прав."); return; }
    const m = argText.match(/^@?(\S+)\s+(\d+)\s+(owner|admin|operator|reviewer|viewer|notifications)(?:\s+@?(\S+))?$/i);
    if (!m) { await send(chatId, "Формат: /grant @bot ID owner|admin|operator|reviewer|viewer|notifications [username]"); return; }
    const botName = m[1].toLowerCase();
    const targetId = Number(m[2]), permission = m[3].toLowerCase(), targetUsername = m[4] || null;
    if (permission === "owner" && role !== "owner") { await send(chatId, "Только владелец центра может назначать владельцев ботов."); return; }
    const { data: bot } = await db.from("litosphera_control_bots").select("bot_key").ilike("username", botName).maybeSingle();
    if (!bot) { await send(chatId, "Бот не найден. Сначала добавьте его через /addbot."); return; }
    const { error } = await db.from("litosphera_control_bot_access").upsert({
      bot_key: bot.bot_key, telegram_user_id: targetId, username: targetUsername,
      permission, is_active: true, granted_by: userId, updated_at: new Date().toISOString(),
    }, { onConflict: "bot_key,telegram_user_id" });
    if (error) { await send(chatId, "Ошибка: " + esc(error.message)); return; }
    await log(userId, "access_granted", bot.bot_key, { targetId, permission });
    await send(chatId, `Доступ выдан. Бот: @${esc(botName)}, ID: <code>${targetId}</code>, роль: <b>${esc(permission)}</b>.`);
    return;
  }
  if (cmd === "/revoke") {
    if (role !== "owner" && role !== "admin") { await send(chatId, "Недостаточно прав."); return; }
    const m = argText.match(/^@?(\S+)\s+(\d+)$/);
    if (!m) { await send(chatId, "Формат: /revoke @bot ID"); return; }
    const { data: bot } = await db.from("litosphera_control_bots").select("bot_key").ilike("username", m[1]).maybeSingle();
    if (!bot) { await send(chatId, "Бот не найден."); return; }
    const { error } = await db.from("litosphera_control_bot_access").update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("bot_key", bot.bot_key).eq("telegram_user_id", Number(m[2]));
    if (error) { await send(chatId, "Ошибка: " + esc(error.message)); return; }
    await log(userId, "access_revoked", bot.bot_key, { targetId: Number(m[2]) });
    await send(chatId, "Доступ отозван."); return;
  }
  if (cmd === "/admins") {
    const { data } = await db.from("litosphera_control_admins").select("telegram_user_id,username,role,is_active").order("role");
    await send(chatId, (data ?? []).map((a: any) => `• <code>${a.telegram_user_id}</code> ${a.username ? "(@" + esc(a.username) + ")" : ""} — ${esc(a.role)} ${a.is_active ? "" : "(отключён)"}`).join("\n") || "Нет администраторов."); return;
  }
  if (cmd === "/addadmin" || cmd === "/removeadmin") {
    if (role !== "owner") { await send(chatId, "Только главный владелец может управлять администраторами."); return; }
    const m = argText.match(/^(\d+)(?:\s+@?(\S+))?$/);
    if (!m) { await send(chatId, cmd === "/addadmin" ? "Формат: /addadmin ID [username]" : "Формат: /removeadmin ID"); return; }
    const target = Number(m[1]);
    if (cmd === "/addadmin") {
      const { error } = await db.from("litosphera_control_admins").upsert({
        telegram_user_id: target, username: m[2] || null, role: "admin", is_active: true, updated_at: new Date().toISOString(),
      }, { onConflict: "telegram_user_id" });
      if (error) { await send(chatId, "Ошибка: " + esc(error.message)); return; }
      await log(userId, "admin_added", String(target));
      await send(chatId, `Администратор добавлен: <code>${target}</code>`);
    } else {
      if (target === userId) { await send(chatId, "Нельзя удалить самого себя."); return; }
      const { error } = await db.from("litosphera_control_admins").update({ is_active: false, updated_at: new Date().toISOString() }).eq("telegram_user_id", target).neq("role", "owner");
      if (error) { await send(chatId, "Ошибка: " + esc(error.message)); return; }
      await log(userId, "admin_removed", String(target));
      await send(chatId, `Доступ администратора отключён: <code>${target}</code>`);
    }
    return;
  }
  if (cmd === "/alerts") {
    const { data } = await db.from("litosphera_control_alerts").select("id,severity,title,body,action_url,due_at,status").in("status", ["open","snoozed"]).order("created_at", { ascending: false }).limit(10);
    if (!data?.length) { await send(chatId, "Открытых уведомлений нет."); return; }
    for (const a of data as any[]) {
      const keyboard = { inline_keyboard: [[{ text: "Принято", callback_data: "ack:" + a.id }, { text: "Напомнить завтра", callback_data: "snooze:" + a.id }]] };
      await send(chatId, `<b>${esc(a.title)}</b>\n${esc(a.body)}${a.action_url ? "\n\nСсылка: " + esc(a.action_url) : ""}\n\nID: <code>${a.id}</code>`, { reply_markup: keyboard });
    }
    return;
  }
  if (cmd === "/alert") {
    const parts = argText.split("|").map(x => x.trim());
    if (parts.length < 2 || !parts[0] || !parts[1]) { await send(chatId, "Формат: /alert Заголовок | Описание | URL"); return; }
    const fingerprint = "manual:" + crypto.randomUUID();
    const { data, error } = await db.from("litosphera_control_alerts").insert({
      fingerprint, title: parts[0], body: parts[1], action_url: parts[2] || null,
      severity: "warning", source: "manual", action_steps: [],
    }).select("id").single();
    if (error) { await send(chatId, "Ошибка: " + esc(error.message)); return; }
    await log(userId, "alert_created", data.id);
    await send(chatId, `Уведомление создано. ID: <code>${data.id}</code>`);
    const { data: admins } = await db.from("litosphera_control_admins").select("telegram_user_id").eq("is_active", true);
    for (const a of admins ?? []) await send(Number(a.telegram_user_id), `⚠️ <b>${esc(parts[0])}</b>\n${esc(parts[1])}${parts[2] ? "\n\nСсылка: " + esc(parts[2]) : ""}\n\nID: <code>${data.id}</code>`, { reply_markup: { inline_keyboard: [[{ text: "Принято", callback_data: "ack:" + data.id }, { text: "Напомнить завтра", callback_data: "snooze:" + data.id }]] } });
    return;
  }
  if (cmd === "/resolve") {
    const id = argText.trim();
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      await send(chatId, "Формат: /resolve ID\\nID можно посмотреть командой /alerts.");
      return;
    }
    const { error } = await db.from("litosphera_control_alerts").update({ status: "resolved", updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { await send(chatId, "Не удалось закрыть уведомление: " + esc(error.message)); return; }
    await log(userId, "alert_resolved", id);
    await send(chatId, "Уведомление закрыто."); return;
  }
  await send(chatId, "Неизвестная команда. Используйте /help.");
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") return json({ ok: true, service: "litosphera-control", configured: Boolean(BOT_TOKEN && WEBHOOK_SECRET) });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!BOT_TOKEN || !WEBHOOK_SECRET || !SERVICE_KEY) return json({ error: "missing_server_secret" }, 500);
  if (req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) return json({ error: "unauthorized" }, 401);
  const update = await req.json();
  if (update.callback_query) {
    const q = update.callback_query;
    const userId = Number(q.from?.id), chatId = Number(q.message?.chat?.id);
    const role = await isAdmin(userId);
    if (!role) { await tg("answerCallbackQuery", { callback_query_id: q.id, text: "Нет доступа", show_alert: true }); return json({ ok: true }); }
    const [action, id] = String(q.data ?? "").split(":");
    if (action === "ack" || action === "snooze") {
      const patch = action === "ack"
        ? { status: "acknowledged", updated_at: new Date().toISOString() }
        : { status: "snoozed", snoozed_until: new Date(Date.now() + 86400000).toISOString(), updated_at: new Date().toISOString() };
      const { error } = await db.from("litosphera_control_alerts").update(patch).eq("id", id);
      await tg("answerCallbackQuery", { callback_query_id: q.id, text: error ? "Не удалось обновить" : action === "ack" ? "Отмечено" : "Напоминание отложено на сутки" });
      if (!error && chatId) await send(chatId, action === "ack" ? "Уведомление отмечено как принятое." : "Напомню об этом уведомлении завтра.");
      await log(userId, "alert_" + action, id);
    }
    return json({ ok: true });
  }
  const message = update.message;
  if (message?.chat?.type === "private" && message.text) {
    await handleCommand(Number(message.chat.id), Number(message.from?.id), message.from?.username ?? "", message.text);
  }
  return json({ ok: true });
});
