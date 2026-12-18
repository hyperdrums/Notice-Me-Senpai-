// 純粋な計算だけを集めたファイル。electron も document も知らない。
// main.js は require()、renderer.js は <script src="lib.js"> で読む。
// 変更してもよいのは「引数だけで結果が決まる」関数だけ。I/O はここに書かない。

const LANGS = ['ja', 'en'];
const CONFIG_DEFAULTS = { baseUrl: '', intervalSec: 60, notify: true, insecure: false, openViaBaseUrl: false, autoStart: false, lang: 'ja' };

// ---------- 表示文字列 ----------
// {name} の形 for 差し込み。翻訳が欠けていたら日本語に落ちる
const UI = {
  ja: {
    appTitle: 'Notice Me, Senpai!',
    tabList: 'Activity', tabMention: 'Mention', tabAssigned: 'Items', tabSettings: 'Settings', refresh: '更新',
    winMinimize: '最小化', winClose: '閉じる',
    loading: '取得中…', statusCount: '{n} 件', lastUpdated: '最終更新 {time}',
    emptyTodos: 'To-Do はありません', emptyMentions: 'Mention はありません', emptyAssigned: 'アサインされた作業アイテムはありません',
    done: '完了', all: 'All', noneRepo: '(なし)',
    duePrefix: '期限', msDuePrefix: 'MS期限', dueToday: '今日まで', noDueDate: '期限なし',
    dueIn: 'あと{n}日', dueOver: '{n}日超過',
    tabOverdue: '期限超過 {n} 件',
    assignedLimit: '{n} 件まで表示',
    relatedMrs: '関連 MR',
    mrSyncError: 'MR の更新を取得できませんでした。前回取得した情報を表示しています。',
    mrLinkLabel: 'MR !{iid} {title}：{state}',
    mrDraft: '下書き', mrOpen: 'オープン', mrMerged: 'マージ済み', mrClosed: 'クローズ（未マージ）', mrUnknown: '状態不明',
    agoNow: 'たった今', agoMin: '{n}分前', agoHour: '{n}時間前', agoDay: '{n}日前',
    lblBaseUrl: 'GitLab URL',
    lblToken: 'Personal Access Token（スコープ: read_api。完了操作もするなら api）',
    lblInterval: '取得間隔（秒, 最小15）', lblLang: '表示言語 / Language',
    chkNotify: '新着時にデスクトップ通知',
    chkAutoStart: 'Windows ログイン時に起動（最小化）',
    chkInsecure: '証明書エラーを無視（自己署名証明書のオンプレ用）',
    chkOpenViaBaseUrl: 'リンクを GitLab URL のアドレスで開く（トンネル・ポート転送用）',
    btnSave: '保存', saved: '保存しました',
    hintToken: 'トークンは Windows の DPAPI で暗号化して保存されます。',
    tokenSaved: '保存済み（変更時のみ入力）', tokenNew: 'glpat-xxxxxxxx',
    trayOpen: '開く', trayRefresh: '今すぐ更新', trayQuit: '終了', trayTooltip: 'NMS - 未読 {n} 件',
    notifNew: 'GitLab: 新着 {n} 件', notifFrom: 'GitLab: {name}',
    errNotConfigured: '未設定です。設定タブで URL とトークンを入力してください。',
    errConfigRead: '設定ファイルを読み込めませんでした。',
    errTokenDecrypt: 'トークンの復号に失敗しました。設定タブでトークンを再入力してください。',
    errEncryptionUnavailable: 'この環境ではトークンの暗号化機能を利用できません。',
    errConfigSave: '設定を保存できませんでした。',
    tokenReEncrypt: 'トークンの再暗号化が必要です。設定タブで「保存」を押してください。',
    errInvalidToken: 'トークンが無効です (401)',
    errFetch: '取得失敗: {msg}', errDone: '完了処理に失敗: {msg}',
    errAssigned: '作業アイテムの取得に失敗: {msg}（To-Do は更新しました）', errBadResponse: '応答の形式が不正です', errTimeout: '応答がありません',
  },
  en: {
    appTitle: 'Notice Me, Senpai!',
    tabList: 'Activity', tabMention: 'Mentions', tabAssigned: 'Items', tabSettings: 'Settings', refresh: 'Refresh',
    winMinimize: 'Minimize', winClose: 'Close',
    loading: 'Loading…', statusCount: '{n} to-dos', lastUpdated: 'Updated {time}',
    emptyTodos: 'No To-Dos', emptyMentions: 'No mentions', emptyAssigned: 'No work items assigned to you',
    done: 'Done', all: 'All', noneRepo: '(none)',
    duePrefix: 'Due', msDuePrefix: 'Milestone', dueToday: 'today', noDueDate: 'No due date',
    dueIn: 'in {n}d', dueOver: '{n}d overdue',
    tabOverdue: '{n} overdue',
    assignedLimit: 'Showing the first {n}',
    relatedMrs: 'Related MRs',
    mrSyncError: 'Could not refresh MR updates. Showing the last available information.',
    mrLinkLabel: 'MR !{iid} {title}: {state}',
    mrDraft: 'Draft', mrOpen: 'Open', mrMerged: 'Merged', mrClosed: 'Closed (not merged)', mrUnknown: 'Unknown state',
    agoNow: 'just now', agoMin: '{n}m ago', agoHour: '{n}h ago', agoDay: '{n}d ago',
    lblBaseUrl: 'GitLab URL',
    lblToken: 'Personal Access Token (scope: read_api; api if you use Done)',
    lblInterval: 'Polling interval (seconds, min 15)', lblLang: 'Language / 表示言語',
    chkNotify: 'Desktop notification on new items',
    chkAutoStart: 'Start on Windows sign-in (minimized)',
    chkInsecure: 'Ignore certificate errors (self-signed on-prem)',
    chkOpenViaBaseUrl: 'Open links via the GitLab URL (for tunnels / port forwarding)',
    btnSave: 'Save', saved: 'Saved',
    hintToken: 'Tokens are stored encrypted with Windows DPAPI.',
    tokenSaved: 'Saved (type only to change)', tokenNew: 'glpat-xxxxxxxx',
    trayOpen: 'Open', trayRefresh: 'Refresh now', trayQuit: 'Quit', trayTooltip: 'NMS - {n} unread',
    notifNew: 'GitLab: {n} new', notifFrom: 'GitLab: {name}',
    errNotConfigured: 'Not configured. Set the URL and token in the Settings tab.',
    errConfigRead: 'Could not read the configuration file.',
    errTokenDecrypt: 'Could not decrypt the token. Re-enter it in the Settings tab.',
    errEncryptionUnavailable: 'Token encryption is unavailable in this environment.',
    errConfigSave: 'Could not save the settings.',
    tokenReEncrypt: 'The token needs to be re-encrypted. Click Save in the Settings tab.',
    errInvalidToken: 'Invalid token (401)',
    errFetch: 'Fetch failed: {msg}', errDone: 'Could not mark as done: {msg}',
    errAssigned: 'Could not fetch work items: {msg} (To-Dos are up to date)', errBadResponse: 'Unexpected response format', errTimeout: 'No response',
  },
};

