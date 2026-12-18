const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  LANGS, CONFIG_DEFAULTS, TYPES, UI, ACTIONS, WORK_ITEM_TYPES, ACTION_TONES, WORK_ITEM_TONES, ASSIGNED_LIMIT, tr, actionLabel, isMention, actionTone, workItemTone,
  MR_STATUS_LABELS, mrStatus,
  apiUrl, browserUrl, mergeConfig, intervalSec, freshTodos, todoRepo, issueRepo, shortName, dueInfo, ago,
  todoRef, workItemType, workItemTypeLabel, splitByDue, countOverdue, reachedLimit, assignedPatch, assignedTabLabel,
} = require('../src/lib.js');

// ---------- apiUrl ----------
test('apiUrl: baseUrl の末尾スラッシュを揃える', () => {
  assert.equal(apiUrl('https://gitlab.com', '/todos'), 'https://gitlab.com/api/v4/todos');
  assert.equal(apiUrl('https://gitlab.com/', '/todos'), 'https://gitlab.com/api/v4/todos');
  assert.equal(apiUrl('https://gitlab.example.com///', '/todos?state=pending'),
    'https://gitlab.example.com/api/v4/todos?state=pending');
});

// ---------- mergeConfig ----------
test('mergeConfig: トークンが空欄なら既存を維持する', () => {
  const prev = { token: 'glpat-old' };
  assert.equal(mergeConfig(prev, { token: '' }).token, 'glpat-old');
  assert.equal(mergeConfig(prev, {}).token, 'glpat-old');
  assert.equal(mergeConfig(prev, { token: '  glpat-new  ' }).token, 'glpat-new');
});

test('mergeConfig: 入力値を正しい型に直す', () => {
  const c = mergeConfig({ token: 't' }, {
    baseUrl: '  https://gitlab.com  ', intervalSec: '120', notify: 1, insecure: 0, openViaBaseUrl: 'on', autoStart: true,
  });
  assert.equal(c.baseUrl, 'https://gitlab.com');
  assert.equal(c.intervalSec, 120);
  assert.equal(c.notify, true);
  assert.equal(c.insecure, false);
  assert.equal(c.openViaBaseUrl, true);
  assert.equal(c.autoStart, true);
});

test('mergeConfig: リンクの差し替えは既定でオフ', () => {
  assert.equal(CONFIG_DEFAULTS.openViaBaseUrl, false);
  assert.equal(mergeConfig({}, {}).openViaBaseUrl, false);
});

// ---------- browserUrl（#106） ----------
test('browserUrl: オフなら GitLab が返した URL のまま', () => {
  const url = 'http://192.168.0.10/group/proj/-/merge_requests/42';
  assert.equal(browserUrl(url, 'http://localhost:8080', false), url);
  assert.equal(browserUrl(url, 'http://localhost:8080', undefined), url);
});

test('browserUrl: オンならスキーム・ホスト・ポートだけ baseUrl に差し替える', () => {
  assert.equal(browserUrl('http://192.168.0.10/group/proj/-/merge_requests/42?tab=diffs#note_1', 'http://localhost:8080', true),
    'http://localhost:8080/group/proj/-/merge_requests/42?tab=diffs#note_1');
  assert.equal(browserUrl('http://192.168.0.10/group/proj/-/issues/7', 'https://localhost:8443/', true),
    'https://localhost:8443/group/proj/-/issues/7');
});

test('browserUrl: baseUrl にポートが無ければ元のポートを残さない', () => {
  assert.equal(browserUrl('http://gitlab.internal:8929/g/p/-/issues/1', 'https://gitlab.example.com', true),
    'https://gitlab.example.com/g/p/-/issues/1');
});

test('browserUrl: baseUrl が不正・http(s) 以外なら差し替えない', () => {
  const url = 'http://192.168.0.10/g/p/-/issues/1';
  assert.equal(browserUrl(url, '', true), url);
  assert.equal(browserUrl(url, 'localhost:8080', true), url);
  assert.equal(browserUrl(url, 'ftp://localhost', true), url);
  assert.equal(browserUrl('not a url', 'http://localhost:8080', true), 'not a url');
});

test('mergeConfig: 取得間隔が不正なら既定の 60 秒', () => {
  assert.equal(mergeConfig({}, { intervalSec: 'abc' }).intervalSec, CONFIG_DEFAULTS.intervalSec);
  assert.equal(mergeConfig({}, { intervalSec: '' }).intervalSec, CONFIG_DEFAULTS.intervalSec);
});

