#!/usr/bin/env node
// Gets a version ready on App Store Connect, up to but never including Submit for Review.
//
//   release.mjs status            the app's versions, builds and what the open version lacks; changes nothing
//   release.mjs prepare           what would be done for the project's version; changes nothing
//   release.mjs prepare --apply   does it, then reads everything back
//   release.mjs setup <AuthKey_XXXXXXXXXX.p8> <issuer ID>   once on each Mac: keeps the key in the Keychain
//
// Run in the project. Version, build and bundle id come from the Xcode project. The words and
// pictures come from <store|docs|.>/release/<version>.json, pictures relative to the project:
//   { "whatsNew": { "en-US": "...", "zh-Hans": "..." },
//     "screenshots": { "APP_IPAD_PRO_3GEN_129": { "en-US": ["store/a.png"] } } }   (optional)
// Pictures not named there stay as Apple carries them over from the last version.
// The key is in the Keychain (service appstoreconnect-api, account = key ID) and is never printed.
// Its IDs are in ~/.config/claude-skills/app-store-connect.json, with one choice:
//   "release": "automatic" (out as soon as Apple approves) or "manual"; without it, as the last version.
import { execFileSync } from 'node:child_process';
import { createHash, sign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const CONFIG = join(homedir(), '.config/claude-skills/app-store-connect.json');
const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {};
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];
const LIVE = ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'];
const fail = m => { console.error('STOP: ' + m); process.exit(1); };
const run = (c, a) => execFileSync(c, a, { encoding: 'utf8' }).trim();
const pause = s => new Promise(r => setTimeout(r, s * 1000));

const [command, ...options] = process.argv.slice(2);
const apply = options.includes('--apply');
if (command === 'setup') await setup(...options);
if (!['status', 'prepare'].includes(command) || options.some(o => o !== '--apply') || (command === 'status' && apply)) fail('usage: release.mjs status | prepare [--apply] | setup <key.p8> <issuer ID>');