// GitLab の action_name のラベル
const ACTIONS = {
  ja: {
    assigned: 'アサイン', mentioned: 'メンション', directly_addressed: 'メンション',
    build_failed: 'CI失敗', marked: 'To-Do追加', approval_required: '承認依頼',
    unmergeable: 'マージ不可', merge_train_removed: 'マージトレイン除外',
    review_requested: 'レビュー依頼', member_access_requested: 'アクセス要求',
    review_submitted: 'レビュー完了',
  },
  en: {
    assigned: 'Assigned', mentioned: 'Mentioned', directly_addressed: 'Mentioned',
    build_failed: 'CI failed', marked: 'To-Do added', approval_required: 'Approval requested',
    unmergeable: 'Unmergeable', merge_train_removed: 'Out of merge train',
    review_requested: 'Review requested', member_access_requested: 'Access requested',
    review_submitted: 'Review submitted',
  },
};

const TYPES = { MergeRequest: 'MR', Issue: 'Issue', WorkItem: 'Work item', Commit: 'Commit', Epic: 'Epic', DesignManagement__Design: 'Design' };

// 作業アイテムタブの issue_type のラベル
const WORK_ITEM_TYPES = {
  ja: { issue: 'Issue', incident: 'インシデント', test_case: 'テストケース', task: 'タスク' },
  en: { issue: 'Issue', incident: 'Incident', test_case: 'Test case', task: 'Task' },
};

// 作業アイテムの取得件数の上限（per_page）
const ASSIGNED_LIMIT = 100;

// 作業アイテムの取得を待つ上限（ミリ秒）
const ASSIGNED_TIMEOUT_MS = 30000;

// 翻訳。lang が無ければ日本語、key が無ければ key をそのまま返す
function tr(lang, key, vars) {
  let s = UI[lang]?.[key] ?? UI.ja[key] ?? key;
  for (const name of Object.keys(vars ?? {})) s = s.split(`{${name}}`).join(String(vars[name]));
  return s;
}

// 未知の action_name は GitLab の生の値をそのまま出す
const actionLabel = (lang, name) => ACTIONS[lang]?.[name] ?? ACTIONS.ja[name] ?? name;

// Mention タブに出す To-Do。GitLab はコメント先頭の @ 指定を directly_addressed、
// 本文中の @ 指定を mentioned として返すので、どちらもメンションとして扱う（#104）
const MENTION_ACTIONS = new Set(['mentioned', 'directly_addressed']);
const isMention = t => MENTION_ACTIONS.has(t?.action_name);

