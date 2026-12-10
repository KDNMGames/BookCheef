import fs from "node:fs";
import path from "node:path";

const API = "https://gutendex.com/books/";
const MAX_PAGES = 4;
const CURRENT_YEAR = new Date().getUTCFullYear();
const SAFE_DEATH_YEAR = CURRENT_YEAR - 71; // conservative full-year buffer for 70-year terms
const headers = { "user-agent": "BookCheef-PublicDomainResearch/1.0 (+https://xn--80ajilqnfgu.space/)" };

async function fetchJson(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

const candidates = new Map();
const failures = [];
let next = new URL(API);
next.searchParams.set("languages", "ru");
next.searchParams.set("copyright", "false");

for (let page = 1; page <= MAX_PAGES && next; page++) {
  try {
    const data = await fetchJson(next);
    for (const book of data.results ?? []) {
      const authors = Array.isArray(book.authors) ? book.authors : [];
      if (book.copyright !== false || !authors.length) continue;
      if (!authors.every(a => Number.isInteger(a.death_year) && a.death_year <= SAFE_DEATH_YEAR)) continue;
      const formats = book.formats ?? {};
      const textUrl = formats["text/plain; charset=utf-8"] || formats["text/plain"] || formats["text/html"] || "";
      candidates.set(book.id, {
        id: book.id,
        title: book.title,
        authors: authors.map(a => ({ name: a.name, death_year: a.death_year })),
        languages: book.languages ?? [],
        subjects: (book.subjects ?? []).slice(0, 12),
        bookshelves: (book.bookshelves ?? []).slice(0, 8),
        gutenberg_url: `https://www.gutenberg.org/ebooks/${book.id}`,
        source_text_url: textUrl,
        source_rights_signal: "Project Gutenberg API copyright=false (public domain according to Project Gutenberg in the United States)",
        author_term_screen: `All listed authors died no later than ${SAFE_DEATH_YEAR}; conservative 70-year term screen passed for Russia/EU, subject to applicable exceptions.`,
        translation_rights: "NOT VERIFIED — language=ru does not prove that the text is an original work rather than a protected translation.",
        edition_and_editorial_rights: "NOT VERIFIED — edition, annotations, editorial additions and any included illustrations require separate review.",
        commercial_use_confirmed: false,
        publication_status: "manual_rights_review_required"
      });
    }
    next = data.next ? new URL(data.next) : null;
  } catch (error) {
    failures.push(`Page ${page}: ${error.message}`);
    break;
  }
}

const items = [...candidates.values()].sort((a,b) => a.title.localeCompare(b.title, "ru"));
const lines = [
  "# BookCheef — ежедневный поиск книг общественного достояния",
  "",
  `- Проверено: ${new Date().toISOString()}`,
  "- Каталог: Project Gutenberg / Gutendex API; фильтр языка: русский; copyright=false.",
  `- Строгий предварительный фильтр авторов: все указанные даты смерти не позднее ${SAFE_DEATH_YEAR}.`,
  `- Найдено кандидатов после фильтра: ${items.length}`,
  "",
  "## Важно о правах",
  "",
  "- copyright=false у Project Gutenberg означает заявленный статус public domain в США, а не универсальную лицензию для всех стран.",
  "- Для коммерческой публикации на Литосфере дополнительно проверяются оригинальность текста/права переводчика, редакция, комментарии, предисловия и изображения.",
  "- Поэтому автоматический отчёт НЕ объявляет книги полностью очищенными по правам и НЕ публикует их. Любая запись остаётся manual_rights_review_required до отдельной документированной проверки.",
  "- В каталог Литосферы не копируются обложки и иллюстрации источника; для них нужны отдельные подтверждённые коммерческие права.",
  "",
  "## Кандидаты",
  ""
];
if (!items.length) lines.push("Подходящих кандидатов с полными датами смерти авторов в просмотренных страницах не найдено.");
for (const item of items) {
  lines.push(`### ${item.title}`);
  lines.push(`- Автор(ы): ${item.authors.map(a => `${a.name} († ${a.death_year})`).join("; ")}`);
  lines.push(`- Ссылка: ${item.gutenberg_url}`);
  lines.push(`- Язык: ${item.languages.join(", ") || "не указан"}`);
  lines.push(`- Темы: ${item.subjects.join("; ") || "не указаны"}`);
  lines.push(`- Предварительная оценка автора: ${item.author_term_screen}`);
  lines.push(`- Перевод: ${item.translation_rights}`);
  lines.push(`- Издание/иллюстрации: ${item.edition_and_editorial_rights}`);
  lines.push("- Коммерческое использование подтверждено: НЕТ");
  lines.push("- Статус: manual_rights_review_required");
  lines.push("");
}
if (failures.length) {
  lines.push("## Ошибки источника");
  for (const failure of failures) lines.push(`- ${failure}`);
}
const output = path.join("book-research", "reports", "public-domain-candidates-latest.md");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, lines.join("\n") + "\n", "utf8");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
console.log(`Collected ${items.length} candidates; ${failures.length} source errors. Nothing was published.`);
