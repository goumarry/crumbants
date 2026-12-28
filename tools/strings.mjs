// node tools/strings.mjs : textes du jeu sans traduction, lignes incomplètes et traductions devenues inutiles
import fs from 'node:fs';
const files = fs.readdirSync('src', { recursive: true }).filter(f => /\.ts$/.test(f) && !/strings\.ts|fake-sdk|dev\.ts|worker/.test(f)).map(f => fs.readFileSync('src/' + f, 'utf8'));
const src = files.join('\n'), table = fs.readFileSync('src/core/strings.ts', 'utf8'), keys = new Set(), bad = [];
for (const l of table.split('\n')) { const p = l.split(' | '); if (p.length < 2) continue; if (p.length !== 4) bad.push(l.slice(0, 80)); const n = s => [...s.matchAll(/\{\d\}|§/g)].map(m => m[0]).sort().join(); if (p.some(q => n(q) !== n(p[0]))) bad.push('jetons : ' + l.slice(0, 80)); if (keys.has(p[0].trim())) bad.push('doublon : ' + p[0]); keys.add(p[0].trim()); }
// toute chaîne qui passe par T, F, P, tx, tip, ou un tableau de données affiché
const str = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g, all = new Set([...src.matchAll(str)].map(m => (m[1] ?? m[2]).replace(/\\(['"])/g, '$1')));
const used = new Set(); for (const m of src.matchAll(/\b(?:T|F|P|tx|tip|note|act|button|slider|toggle|choice|copy|Q|K|A|U|Th)\(([^;]*)/g)) for (const s of m[1].matchAll(str)) used.add((s[1] ?? s[2]).replace(/\\(['"])/g, '$1'));
const miss = [...used].filter(s => /[a-zà-ü]{2}/i.test(s) && !keys.has(s) && (/[ éèêàçùîôû!?…]/.test(s) || /^[A-ZÀ-Ü][a-zà-ü]+$/.test(s)) && !/^[.#]|[<>=;]|^\w+[-.:]\w|^[a-z]+ [a-z]+$|rgb|px|rem/.test(s));
console.log('sans traduction :', miss.length ? '\n  ' + miss.join('\n  ') : 'aucun'); console.log('lignes à revoir :', bad.length ? '\n  ' + bad.join('\n  ') : 'aucune');
const dead = [...keys].filter(k => !all.has(k)); console.log('inutiles :', dead.length ? '\n  ' + dead.join('\n  ') : 'aucune');