// ---------- ラベルの色 ----------
// To-Do の種類は「分類」で意味を持たないので無彩色（muted）にそろえる（#18）。
// 何かが壊れていて対応が必要な種類だけ danger で強調する。CSS の .t-<名前> に対応させる。
// 新しい action_name を足すときは、どちらにするかをここで明示的に決める（テストで網羅を確認）
const ACTION_TONES = {
  review_requested: 'muted', assigned: 'muted',
  mentioned: 'muted', directly_addressed: 'muted',
  approval_required: 'muted', review_submitted: 'muted',
  marked: 'muted', member_access_requested: 'muted',
  build_failed: 'danger', unmergeable: 'danger', merge_train_removed: 'danger',
};

// 未知の action_name は無色。色を付け忘れた項目もここ落ちするので、テストで網羅を確認する
const actionTone = name => ACTION_TONES[name] ?? 'muted';

// 作業アイテムの種別ごとの色。種別は「分類」で意味を持たないので無彩色にそろえる。
// インシデントだけは対応の急ぎを表すので強調する（期限超過と同じ「危険」の意味）
const WORK_ITEM_TONES = { issue: 'muted', task: 'muted', incident: 'danger', test_case: 'muted' };
const workItemTone = type => WORK_ITEM_TONES[type] ?? 'muted';

// ---------- MR の状態 ----------
// 種別（To-Do の種類・作業アイテムの種別）とは別の見た目にする。CSS の .s-<名前> に対応させる。
// 色だけに頼らないよう、CSS で記号（● ✓ ✕ など）も付ける
const MR_STATUS_LABELS = { open: 'mrOpen', draft: 'mrDraft', merged: 'mrMerged', closed: 'mrClosed', unknown: 'mrUnknown' };
const mrStatus = mr => mr.state === 'merged' ? 'merged'
  : mr.state === 'closed' ? 'closed'
    : mr.state === 'opened' ? (mr.draft ? 'draft' : 'open') : 'unknown';

// ---------- 設定 ----------
// GitLab API の URL。baseUrl の末尾スラッシュを揃える
function apiUrl(baseUrl, p) {
  return `${String(baseUrl).replace(/\/+$/, '')}/api/v4${p}`;
}

// 保存する設定をマージする。トークンが空欄なら既存のものを維持する
function mergeConfig(prev, input) {
  return {
    ...prev,
    baseUrl: String(input.baseUrl || '').trim(),
    intervalSec: Number(input.intervalSec) || CONFIG_DEFAULTS.intervalSec,
    notify: !!input.notify,
    insecure: !!input.insecure,
    openViaBaseUrl: !!input.openViaBaseUrl,
    autoStart: !!input.autoStart,
    lang: LANGS.includes(input.lang) ? input.lang : prev.lang ?? CONFIG_DEFAULTS.lang,
    token: input.token ? String(input.token).trim() : prev.token,
  };
}

// ブラウザで開く URL。GitLab が返すリンク（target_url / web_url）は GitLab 側の external_url で
// 組み立てられるため、トンネルやポート転送で接続していると baseUrl と違うアドレスになる（#106）。
// enabled のときだけ、スキーム・ホスト・ポートを baseUrl のものに差し替える。パスとクエリはそのまま
function browserUrl(url, baseUrl, enabled) {
  if (!enabled) return url;
  try {
    const u = new URL(url);
    const base = new URL(baseUrl);
    const web = /^https?:$/;
    if (!web.test(u.protocol) || !web.test(base.protocol)) return url;
    // host の setter はポートが無いと元のポートを残すので、hostname と port を別に入れる
    u.protocol = base.protocol;
    u.hostname = base.hostname;
    u.port = base.port;
    return u.toString();
  } catch {
    return url;
  }
}

// ポーリング間隔（秒）。最小 15 秒
function intervalSec(value) {
  return Math.max(15, Number(value) || CONFIG_DEFAULTS.intervalSec);
}

// ---------- GitLab のデータ ----------
// 既知の ID（Set）に含まれない To-Do を返す。knownIds が null の初回は空
function freshTodos(knownIds, todos) {
  return knownIds ? todos.filter(t => !knownIds.has(t.id)) : [];
}