// The project
process.chdir(run('git', ['rev-parse', '--show-toplevel']));
const folders = ['.', ...readdirSync('.', { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'Pods').map(d => d.name)];
const projects = folders.flatMap(f => readdirSync(f).filter(n => n.endsWith('.xcodeproj')).map(n => join(f, n)));
if (projects.length !== 1) fail(`expected one Xcode project, found: ${projects.join(', ') || 'none'}`);
const source = readFileSync(join(projects[0], 'project.pbxproj'), 'utf8');
const values = k => [...new Set([...source.matchAll(new RegExp(`\\b${k} = "?([^";]+)"?;`, 'g'))].map(m => m[1].trim()))];
const one = k => { const v = values(k); if (v.length !== 1) fail(`${k} is not one value in the project: ${v.join(', ') || 'none'}`); return v[0]; };

// Apple
// (var: setup runs before this line is reached)
var token, until;
function bearer() {
  if (Date.now() < until) return token;
  if (!config.keyId || !config.issuerId) fail(`no App Store Connect key on this Mac: run release.mjs setup first`);
  let pem;
  try { pem = Buffer.from(run('security', ['find-generic-password', '-s', 'appstoreconnect-api', '-a', config.keyId, '-w']), 'base64').toString(); }
  catch { fail(`the App Store Connect key ${config.keyId} is not in the Keychain`); }
  const part = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const body = part({ alg: 'ES256', kid: config.keyId, typ: 'JWT' }) + '.' + part({ iss: config.issuerId, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  until = Date.now() + 12 * 60e3;
  return token = body + '.' + sign('sha256', Buffer.from(body), { key: pem, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
async function call(method, path, data) {
  // Nothing here may submit or release, whatever is written further down.
  if (method !== 'GET' && !/^\/v1\/(appStoreVersions|appStoreVersionLocalizations|appScreenshotSets|appScreenshots)(\/|$)/.test(path)) fail(`not allowed: ${method} ${path}`);
  if (method !== 'GET' && !apply) fail('a change without --apply');
  const r = await fetch('https://api.appstoreconnect.apple.com' + path, {
    method, headers: { authorization: 'Bearer ' + bearer(), 'content-type': 'application/json' }, body: data && JSON.stringify({ data }),
  });
  if (r.status === 204) return {};
  const json = await r.json().catch(() => ({}));
  if (!r.ok) fail(`Apple refused ${method} ${path.split('?')[0]} (${r.status}): ${(json.errors ?? []).map(e => e.detail ?? e.title).join(' / ')}`);
  return json;
}
const get = p => call('GET', p);
const ref = (type, id) => ({ data: { type, id } });

async function setup(file = '', issuerId = '') {
  const keyId = basename(file).match(/^AuthKey_([A-Z0-9]{10})\b.*\.p8$/)?.[1];
  if (!keyId || !existsSync(file)) fail('the first argument is the file Apple gave, AuthKey_XXXXXXXXXX.p8');
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(issuerId)) fail('the second argument is the Issuer ID, shown above the keys on App Store Connect');
  const secret = readFileSync(file).toString('base64');
  // Through stdin, so that the key is not in the list of running commands.
  execFileSync('security', ['-i'], { input: `add-generic-password -U -a ${keyId} -s appstoreconnect-api -l "App Store Connect API key" -w ${secret}\n` });
  if (run('security', ['find-generic-password', '-s', 'appstoreconnect-api', '-a', keyId, '-w']) !== secret) fail('the Keychain did not keep the key');
  Object.assign(config, { keyId, issuerId });
  const apps = (await call('GET', '/v1/apps?limit=200&fields[apps]=name,bundleId')).data;
  mkdirSync(dirname(CONFIG), { recursive: true });
  writeFileSync(CONFIG, JSON.stringify(config, null, 2) + '\n'); chmodSync(CONFIG, 0o600);
  console.log(`The key works, and is in the Keychain. Apps it can see:\n${apps.map(a => `  ${a.attributes.name} (${a.attributes.bundleId})`).join('\n')}`);
  console.log(`\nApple gives the .p8 file only once: keep a copy in a password manager, then delete ${file}`);
  process.exit(0);
}

const bundles = values('PRODUCT_BUNDLE_IDENTIFIER');
const app = (await get('/v1/apps?limit=200&fields[apps]=name,bundleId')).data.find(a => bundles.includes(a.attributes.bundleId));
if (!app) fail(`no app on App Store Connect with ${bundles.join(', ')}`);
const versions = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data;
const state = v => v.attributes.appVersionState;
const open = versions.filter(v => !LIVE.includes(state(v)));

async function details(version) {
  const languages = (await get(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data;
  const build = (await get(`/v1/appStoreVersions/${version.id}/build`)).data;
  return { build, languages: await Promise.all(languages.map(async l => {
    const sets = (await get(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?limit=50`)).data;
    return { id: l.id, locale: l.attributes.locale, ...l.attributes, sets: await Promise.all(sets.map(async s => ({
      id: s.id, type: s.attributes.screenshotDisplayType, shots: (await get(`/v1/appScreenshotSets/${s.id}/appScreenshots?limit=20`)).data }))) };
  })) };
}
const onPad = values('TARGETED_DEVICE_FAMILY').some(v => v.split(',').map(s => s.trim()).includes('2'));
function lacking(d) {
  const out = [];
  if (!d.build) out.push('no build chosen');
  else if (d.build.attributes.usesNonExemptEncryption == null) out.push('the build has no answer on encryption');
  for (const l of d.languages) {
    if (!l.whatsNew) out.push(`${l.locale}: What's New`);
    if (!l.description) out.push(`${l.locale}: Description`);
    if (!l.keywords) out.push(`${l.locale}: Keywords`);
    if (!l.supportUrl) out.push(`${l.locale}: Support URL`);
    const has = t => l.sets.some(s => s.type.startsWith(t) && s.shots.length);
    if (!has('APP_IPHONE')) out.push(`${l.locale}: iPhone screenshots`);
    if (onPad && !has('APP_IPAD_PRO_3GEN_129')) out.push(`${l.locale}: 13" iPad screenshots`);
    for (const s of l.sets) for (const p of s.shots) if (p.attributes.assetDeliveryState?.state !== 'COMPLETE') out.push(`${l.locale}: ${p.attributes.fileName} is ${p.attributes.assetDeliveryState?.state}`);
  }
  return out;
}
function show(version, d) {
  console.log(`\n${version.attributes.versionString}: ${state(version)}, release ${version.attributes.releaseType}, build ${d.build?.attributes.version ?? 'none'}`);
  for (const l of d.languages) console.log(`  ${l.locale}: ${l.sets.map(s => `${s.type} ${s.shots.length}`).join(', ') || 'no screenshots'}\n${(l.whatsNew ?? "(no What's New)").trim().replace(/^/gm, '    ')}`);
}

console.log(`${app.attributes.name} (${app.attributes.bundleId})`);
if (command === 'status') {
  for (const v of versions.slice(0, 5)) console.log(`  ${v.attributes.versionString}  ${state(v)}`);
  const builds = await get(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5&include=preReleaseVersion`);
  for (const b of builds.data) console.log(`  build ${builds.included?.find(i => i.id === b.relationships.preReleaseVersion.data?.id)?.attributes.version} (${b.attributes.version})  ${b.attributes.processingState}`);
  for (const v of open) { const d = await details(v); show(v, d); if (EDITABLE.includes(state(v))) console.log('  lacks: ' + (lacking(d).join('; ') || 'nothing this can see')); }
  process.exit(0);
}

// What is wanted
const wanted = one('MARKETING_VERSION'), number = one('CURRENT_PROJECT_VERSION');
const file = ['store', 'docs', '.'].map(f => join(f, 'release', wanted + '.json')).find(existsSync);
if (!file) fail(`no release/${wanted}.json in store, docs or the root: write What's New there first`);
const plan = JSON.parse(readFileSync(file, 'utf8'));
let version = versions.find(v => v.attributes.versionString === wanted);
if (version && !EDITABLE.includes(state(version))) fail(`${wanted} is ${state(version)}: it cannot be changed now`);
const other = open.find(v => v !== version);
if (other) fail(`${other.attributes.versionString} is still ${state(other)}: finish or remove that one first`);

const last = versions.find(v => LIVE.includes(state(v)));
const base = version ?? last ?? fail('the first version of an app is made by hand');
const before = await details(base);
const release = { automatic: 'AFTER_APPROVAL', manual: 'MANUAL' }[config.release] ?? (version || base.attributes.releaseType !== 'SCHEDULED' ? base.attributes.releaseType : 'MANUAL');
const locales = before.languages.map(l => l.locale);
for (const l of locales) if (!plan.whatsNew?.[l]?.trim()) fail(`${file} has no What's New for ${l}`);
for (const [l, text] of Object.entries(plan.whatsNew)) {
  if (!locales.includes(l)) fail(`the app has no ${l} on the App Store (it has ${locales.join(', ')})`);
  if (text.length > 4000) fail(`What's New for ${l} is over 4000 characters`);
}
const pictures = Object.entries(plan.screenshots ?? {}).flatMap(([type, by]) => Object.entries(by).map(([locale, files]) => {
  if (!locales.includes(locale)) fail(`screenshots for ${locale}, which the app does not have`);
  if (!files.length || files.length > 10) fail(`${type} ${locale}: 1 to 10 screenshots, not ${files.length}`);
  return { type, locale, files: files.map(path => {
    if (!existsSync(path)) fail(`no such picture: ${path}`);
    const bytes = readFileSync(path); return { path, bytes, md5: createHash('md5').update(bytes).digest('hex') };
  }) };
}));
const same = (set, files) => set && set.shots.length === files.length && set.shots.every((s, i) => s.attributes.sourceFileChecksum === files[i].md5);

const builds = (await get(`/v1/builds?filter[app]=${app.id}&filter[version]=${number}&filter[preReleaseVersion.version]=${wanted}&limit=5`)).data;
const build = builds[0];

console.log(`\nPlan for ${wanted} (${number}), from ${file}:`);
console.log(version ? `- ${wanted} is there already (${state(version)})` : `- make version ${wanted}`);
console.log('- once Apple approves it: ' + { AFTER_APPROVAL: 'released automatically', MANUAL: 'you press Release', SCHEDULED: 'released on the date set' }[release]);
for (const l of locales) console.log(`- What's New, ${l}:\n${plan.whatsNew[l].trim().replace(/^/gm, '    ')}`);
for (const p of pictures) {
  const set = before.languages.find(l => l.locale === p.locale).sets.find(s => s.type === p.type);
  console.log(`- ${p.type} ${p.locale}: ` + (same(set, p.files) ? 'the same pictures are there' : `${p.files.length} pictures${set?.shots.length ? `, in place of the ${set.shots.length} there` : ''}`));
}
console.log(`- build ${number}: ${build ? build.attributes.processingState : 'not at Apple yet'}`);
if (!build || build.attributes.processingState !== 'VALID' || build.attributes.expired) fail(`build ${wanted} (${number}) cannot be chosen yet`);
if (!apply) { console.log('\nNothing changed. Add --apply to do it.'); process.exit(0); }

// Doing it. Each step can be repeated: running this again goes on where it stopped.
if (!version) version = (await call('POST', '/v1/appStoreVersions', { type: 'appStoreVersions',
  attributes: { platform: 'IOS', versionString: wanted, releaseType: release }, relationships: { app: ref('apps', app.id) } })).data;
if (version.attributes.releaseType !== release) version = (await call('PATCH', `/v1/appStoreVersions/${version.id}`, { type: 'appStoreVersions', id: version.id, attributes: { releaseType: release } })).data;
let now = await details(version);
for (let i = 0; i < 10 && now.languages.length < locales.length; i++) { await pause(3); now = await details(version); }
for (const l of locales) {
  const there = now.languages.find(x => x.locale === l) ?? fail(`${wanted} has no ${l} yet; run this again`);
  if (there.whatsNew !== plan.whatsNew[l].trim()) await call('PATCH', `/v1/appStoreVersionLocalizations/${there.id}`, { type: 'appStoreVersionLocalizations', id: there.id, attributes: { whatsNew: plan.whatsNew[l].trim() } });
}
if (now.build?.id !== build.id) await call('PATCH', `/v1/appStoreVersions/${version.id}`, { type: 'appStoreVersions', id: version.id, relationships: { build: ref('builds', build.id) } });
for (const p of pictures) {
  const language = now.languages.find(l => l.locale === p.locale);
  let set = language.sets.find(s => s.type === p.type);
  if (same(set, p.files)) continue;
  set ??= { shots: [], id: (await call('POST', '/v1/appScreenshotSets', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: p.type },
    relationships: { appStoreVersionLocalization: ref('appStoreVersionLocalizations', language.id) } })).data.id };
  // Only in this unreleased version; the one on the App Store keeps its own.
  for (const s of set.shots) await call('DELETE', `/v1/appScreenshots/${s.id}`);
  for (const f of p.files) {
    const shot = (await call('POST', '/v1/appScreenshots', { type: 'appScreenshots', attributes: { fileName: basename(f.path), fileSize: f.bytes.length }, relationships: { appScreenshotSet: ref('appScreenshotSets', set.id) } })).data;
    for (const o of shot.attributes.uploadOperations) {
      const r = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map(h => [h.name, h.value])), body: f.bytes.subarray(o.offset, o.offset + o.length) });
      if (!r.ok) fail(`uploading ${f.path}: ${r.status}`);
    }
    await call('PATCH', `/v1/appScreenshots/${shot.id}`, { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: f.md5 } });
    console.log(`  uploaded ${p.locale} ${basename(f.path)}`);
  }
}

// What Apple has now, not what was sent
now = await details(version);
// Apple is some seconds behind itself: a picture just sent can still be processing, or read back without its checksum.
const wrong = () => pictures.filter(p => !same(now.languages.find(l => l.locale === p.locale).sets.find(s => s.type === p.type), p.files));
const processing = () => now.languages.some(l => l.sets.some(s => s.shots.some(p => !['COMPLETE', 'FAILED'].includes(p.attributes.assetDeliveryState?.state))));
for (let i = 0; i < 20 && (processing() || wrong().length); i++) { await pause(5); now = await details(version); }
show(version, now);
const missing = lacking(now);
if ((await get(`/v1/appStoreVersions/${version.id}`)).data.attributes.releaseType !== release) missing.push('release is not ' + release);
for (const l of locales) if (now.languages.find(x => x.locale === l).whatsNew?.trim() !== plan.whatsNew[l].trim()) missing.push(`${l}: What's New is not as written`);
if (now.build?.id !== build.id) missing.push(`build ${number} was not taken`);
for (const p of wrong()) missing.push(`${p.type} ${p.locale}: not the pictures sent, or not in order`);
if (missing.length) fail('not ready: ' + missing.join('; '));
console.log(`\nReady, not submitted: https://appstoreconnect.apple.com/apps/${app.id}/distribution/ios/version/inflight`);
