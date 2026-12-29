// 선생님 탭 내용을 잠가서 넣는 도구. 잠근 파일은 teacher/ 폴더에 생겨요.
//   TEACHER_PW=비밀번호 node tools/teacher.mjs init            처음 한 번: 열쇠 만들기
//   node tools/teacher.mjs add 카드.json                       카드 넣기 (비밀번호 없이도 돼요)
//   TEACHER_PW=비밀번호 node tools/teacher.mjs list            넣은 카드 보기
//   node tools/teacher.mjs remove 파일이름.bin                 카드 빼기
//   TEACHER_PW=지금 NEW_PW=새것 node tools/teacher.mjs password 비밀번호 바꾸기
// 카드.json: {menu:"edu"|"work", name, desc, icon, color, image:"그림 파일", url} — 내려받는 프로그램은 url 대신 file, fileName, steps
import { webcrypto as c, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, unlinkSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../teacher"), at = (n) => resolve(dir, n), RSA = { name: "RSA-OAEP", hash: "SHA-256" }, ITER = 600000;
const b64 = (b) => Buffer.from(b).toString("base64"), un = (s) => Buffer.from(s, "base64");
const load = () => JSON.parse(readFileSync(at("index.json"), "utf8")), save = (x) => writeFileSync(at("index.json"), JSON.stringify(x, null, 1) + "\n");
const pw = (n) => { const v = process.env[n]; if (!v) throw new Error(n + " 를 넣어 주세요"); return v.normalize("NFC"); };
async function passKey(word, salt, iter) {
  const k = await c.subtle.importKey("raw", new TextEncoder().encode(word), "PBKDF2", false, ["deriveKey"]);
  return c.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function wrap(priv, word) { const salt = randomBytes(16), iv = randomBytes(12); return { iter: ITER, salt: b64(salt), iv: b64(iv), key: b64(await c.subtle.encrypt({ name: "AES-GCM", iv }, await passKey(word, salt, ITER), priv)) }; }
const unwrap = async (x) => c.subtle.decrypt({ name: "AES-GCM", iv: un(x.lock.iv) }, await passKey(pw("TEACHER_PW"), un(x.lock.salt), x.lock.iter), un(x.lock.key)).catch(() => { throw new Error("비밀번호가 달라요"); });
// 파일 모양: 잠근 열쇠 256 + iv 12 + 잠근 내용
async function seal(x, data) {
  const pub = await c.subtle.importKey("spki", un(x.pub), RSA, false, ["encrypt"]), raw = randomBytes(32), iv = randomBytes(12);
  const body = await c.subtle.encrypt({ name: "AES-GCM", iv }, await c.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]), data);
  const name = randomBytes(8).toString("hex") + ".bin";
  writeFileSync(at(name), Buffer.concat([Buffer.from(await c.subtle.encrypt(RSA, pub, raw)), iv, Buffer.from(body)])); return name;
}
const [cmd, arg] = process.argv.slice(2);
if (cmd === "init") {
  mkdirSync(dir, { recursive: true }); if (existsSync(at("index.json"))) throw new Error("이미 있어요");
  const k = await c.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
  save({ pub: b64(await c.subtle.exportKey("spki", k.publicKey)), lock: await wrap(await c.subtle.exportKey("pkcs8", k.privateKey), pw("TEACHER_PW")), items: [] });
} else if (cmd === "add") {
  const x = load(), here = dirname(resolve(arg)), card = JSON.parse(readFileSync(arg, "utf8"));
  if (!["edu", "work"].includes(card.menu)) throw new Error("menu 는 edu 또는 work");
  const img = resolve(here, card.image), type = extname(img) === ".svg" ? "svg+xml" : extname(img) === ".png" ? "png" : "jpeg";
  card.image = `data:image/${type};base64,` + b64(readFileSync(img)); const files = [];
  if (card.file) files.push(card.file = await seal(x, readFileSync(resolve(here, card.file))));
  const bin = await seal(x, new TextEncoder().encode(JSON.stringify(card))); x.items.push({ bin, files }); save(x); console.log("넣음", card.name, bin);
} else if (cmd === "remove") {
  const x = load(), i = x.items.findIndex((v) => v.bin === arg); if (i < 0) throw new Error("없는 파일이에요");
  for (const f of [x.items[i].bin, ...x.items[i].files]) unlinkSync(at(f)); x.items.splice(i, 1); save(x);
} else if (cmd === "list") {
  const x = load(), priv = await c.subtle.importKey("pkcs8", await unwrap(x), RSA, false, ["decrypt"]);
  for (const { bin } of x.items) { const b = readFileSync(at(bin)), k = await c.subtle.importKey("raw", await c.subtle.decrypt(RSA, priv, b.subarray(0, 256)), "AES-GCM", false, ["decrypt"]), v = JSON.parse(Buffer.from(await c.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(256, 268) }, k, b.subarray(268))).toString()); console.log(bin, v.menu, v.name); }
} else if (cmd === "password") { const x = load(); x.lock = await wrap(await unwrap(x), pw("NEW_PW")); save(x); console.log("바꿨어요"); }
else console.log("init / add / list / remove / password");