const todoRepo = (t, lang = 'ja') => t.project?.path_with_namespace ?? t.group?.full_path ?? tr(lang, 'noneRepo');
const issueRepo = i => i.references?.full?.replace(/[#!]\d+$/, '') ?? String(i.project_id);
const shortName = p => p.split('/').pop();

// To-Do の参照番号。MR だけ !、それ以外（WorkItem を含む）は #。iid が無ければ空
const todoRef = t => (t.target?.iid != null ? `${t.target_type === 'MergeRequest' ? '!' : '#'}${t.target.iid}` : '');

// issue_type が無ければ Issue として扱う
const workItemType = i => i.issue_type || 'issue';

// 未知の issue_type は GitLab の生の値をそのまま出す
const workItemTypeLabel = (lang, type) => WORK_ITEM_TYPES[lang]?.[type] ?? WORK_ITEM_TYPES.ja[type] ?? type;

// 期限ありを近い順に並べ、期限なしと分けて返す。渡した配列は書き換えない
function splitByDue(items) {
  const dated = items.filter(i => i.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date));
  return { dated, undated: items.filter(i => !i.due_date) };
}

// 期限超過の件数。期限なしは超過に数えない（dueInfo に null を渡さないよう dated だけ見る）
function countOverdue(items, opts = {}) {
  return splitByDue(items).dated.filter(i => dueInfo(i.due_date, opts).cls.includes('over')).length;
}

// x-total ヘッダの値を数にする。無い・読めないときは null
const parseTotal = xTotal => (/^\d+$/.test(xTotal ?? '') ? Number(xTotal) : null);

// 上限に達したか。x-total が無い・読めないときは返ってきた件数で判断する
function reachedLimit(xTotal, n, limit = ASSIGNED_LIMIT) {
  const total = parseTotal(xTotal);
  return total !== null ? total > limit : n >= limit;
}

// 作業アイテムの取得結果（Promise.allSettled の 1 要素）→ state への差分。
// 失敗時は前回の一覧を残すため、assigned には触らない。
// 一覧が変わらない成功時はエラーだけ消す。
function assignedPatch(result, lang = 'ja') {
  if (result.status === 'rejected') {
    return { assignedError: tr(lang, 'errAssigned', { msg: result.reason?.message ?? String(result.reason) }) };
  }
  const { items, xTotal, changed = true } = result.value;
  if (!changed) return { assignedError: null };
  return { assigned: items, assignedLimited: reachedLimit(xTotal, items.length), assignedTotal: parseTotal(xTotal) ?? items.length, assignedError: null };
}

// ---------- 表示用の文字列 ----------
// 作業アイテムタブのラベルと、取得できた全アイテムの期限超過を伝える文言。
function assignedTabLabel(items, opts = {}) {
  const { lang = 'ja' } = opts;
  const overdue = countOverdue(items, opts);
  return {
    label: tr(lang, 'tabAssigned'),
    warning: overdue ? tr(lang, 'tabOverdue', { n: overdue }) : '',
  };
}


// 'YYYY-MM-DD' → 表示文字列と色クラス（超過: 赤 / 3日以内: 橙）
// opts = { prefix, today, lang }。today は注入可能。既定は実行日のため、テストでは固定の日付を渡す
function dueInfo(date, opts = {}) {
  const { today = new Date(), lang = 'ja' } = opts;
  const prefix = opts.prefix ?? tr(lang, 'duePrefix');
  const base = new Date(today);
  base.setHours(0, 0, 0, 0);
  const d = new Date(`${date}T00:00:00`);
  const days = Math.round((d - base) / 86400000);
  const rest = days < 0 ? tr(lang, 'dueOver', { n: -days })
    : days === 0 ? tr(lang, 'dueToday')
      : tr(lang, 'dueIn', { n: days });
  return {
    text: `${prefix} ${d.getMonth() + 1}/${d.getDate()} (${rest})`,
    cls: `due${days < 0 ? ' over' : days <= 3 ? ' soon' : ''}`,
  };
}

// ISO 時刻 → 「たった今」「3時間前」などの経過表示
function ago(iso, opts = {}) {
  const { now = Date.now(), lang = 'ja' } = opts;
  const m = Math.floor((now - new Date(iso)) / 60000);
  if (m < 1) return tr(lang, 'agoNow');
  if (m < 60) return tr(lang, 'agoMin', { n: m });
  if (m < 1440) return tr(lang, 'agoHour', { n: Math.floor(m / 60) });
  return tr(lang, 'agoDay', { n: Math.floor(m / 1440) });
}

// ブラウザでは module が無いのでこの行は効かない。Node（テスト）だけ通る
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LANGS, CONFIG_DEFAULTS, TYPES, UI, ACTIONS, WORK_ITEM_TYPES, ACTION_TONES, WORK_ITEM_TONES, ASSIGNED_LIMIT, ASSIGNED_TIMEOUT_MS, tr, actionLabel, isMention, actionTone, workItemTone,
    MR_STATUS_LABELS, mrStatus,
    apiUrl, browserUrl, mergeConfig, intervalSec, freshTodos, todoRepo, issueRepo, shortName, dueInfo, ago,
    todoRef, workItemType, workItemTypeLabel, splitByDue, countOverdue, reachedLimit, assignedPatch, assignedTabLabel,
  };
}
