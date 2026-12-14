/* Public-repo privacy check. Run: node privacy-check.js
   This repo is public (CLAUDE.md: no IDs, tokens or bank data here), but the
   Life Hub holds real people: clients of GL Studio, their contact details, and
   the backend's address. Those must live in ~/Documents/GitHub/lifehub-script,
   which is private, and reach the page through the API.

   The check works from an allow list of ordinary words, not a list of the names
   to catch: writing the names here would publish the very thing it guards. Any
   Cyrillic word that is not ordinary vocabulary is treated as somebody's name
   until this list says otherwise. */
const assert = require('assert'), fs = require('fs'), path = require('path');

// Ordinary words: invoice and bank vocabulary, meal ingredients, photography
// service names, bank and company forms. No client or person is named here.
const ALLOWED = new Set(`
АД Авокадо Адрес Айсберг Банани Банков Банкова Бейби Булбанк България В
Видеозаснемане Вътрешнобанков ГО ГТП Град Гранола Гръцко ДДС Данъчна Дата ЕИК
ЕООД ЕС ЗДДС За Замразен Замразени Заплата Зехтин Касова Комунално Копър
Кашкавал Краставици Кус-кус Лимон МОЛ Мед Моят Място НАП Наем Начин Обработка Обучение
Овесени Орехи Ориз Оризовки Основание ПРОФОРМА Паста Песто Печурки Пилешко
Плащане Плащания Пловдив Получател Портретна Продажби Продуктова Протеинов
Пълнозърнести Пътни Ръжен С Сватбена Свинско Семейна Скир Словом Събитийна
Съставил Сьомга Телешки УниКредит Условия Услуги Фактура Фотографски Фурми
Фъстъчено Царевица Чесън Ябълки Яйца Информация аванс автомобил ал бадеми банк
бр брой булбанк в горски дан дивидент за заплата зелен извън издаване или карта
картофи кисело клиент клиент-бизнес консерва лв масло мляко на начисляване
обратно основа от отчетност падеж плащане плодове по превод продукти пудинг
пуешко път разходи сделка сделката сметка снимк снимки стек студио събитие
тортили услуга услуги ф-ра фактура фасул филе фото фотография фотографски
фотосесия хляб чл ядки
`.trim().split(/\s+/));

const SKIP = new Set(['.git', 'node_modules', '.claude']);
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html)$/.test(e.name)) files.push(p);
  }
})(__dirname);

// Built from escapes, or the range would match itself when this file is scanned.
const CYR = new RegExp('[\\u0400-\\u04FF][\\u0400-\\u04FF-]*', 'g');
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE = /\+359[\d ]{6,}/g;
const EXEC = /script\.google\.com\/macros\/s\/AKfycb/g;

const problems = [];
let execHits = 0;
for (const p of files) {
  const rel = path.relative(__dirname, p);
  const text = fs.readFileSync(p, 'utf8');
  text.split('\n').forEach((line, i) => {
    for (const w of line.match(CYR) || []) {
      if (!ALLOWED.has(w)) problems.push(`${rel}:${i + 1} name not in the ordinary-word list`);
    }
    for (const m of line.match(EMAIL) || []) {
      // example.com / example.org are reserved for documentation (RFC 2606),
      // so a fixture may use them; a real address may not appear.
      if (!/noreply@anthropic|@example\.(com|org)$/.test(m)) problems.push(`${rel}:${i + 1} e-mail address`);
    }
    if (line.match(PHONE)) problems.push(`${rel}:${i + 1} phone number`);
  });
  execHits += (text.match(EXEC) || []).length;
}

// The backend address cannot be hidden from a static site: the sign-in gate
// needs it before any config exists. It may appear once, in shared/auth.js,
// so there is one place to change and no second copy to drift.
if (execHits > 1) {
  problems.push(`the backend address appears ${execHits} times; keep one copy, in shared/auth.js`);
}

const uniq = [...new Set(problems)];
assert.deepStrictEqual(uniq, [], 'personal data in the public repo:\n  ' + uniq.join('\n  '));
console.log(`privacy: clean (${files.length} files, backend address in ${execHits} place)`);