test('mergeConfig: 言語は既定値と指定値、未知の値は据え置き', () => {
  assert.equal(mergeConfig({ lang: 'ja' }, {}).lang, 'ja');
  assert.equal(mergeConfig({ lang: 'ja' }, { lang: 'en' }).lang, 'en');
  assert.equal(mergeConfig({ lang: 'en' }, { lang: 'de' }).lang, 'en');   // 無い言語は無視
  assert.equal(CONFIG_DEFAULTS.lang, 'ja');
});

// ---------- intervalSec ----------
test('intervalSec: 最小 15 秒、不正値は既定', () => {
  assert.equal(intervalSec(60), 60);
  assert.equal(intervalSec(5), 15);
  assert.equal(intervalSec(0), CONFIG_DEFAULTS.intervalSec);
  assert.equal(intervalSec(undefined), CONFIG_DEFAULTS.intervalSec);
});

// ---------- freshTodos ----------
test('freshTodos: 初回（knownIds が null）は新着なし扱い', () => {
  assert.deepEqual(freshTodos(null, [{ id: 1 }, { id: 2 }]), []);
});

test('freshTodos: 既知の ID を除いて残す', () => {
  const known = new Set([1, 2]);
  const fresh = freshTodos(known, [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(fresh, [{ id: 3 }]);
});

test('freshTodos: 変わらなければ空', () => {
  assert.deepEqual(freshTodos(new Set([1]), [{ id: 1 }]), []);
});

// ---------- dueInfo ----------
const TODAY = new Date('2026-11-03T12:00:00');

test('dueInfo: 期限を過ぎたら赤（over）', () => {
  const d = dueInfo('2026-11-01', { prefix: '期限', today: TODAY });
  assert.equal(d.cls, 'due over');
  assert.equal(d.text, '期限 11/1 (2日超過)');
});

test('dueInfo: 今日と3日以内は橙（soon）', () => {
  assert.equal(dueInfo('2026-11-03', { today: TODAY }).cls, 'due soon');
  assert.equal(dueInfo('2026-11-06', { today: TODAY }).cls, 'due soon');
  assert.equal(dueInfo('2026-11-03', { today: TODAY }).text, '期限 11/3 (今日まで)');
  assert.equal(dueInfo('2026-11-06', { today: TODAY }).text, '期限 11/6 (あと3日)');
});

test('dueInfo: 4日以降は色なし', () => {
  assert.equal(dueInfo('2026-11-07', { today: TODAY }).cls, 'due');
});

test('dueInfo: prefix を変えられる（マイルストーン期限）', () => {
  assert.equal(dueInfo('2026-11-10', { prefix: 'MS期限', today: TODAY }).text, 'MS期限 11/10 (あと7日)');
});

test('dueInfo: prefix を省略すると言語で決まる', () => {
  assert.equal(dueInfo('2026-11-10', { today: TODAY, lang: 'en' }).text, 'Due 11/10 (in 7d)');
  assert.equal(dueInfo('2026-11-01', { today: TODAY, lang: 'en' }).text, 'Due 11/1 (2d overdue)');
});

// ---------- ago ----------
const NOW = new Date('2026-11-03T12:00:00').getTime();
const minsAgo = (m, lang) => ago(new Date(NOW - m * 60000).toISOString(), { now: NOW, lang });

test('ago: 経過時間の表示', () => {
  assert.equal(minsAgo(0), 'たった今');
  assert.equal(minsAgo(59), '59分前');
  assert.equal(minsAgo(60), '1時間前');
  assert.equal(minsAgo(180), '3時間前');
  assert.equal(minsAgo(1440), '1日前');
  assert.equal(minsAgo(2880), '2日前');
});

test('ago: 英語', () => {
  assert.equal(minsAgo(0, 'en'), 'just now');
  assert.equal(minsAgo(45, 'en'), '45m ago');
  assert.equal(minsAgo(180, 'en'), '3h ago');
  assert.equal(minsAgo(2880, 'en'), '2d ago');
});

// ---------- リポジトリ名の抽出 ----------
test('todoRepo: プロジェクト → グループ → (なし) の順に落とす', () => {
  assert.equal(todoRepo({ project: { path_with_namespace: 'group/proj' } }), 'group/proj');
  assert.equal(todoRepo({ group: { full_path: 'group' } }), 'group');
  assert.equal(todoRepo({}), '(なし)');
  assert.equal(todoRepo({}, 'en'), '(none)');
});

test('issueRepo: references.full の末尾 #12 !34 を落とす', () => {
  assert.equal(issueRepo({ references: { full: 'group/proj!12' } }), 'group/proj');
  assert.equal(issueRepo({ references: { full: 'group/proj#7' } }), 'group/proj');
  assert.equal(issueRepo({ project_id: 7 }), '7');
});

test('shortName: 末尾の名前だけ残す', () => {
  assert.equal(shortName('group/sub/proj'), 'proj');
});

// ---------- 作業アイテムタブ ----------
test('workItemType: issue_type が無ければ issue', () => {
  assert.equal(workItemType({ issue_type: 'task' }), 'task');
  assert.equal(workItemType({}), 'issue');
  assert.equal(workItemType({ issue_type: null }), 'issue');
});

test('workItemTypeLabel: 日英のラベル', () => {
  assert.deepEqual(['issue', 'incident', 'test_case', 'task'].map(t => workItemTypeLabel('ja', t)),
    ['Issue', 'インシデント', 'テストケース', 'タスク']);
  assert.deepEqual(['issue', 'incident', 'test_case', 'task'].map(t => workItemTypeLabel('en', t)),
    ['Issue', 'Incident', 'Test case', 'Task']);
});

test('workItemTypeLabel: 未知の種別は生の値を返す', () => {
  assert.equal(workItemTypeLabel('ja', 'future_type'), 'future_type');
  assert.equal(workItemTypeLabel('en', 'future_type'), 'future_type');
});

test('splitByDue: 期限が近い順に並べ、期限なしを分ける', () => {
  const items = [
    { iid: 1, due_date: null }, { iid: 2, due_date: '2026-12-01' }, { iid: 3 },
    { iid: 4, due_date: '2026-11-01' }, { iid: 5, due_date: '2026-11-15' },
  ];
  const { dated, undated } = splitByDue(items);
  assert.deepEqual(dated.map(i => i.iid), [4, 5, 2]);
  assert.deepEqual(undated.map(i => i.iid), [1, 3]);
  // 渡した配列は書き換えない
  assert.deepEqual(items.map(i => i.iid), [1, 2, 3, 4, 5]);
});

test('countOverdue: 期限なしは超過に数えない（今日までも超過ではない）', () => {
  const items = [
    { due_date: '2026-11-01' }, { due_date: '2026-11-02' }, { due_date: '2026-11-03' },
    { due_date: '2026-11-04' }, { due_date: null }, {},
  ];
  assert.equal(countOverdue(items, { today: TODAY }), 2);
});

test('assignedTabLabel: Items と日英の期限超過文言を別々に返す', () => {
  const items = [{ due_date: '2026-11-01' }, { due_date: '2026-11-02' }, {}];
  assert.deepEqual(assignedTabLabel(items, { today: TODAY }), { label: 'Items', warning: '期限超過 2 件' });
  assert.deepEqual(assignedTabLabel(items, { today: TODAY, lang: 'en' }), { label: 'Items', warning: '2 overdue' });
});

test('assignedTabLabel: 期限超過が無ければ警告文言は空', () => {
  const items = [{ due_date: '2026-11-03' }, { due_date: '2026-11-10' }, { due_date: null }, {}];
  for (const lang of ['ja', 'en']) {
    assert.deepEqual(assignedTabLabel(items, { today: TODAY, lang }), { label: 'Items', warning: '' });
    assert.deepEqual(assignedTabLabel([], { lang }), { label: 'Items', warning: '' });
  }
});

test('reachedLimit: x-total があれば上限を超えたかで決まる', () => {
  assert.equal(reachedLimit('101', 100), true);
  assert.equal(reachedLimit('100', 100), false);   // ちょうど 100 件は全件取れている
  assert.equal(reachedLimit('12', 12), false);
  assert.equal(ASSIGNED_LIMIT, 100);
});

test('reachedLimit: x-total が無ければ返ってきた件数で決まる', () => {
  assert.equal(reachedLimit(null, 100), true);
  assert.equal(reachedLimit(undefined, 100), true);
  assert.equal(reachedLimit('', 100), true);
  assert.equal(reachedLimit('abc', 100), true);
  assert.equal(reachedLimit(null, 99), false);
});

test('assignedPatch: 成功なら一覧を差し替えてエラーを消す', () => {
  const items = [{ id: 1 }];
  assert.deepEqual(
    assignedPatch({ status: 'fulfilled', value: { items, xTotal: '1' } }),
    { assigned: items, assignedLimited: false, assignedTotal: 1, assignedError: null },
  );
  const full = Array.from({ length: 100 }, (_, id) => ({ id }));
  assert.equal(assignedPatch({ status: 'fulfilled', value: { items: full, xTotal: '150' } }).assignedLimited, true);
});

test('assignedPatch: 総数は x-total、無ければ返ってきた件数', () => {
  const full = Array.from({ length: 100 }, (_, id) => ({ id }));
  assert.equal(assignedPatch({ status: 'fulfilled', value: { items: full, xTotal: '150' } }).assignedTotal, 150);
  assert.equal(assignedPatch({ status: 'fulfilled', value: { items: full, xTotal: null } }).assignedTotal, 100);
  assert.equal(assignedPatch({ status: 'fulfilled', value: { items: full, xTotal: 'abc' } }).assignedTotal, 100);
});

test('assignedPatch: 失敗なら前回の一覧に触らず、部分的な失敗だと分かる文言を返す', () => {
  const failed = { status: 'rejected', reason: new Error('HTTP 500') };
  assert.deepEqual(assignedPatch(failed), { assignedError: '作業アイテムの取得に失敗: HTTP 500（To-Do は更新しました）' });
  assert.deepEqual(assignedPatch(failed, 'en'),
    { assignedError: 'Could not fetch work items: HTTP 500 (To-Dos are up to date)' });
});

test('todoRef: MR は !、WorkItem を含むそれ以外は #', () => {
  assert.equal(todoRef({ target_type: 'MergeRequest', target: { iid: 3 } }), '!3');
  assert.equal(todoRef({ target_type: 'Issue', target: { iid: 3 } }), '#3');
  assert.equal(todoRef({ target_type: 'WorkItem', target: { iid: 3 } }), '#3');
  assert.equal(todoRef({ target_type: 'Commit', target: {} }), '');
  assert.equal(todoRef({ target_type: 'Issue' }), '');
});

// ---------- 翻訳 ----------
test('tr: 言語で切り替わり、{n} を差し込む', () => {
  for (const lang of ['ja', 'en']) {
    assert.equal(tr(lang, 'tabList'), 'Activity');
    assert.equal(tr(lang, 'tabAssigned'), 'Items');
    assert.equal(tr(lang, 'tabSettings'), 'Settings');
    assert.equal(tr(lang, 'all'), 'All');
  }
  assert.equal(tr('ja', 'statusCount', { n: 4 }), '4 件');
  assert.equal(tr('en', 'statusCount', { n: 4 }), '4 to-dos');
  assert.equal(tr('ja', 'assignedLimit', { n: 100 }), '100 件まで表示');
  assert.equal(tr('en', 'assignedLimit', { n: 100 }), 'Showing the first 100');
});

test('tr: 未知の lang は日本語、未知の key はそのまま返す', () => {
  assert.equal(tr('fr', 'tabAssigned'), 'Items');
  assert.equal(tr('fr', 'refresh'), '更新');
  assert.equal(tr('en', 'shikatanai_key'), 'shikatanai_key');
});

test('tr: 設定ファイルの読込失敗とトークンの復号失敗を日英で区別する', () => {
  assert.equal(tr('ja', 'errConfigRead'), '設定ファイルを読み込めませんでした。');
  assert.equal(tr('ja', 'errTokenDecrypt'), 'トークンの復号に失敗しました。設定タブでトークンを再入力してください。');
  assert.equal(tr('en', 'errConfigRead'), 'Could not read the configuration file.');
  assert.equal(tr('en', 'errTokenDecrypt'), 'Could not decrypt the token. Re-enter it in the Settings tab.');
});

test('actionLabel: GitLab の action_name をラベルにする', () => {
  assert.equal(actionLabel('ja', 'review_requested'), 'レビュー依頼');
  assert.equal(actionLabel('en', 'review_requested'), 'Review requested');
  assert.equal(actionLabel('ja', 'build_failed'), 'CI失敗');
  assert.equal(actionLabel('en', 'build_failed'), 'CI failed');
});

test('actionLabel: 未知の action は GitLab の生の値を返す', () => {
  assert.equal(actionLabel('en', 'future_action'), 'future_action');
});

test('isMention: mentioned と directly_addressed をメンションとして扱う（#104）', () => {
  assert.equal(isMention({ action_name: 'mentioned' }), true);
  assert.equal(isMention({ action_name: 'directly_addressed' }), true);
  assert.equal(isMention({ action_name: 'assigned' }), false);
  assert.equal(isMention({ action_name: 'review_requested' }), false);
  assert.equal(isMention(undefined), false);
});

test('isMention: ラベルが「メンション」の action はすべて Mention タブに振り分ける', () => {
  for (const name of Object.keys(ACTIONS.ja)) {
    assert.equal(isMention({ action_name: name }), actionLabel('ja', name) === actionLabel('ja', 'mentioned'), name);
  }
});

test('翻訳: ja と en でキーが揃っている', () => {
  assert.deepEqual(Object.keys(UI.en).sort(), Object.keys(UI.ja).sort());
  assert.deepEqual(Object.keys(ACTIONS.en).sort(), Object.keys(ACTIONS.ja).sort());
});

test('翻訳: 差し込み変数が ja/en で揃っている', () => {
  const vars = s => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
  for (const key of Object.keys(UI.ja)) {
    assert.equal(vars(UI.en[key]), vars(UI.ja[key]), `key=${key}`);
  }
});

test('翻訳: 空文字の訳がない', () => {
  for (const lang of LANGS) {
    for (const [key, value] of Object.entries(UI[lang])) {
      assert.ok(String(value).length > 0, `${lang}.${key} が空`);
    }
  }
});

test('TYPES: target_type の略称', () => {
  assert.equal(TYPES.MergeRequest, 'MR');
  assert.equal(TYPES.Issue, 'Issue');
  assert.equal(TYPES.WorkItem, 'Work item');
  assert.equal(TYPES.Epic, 'Epic');
});

// ---------- ラベルの色 ----------
test('ACTION_TONES: 翻訳を持つ action_name は必ず色を持ち、日英の一覧も揃っている', () => {
  const missing = Object.keys(ACTIONS.ja).filter(k => !ACTION_TONES[k]);
  assert.deepEqual(missing, [], `色が付いていない action_name: ${missing.join(', ')}`);
  assert.deepEqual(Object.keys(ACTIONS.en).sort(), Object.keys(ACTIONS.ja).sort());
});

test('actionTone: 分類は無彩色、壊れているものだけ danger（#18）', () => {
  assert.equal(actionTone('review_requested'), 'muted');
  assert.equal(actionTone('assigned'), 'muted');
  assert.equal(actionTone('mentioned'), 'muted');
  assert.equal(actionTone('build_failed'), 'danger');
  assert.equal(actionTone('unmergeable'), 'danger');
  assert.equal(actionTone('何らかの新しいアクション'), 'muted');
  assert.deepEqual([...new Set(Object.values(ACTION_TONES))].sort(), ['danger', 'muted']);
});

test('workItemTone: 翻訳を持つ種別は必ず色を持つ', () => {
  const missing = Object.keys(WORK_ITEM_TYPES.ja).filter(k => !WORK_ITEM_TONES[k]);
  assert.deepEqual(missing, [], `色が付いていない issue_type: ${missing.join(', ')}`);
  assert.equal(workItemTone('incident'), 'danger');
  assert.equal(workItemTone('issue'), 'muted');
  assert.equal(workItemTone('unknown_type'), 'muted');
});

test('CSS はダーク固定で、種別の色クラスは各 1 定義', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.css'), 'utf8');
  assert.match(css, /:root\s*\{\s*color-scheme:\s*dark\s*;/);
  assert.doesNotMatch(css, /prefers-color-scheme/);
  const tones = new Set([...Object.values(ACTION_TONES), ...Object.values(WORK_ITEM_TONES)]);
  for (const tone of tones) {
    // 色の定義だけを数える（`.tag.t-danger` のような見た目の上書きは除く）
    const n = [...css.matchAll(new RegExp(`(?<![\\w-])\\.t-${tone}\\s*\\{\\s*--tone:`, 'g'))].length;
    assert.equal(n, 1, `.t-${tone} の色定義は 1 つ必要`);
  }
});

// ---------- MR の状態（#18） ----------
test('mrStatus: 状態と下書きを見た目の種類に寄せる', () => {
  assert.equal(mrStatus({ state: 'opened' }), 'open');
  assert.equal(mrStatus({ state: 'opened', draft: true }), 'draft');
  assert.equal(mrStatus({ state: 'merged', draft: true }), 'merged');
  assert.equal(mrStatus({ state: 'closed' }), 'closed');
  assert.equal(mrStatus({ state: 'locked' }), 'unknown');
});

test('MR の各状態は日英の文言、1 つの色定義、固有の記号を持つ', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.css'), 'utf8');
  const marks = new Set();
  for (const kind of Object.keys(MR_STATUS_LABELS)) {
    const colors = css.matchAll(new RegExp(`\\.s-${kind}\\s*\\{\\s*--status:`, 'g'));
    assert.equal([...colors].length, 1, `.s-${kind} の色定義は 1 つ必要`);
    const mark = css.match(new RegExp(`\\.s-${kind}::before\\s*\\{\\s*content:\\s*'([^']+)'`))?.[1];
    assert.ok(mark && !marks.has(mark), `.s-${kind} に固有の記号がない`);
    marks.add(mark);
  }
  const labels = Object.values(MR_STATUS_LABELS);
  for (const lang of ['ja', 'en']) {
    const translations = labels.map(label => UI[lang][label]);
    assert.ok(translations.every(Boolean), `${lang} の状態の訳がない`);
    assert.equal(new Set(translations).size, labels.length, `${lang} の状態の訳は重複できない`);
  }
});

test('配色: 絞り込みの選択中に警告色（赤）を使わない', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.css'), 'utf8');
  // 選択中の面（--button-face）と警告面（--danger）が別の変数に分かれていること。
  // 実装の書き方は自由で、選択中に赤が来ないことだけを保証する
  const face = css.match(/--button-face:\s*var\((--[\w-]+)\)/);
  const danger = css.match(/--danger:\s*var\((--[\w-]+)\)/);
  assert.ok(face && danger, '選択面と警告色の定義がない');
  assert.notEqual(face[1], danger[1], '選択中の面に警告色と同じ変数は使えない');
  // 選択面の正体はライム（操作色）
  const lime = css.match(/--lime:\s*(#[0-9a-fA-F]{3,8})/);
  const faceVar = css.match(new RegExp(`\\${face[1]}:\\s*(#[0-9a-fA-F]{3,8}|var\\(--[\\w-]+\\))`));
  assert.ok(lime && faceVar, 'ライムと選択面の定義がない');
  const faceColor = faceVar[1].startsWith('var') ? css.match(new RegExp(`${faceVar[1].slice(4, -1)}:\\s*(#[0-9a-fA-F]{3,8})`))?.[1] : faceVar[1];
  assert.equal(faceColor?.toLowerCase(), lime[1].toLowerCase(), '選択中の面はライムでなければならない');
});

// ---------- 言語設定が見つけられるか ----------
test('言語セレクトは日英どちらの表記も持つ', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.match(html, /<option value="ja">日本語 \(Japanese\)<\/option>/);
  assert.match(html, /<option value="en">English \(英語\)<\/option>/);
});

test('言語のラベルはどちらの言語でも探せる', () => {
  assert.ok(tr('ja', 'lblLang').includes('Language'), tr('ja', 'lblLang'));
  assert.ok(tr('en', 'lblLang').includes('表示言語'), tr('en', 'lblLang'));
});

// ---------- README ----------
// GitHub のアンカー生成（小文字化 → 記号除去 → 空白ごとにハイフン）を再現する。
// github-slugger は空白を 1 つずつハイフンに置き換えるので、連続空白を潰さないこと。
const slug = (s) =>
  s.trim().toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/ /g, '-');

test('README の内部リンクは全て実際の見出しを指している', () => {
  const md = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const headings = new Set(
    [...md.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1]))
  );
  for (const m of md.matchAll(/\]\(#([^)]+)\)/g)) {
    assert.ok(headings.has(m[1]), `存在しない見出し: #${m[1]}`);
  }
  assert.ok([...md.matchAll(/\]\(#([^)]+)\)/g)].length >= 5, '内部リンクが少なすぎる（目次が消えていないか）');
});
