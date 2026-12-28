

const $ = id => document.getElementById(id);

const audio = $('audio');

let sb = null;

let user = null;

let rows = [];

let current = null;

let stopTimer = null;

let playMode = 'batter';

let activeObjectUrl = null;

const DB = 'maddogs-audio-v1';

const STORE = 'tracks';

const BUCKET = 'maddogs-songs';

function isPitcherMode(mode) {

  return mode === 'starter' || mode === 'relief';

}

function defaultDuration(mode) {

  return isPitcherMode(mode) ? 90 : 20;

}

function dbopen() {

  return new Promise((res, rej) => {

    const r = indexedDB.open(DB, 1);

    r.onupgradeneeded = () => {

      if (!r.result.objectStoreNames.contains(STORE)) {

        r.result.createObjectStore(STORE);

      }

    };

    r.onsuccess = () => res(r.result);

    r.onerror = () => rej(r.error);

  });

}

async function cachePut(id, blob) {

  const d = await dbopen();

  return new Promise((res, rej) => {

    const t = d.transaction(STORE, 'readwrite');

    t.objectStore(STORE).put(blob, id);

    t.oncomplete = () => {

      d.close();

      res();

    };

    t.onerror = () => {

      d.close();

      rej(t.error);

    };

  });

}

async function cacheGet(id) {

  const d = await dbopen();

  return new Promise((res, rej) => {

    const r = d.transaction(STORE).objectStore(STORE).get(id);

    r.onsuccess = () => {

      const value = r.result;

      d.close();

      res(value);

    };

    r.onerror = () => {

      d.close();

      rej(r.error);

    };

  });

}

function cfg() {

  try {

    return JSON.parse(localStorage.getItem('maddogs-sb') || '{}');

  } catch {

    return {};

  }

}

function setMsg(t) {

  $('manageMsg').textContent = t;

}

function status(t) {

  $('nowstatus').textContent = t;

}

function setNet() {

  $('net').textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE';

  $('net').style.color = navigator.onLine ? '#bde8ce' : '#ffd0a5';

}

window.addEventListener('online', setNet);

window.addEventListener('offline', setNet);

setNet();

function normalizePlayer(p) {

  return {

    id: p.id,

    number: p.player_number,

    name: p.player_name,

    song_name: p.song_name || '',

    audio_path: p.storage_path,

    start_sec: p.chorus_start_seconds,

    duration_sec: p.playback_seconds,

    chance_song_name: p.chance_song_name || '',

    chance_audio_path: p.chance_storage_path,

    chance_start_sec: p.chance_chorus_start_seconds,

    chance_duration_sec: p.chance_playback_seconds,

    starter_song_name: p.starter_song_name || '',

    starter_audio_path: p.starter_storage_path,

    starter_start_sec: p.starter_chorus_start_seconds,

    starter_duration_sec: p.starter_playback_seconds,

    relief_song_name: p.relief_song_name || '',

    relief_audio_path: p.relief_storage_path,

    relief_start_sec: p.relief_chorus_start_seconds,

    relief_duration_sec: p.relief_playback_seconds

  };

}

function init() {

  const saved = localStorage.getItem('maddogs-players');

  if (saved) {

    try {

      rows = JSON.parse(saved);

    } catch (e) {

      rows = [];

      console.error('選手一覧の読み込み失敗', e);

    }

  }

  render();

  if (!navigator.onLine) {

    $('setup').classList.add('hidden');

    $('auth').classList.add('hidden');

    status(rows.length

      ? rows.length + '名の選手をオフライン表示中'

      : '選手一覧がありません。オンラインで同期してください。');

    return;

  }

  const c = cfg();

  if (!c.url || !c.key) {

    $('setup').classList.remove('hidden');

    return;

  }

  if (!window.supabase) {

    $('setup').classList.add('hidden');

    $('auth').classList.add('hidden');

    status(rows.length

      ? rows.length + '名の選手を端末から表示中'

      : '接続ライブラリを読み込めません。');

    return;

  }

  sb = window.supabase.createClient(c.url, c.key);

  $('auth').classList.remove('hidden');

  sb.auth.getSession().then(({ data, error }) => {

    if (error) {

      $('authmsg').textContent = error.message;

      return;

    }

    if (data.session) {

      user = data.session.user;

      afterLogin();

    }

  });

}

$('saveconfig').onclick = () => {

  localStorage.setItem('maddogs-sb', JSON.stringify({

    url: $('sburl').value.trim(),

    key: $('sbkey').value.trim()

  }));

  location.reload();

};

$('login').onclick = async () => {

  const { data, error } = await sb.auth.signInWithPassword({

    email: $('email').value,

    password: $('password').value

  });

  if (error) {

    $('authmsg').textContent = error.message;

    return;

  }

  user = data.user;

  await afterLogin();

};

$('logout').onclick = async () => {

  await sb.auth.signOut();

  user = null;

  $('manage').classList.add('hidden');

  $('auth').classList.remove('hidden');

};

async function afterLogin() {

  $('auth').classList.add('hidden');

  $('setup').classList.add('hidden');

  await loadRows();

}

async function loadRows() {

  const saved = localStorage.getItem('maddogs-players');

  if (saved) {

    try {

      rows = JSON.parse(saved);

      render();

      status(rows.length + '名の選手を端末から読み込みました');

    } catch (e) {

      console.error('保存データの読み込み失敗', e);

    }

  }

  if (!navigator.onLine || !sb || !user) {

    if (!saved) {

      rows = [];

      render();

      status('選手一覧がありません。オンラインで同期してください。');

    } else {

      status(rows.length + '名の選手をオフライン表示中');

    }

    return;

  }

  status('選手情報を取得しています…');

  const { data, error } = await sb

    .from('players')

    .select('*')

    .order('player_number', { ascending: true });

  if (error) {

    status('保存済み選手一覧を表示中：' + error.message);

    return;

  }

  rows = (data || []).map(normalizePlayer);

  localStorage.setItem('maddogs-players', JSON.stringify(rows));

  render();

  status(rows.length + '名の選手を読み込みました');

}

function songFields(mode) {

  if (mode === 'starter') {

    return {

      path: 'starter_audio_path',

      name: 'starter_song_name',

      start: 'starter_start_sec',

      duration: 'starter_duration_sec',

      label: '先発登板曲'

    };

  }

  if (mode === 'relief') {

    return {

      path: 'relief_audio_path',

      name: 'relief_song_name',

      start: 'relief_start_sec',

      duration: 'relief_duration_sec',

      label: 'リリーフ登板曲'

    };

  }

  if (mode === 'chance') {

    return {

      path: 'chance_audio_path',

      name: 'chance_song_name',

      start: 'chance_start_sec',

      duration: 'chance_duration_sec',

      label: 'チャンス曲'

    };

  }

  return {

    path: 'audio_path',

    name: 'song_name',

    start: 'start_sec',

    duration: 'duration_sec',

    label: '通常曲'

  };

}

function songDisplay(p, mode) {

  const f = songFields(mode);

  const name = String(p[f.name] || '').trim();

  if (!p[f.path]) {

    return name

      ? name + '（音源未登録）'

      : '未登録';

  }

  return name || '曲名未入力';

}

function render() {

  $('players').innerHTML = '';

  if (!rows.length) {

    $('players').innerHTML =

      '<p class="muted">選手がまだ登録されていません。</p>';

  }

  rows.forEach(p => {

    const card = document.createElement('div');

    card.className = 'player';

    const number = document.createElement('div');

    number.className = 'number';

    number.textContent = p.number ?? '';

    const name = document.createElement('div');

    name.className = 'pname';

    name.textContent = p.name || '';

    const buttons = document.createElement('div');

    buttons.className = 'playbuttons';

    const keys = playMode === 'batter'

      ? ['normal', 'chance']

      : ['starter', 'relief'];

    const labels = playMode === 'batter'

      ? ['通常', 'チャンス']

      : ['先発登板', 'リリーフ登板'];

    const summary = document.createElement('div');

    summary.className = 'psong';

    summary.textContent =

      labels[0] + '曲：' + songDisplay(p, keys[0]) +

      ' ／ ' +

      labels[1] + '曲：' + songDisplay(p, keys[1]);

    keys.forEach((mode, i) => {

      const f = songFields(mode);

      const btn = document.createElement('button');

      btn.className =

        mode === 'chance' || mode === 'relief'

          ? 'mini chance'

          : 'mini';

      btn.textContent = labels[i];

      btn.disabled = !p[f.path];

      btn.onclick = () => play(p, mode);

      buttons.appendChild(btn);

    });

    card.append(number, name, summary, buttons);

    $('players').appendChild(card);

  });

  $('adminlist').innerHTML = '';

  rows.forEach(p => {

    const d = document.createElement('div');

    d.className = 'adminrow';

    const grow = document.createElement('div');

    grow.className = 'grow';

    const strong = document.createElement('strong');

    strong.textContent = '#' + p.number + ' ' + p.name;

    const songList = document.createElement('div');

    songList.className = 'admin-songs';

    const songLabels = [

      ['通常曲', 'normal'],

      ['チャンス曲', 'chance'],

      ['先発登板曲', 'starter'],

      ['リリーフ登板曲', 'relief']

    ];

    songLabels.forEach(([label, mode]) => {

      const line = document.createElement('small');

      line.className = 'admin-song-line';

      line.textContent = label + '：' + songDisplay(p, mode);

      songList.appendChild(line);

    });

    grow.append(strong, songList);

    const editButton = document.createElement('button');

    editButton.className = 'secondary mini';

    editButton.textContent = '編集';

    editButton.onclick = () => edit(p);

    const deleteButton = document.createElement('button');

    deleteButton.className = 'mini';

    deleteButton.textContent = '削除';

    deleteButton.onclick = () => remove(p);

    d.append(grow, editButton, deleteButton);

    $('adminlist').appendChild(d);

  });

}

function setPlayMode(mode) {

  playMode = mode;

  $('batterMode').classList.toggle('active', mode === 'batter');

  $('pitcherMode').classList.toggle('active', mode === 'pitcher');

  $('playHeading').textContent =

    mode === 'batter' ? '打者を選択' : '投手を選択';

  $('playHint').textContent =

    mode === 'batter'

      ? '※通常曲・チャンス曲を選んで再生できます。'

      : '※先発登板・リリーフ登板の曲を選んで再生できます。';

  render();

}

$('batterMode').onclick = () => setPlayMode('batter');

$('pitcherMode').onclick = () => setPlayMode('pitcher');

function esc(s) {

  return String(s ?? '').replace(/[&<>"']/g, c => ({

    '&': '&amp;',

    '<': '&lt;',

    '>': '&gt;',

    '"': '&quot;',

    "'": '&#39;'

  }[c]));

}

// キャッシュを優先して音源を取得する

async function getAudio(p, mode) {

  const f = songFields(mode);

  const path = p[f.path];

  const cacheKey =

    p.id + (mode === 'normal' ? '' : ':' + mode);

  if (!path) {

    throw Error('この曲は登録されていません。');

  }

  // ① まずiPhone内のキャッシュを確認

  try {

    const cachedBlob = await cacheGet(cacheKey);

    if (cachedBlob) {

      return URL.createObjectURL(cachedBlob);

    }

  } catch (e) {

    console.error('キャッシュ読み込み失敗:', e);

  }

  // ② キャッシュがなければSupabaseから取得

  if (navigator.onLine && sb && user) {

    const { data, error } = await sb.storage

      .from(BUCKET)

      .download(path);

    if (!error && data) {

      await cachePut(cacheKey, data);

      return URL.createObjectURL(data);

    }

    console.error('音源の取得に失敗:', error);

  }

  throw Error(

    '音源を取得できません。試合前同期またはネット接続を確認してください。'

  );

}

async function play(p, mode) {

  try {

    clearTimeout(stopTimer);

    audio.pause();

    if (activeObjectUrl) {

      URL.revokeObjectURL(activeObjectUrl);

      activeObjectUrl = null;

    }

    current = p;

    const f = songFields(mode);

    const songName = p[f.name];

    const start = p[f.start];

    // 投手も保存された再生時間を使用。未設定なら90秒

    const seconds = Number(

      p[f.duration] || defaultDuration(mode)

    );

    $('nowname').textContent =

      '#' + p.number + ' ' + p.name +

      (songName ? ' ／ ' + songName : '');

    status('音源を準備中…');

    activeObjectUrl = await getAudio(p, mode);

    audio.src = activeObjectUrl;

    await new Promise((res, rej) => {

      if (audio.readyState >= 1) return res();

      audio.onloadedmetadata = res;

      audio.onerror = rej;

    });

    audio.currentTime = Number(start || 0);

    await audio.play();

    status(f.label + 'を再生中 ・ ' + seconds + '秒');

    $('stop').disabled = false;

    stopTimer = setTimeout(stop, seconds * 1000);

  } catch (e) {

    status(e.message || '再生できませんでした');

    $('stop').disabled = true;

    current = null;

  }

}

function stop() {

  clearTimeout(stopTimer);

  audio.pause();

  $('stop').disabled = true;

  if (current) status('停止しました');

  current = null;

}

$('stop').onclick = stop;

// 試合前同期

$('sync').onclick = async () => {

  if (!sb || !user) {

    status('同期には管理者ログインが必要です');

    return;

  }

  status('音源を同期しています…');

  let ok = 0;

  for (const p of rows) {

    const tracks = [

      { path: p.audio_path, key: p.id },

      { path: p.chance_audio_path, key: p.id + ':chance' },

      { path: p.starter_audio_path, key: p.id + ':starter' },

      { path: p.relief_audio_path, key: p.id + ':relief' }

    ];

    for (const track of tracks) {

      if (!track.path) continue;

      try {

        const { data, error } = await sb.storage

          .from(BUCKET)

          .download(track.path);

        if (error) throw error;

        await cachePut(track.key, data);

        ok++;

      } catch (e) {

        console.error('同期失敗:', e);

      }

    }

  }

  status(ok + '曲をこのiPhoneに保存しました。');

};

function formIds(mode) {

  const map = {

    normal: [

      'songname',

      'audiofile',

      'start',

      'duration'

    ],

    chance: [

      'chanceSongname',

      'chanceAudiofile',

      'chanceStart',

      'chanceDuration'

    ],

    starter: [

      'starterSongname',

      'starterAudiofile',

      'starterStart',

      'starterDuration'

    ],

    relief: [

      'reliefSongname',

      'reliefAudiofile',

      'reliefStart',

      'reliefDuration'

    ]

  };

  return map[mode];

}

$('saveplayer').onclick = async () => {

  if (!sb || !user) {

    setMsg('管理者ログインが必要です');

    return;

  }

  const name = $('name').value.trim();

  if (!name) {

    setMsg('選手名を入力してください');

    return;

  }

  const id = $('editid').value || crypto.randomUUID();

  const old = rows.find(x => x.id === id);

  const values = {};

  const configs = [

    ['normal', 'audio_path'],

    ['chance', 'chance_audio_path'],

    ['starter', 'starter_audio_path'],

    ['relief', 'relief_audio_path']

  ];

  for (const [mode, pathKey] of configs) {

    const [nameId, fileId, startId, durationId] = formIds(mode);

    let path = old?.[pathKey] || null;

    const file = $(fileId).files[0];

    if (file) {

      const ext = file.name.toLowerCase().endsWith('.m4a')

        ? 'm4a'

        : 'mp3';

      path = `${id}/${mode}-${Date.now()}.${ext}`;

      const { error } = await sb.storage

        .from(BUCKET)

        .upload(path, file, {

          upsert: true,

          contentType: file.type ||

            (ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg')

        });

      if (error) {

        const label = {

          normal: '通常曲',

          chance: 'チャンス曲',

          starter: '先発曲',

          relief: 'リリーフ曲'

        }[mode];

        setMsg(label + 'の保存に失敗：' + error.message);

        return;

      }

    }

    values[mode] = {

      path,

      name: $(nameId).value.trim(),

      start: Number($(startId).value || 0),

      // 打者は15/20秒、投手は60/90秒を保存

      duration: Number(

        $(durationId).value || defaultDuration(mode)

      ),

      file

    };

  }

  const payload = {

    id,

    player_number: Number($('number').value),

    player_name: name,

    song_name: values.normal.name,

    storage_path: values.normal.path,

    chorus_start_seconds: values.normal.start,

    playback_seconds: values.normal.duration,

    chance_song_name: values.chance.name,

    chance_storage_path: values.chance.path,

    chance_chorus_start_seconds: values.chance.start,

    chance_playback_seconds: values.chance.duration,

    starter_song_name: values.starter.name,

    starter_storage_path: values.starter.path,

    starter_chorus_start_seconds: values.starter.start,

    starter_playback_seconds: values.starter.duration,

    relief_song_name: values.relief.name,

    relief_storage_path: values.relief.path,

    relief_chorus_start_seconds: values.relief.start,

    relief_playback_seconds: values.relief.duration

  };

  const { error } = await sb

    .from('players')

    .upsert(payload);

  if (error) {

    setMsg(error.message);

    return;

  }

  for (const mode of ['normal', 'chance', 'starter', 'relief']) {

    const v = values[mode];

    if (v.file) {

      await cachePut(

        id + (mode === 'normal' ? '' : ':' + mode),

        v.file

      );

    }

  }

  setMsg('保存しました');

  clearForm();

  await loadRows();

};

function edit(p) {

  $('editid').value = p.id;

  $('number').value = p.number;

  $('name').value = p.name;

  const mapping = [

    ['normal', 'song_name', 'start_sec', 'duration_sec'],

    ['chance', 'chance_song_name', 'chance_start_sec', 'chance_duration_sec'],

    ['starter', 'starter_song_name', 'starter_start_sec', 'starter_duration_sec'],

    ['relief', 'relief_song_name', 'relief_start_sec', 'relief_duration_sec']

  ];

  for (const [mode, nameKey, startKey, durationKey] of mapping) {

    const [nameId, fileId, startId, durationId] = formIds(mode);

    $(nameId).value = p[nameKey] || '';

    $(startId).value = p[startKey] ?? 0;

    // 過去データに時間がない場合は従来どおり90秒

    $(durationId).value = Number(

      p[durationKey] || defaultDuration(mode)

    );

    $(fileId).value = '';

  }

  setMsg('編集内容を入力してください。');

  window.scrollTo({

    top: document.body.scrollHeight,

    behavior: 'smooth'

  });

}

function clearForm() {

  $('editid').value = '';

  $('number').value = '';

  $('name').value = '';

  for (const mode of ['normal', 'chance', 'starter', 'relief']) {

    const [nameId, fileId, startId, durationId] = formIds(mode);

    $(nameId).value = '';

    $(fileId).value = '';

    $(startId).value = 0;

    $(durationId).value = defaultDuration(mode);

  }

}

async function remove(p) {

  if (!confirm(`${p.name} を削除しますか？`)) return;

  const { error } = await sb

    .from('players')

    .delete()

    .eq('id', p.id);

  if (error) {

    setMsg(error.message);

    return;

  }

  await loadRows();

  setMsg('削除しました');

}

async function previewTrack(fileId, startId, durationId, mode) {

  const f = $(fileId).files[0];

  if (!f) {

    setMsg('試聴する音源ファイルを選択してください');

    return;

  }

  clearTimeout(stopTimer);

  audio.pause();

  if (activeObjectUrl) {

    URL.revokeObjectURL(activeObjectUrl);

  }

  activeObjectUrl = URL.createObjectURL(f);

  audio.src = activeObjectUrl;

  audio.onloadedmetadata = async () => {

    audio.currentTime = Number($(startId).value || 0);

    try {

      await audio.play();

      // 試聴も選択された時間で停止

      const seconds = Number(

        $(durationId).value || defaultDuration(mode)

      );

      stopTimer = setTimeout(

        () => audio.pause(),

        seconds * 1000

      );

    } catch (e) {

      setMsg('再生できません：' + e.message);

    }

  };

}

$('preview').onclick = () =>

  previewTrack('audiofile', 'start', 'duration', 'normal');

$('chancePreview').onclick = () =>

  previewTrack('chanceAudiofile', 'chanceStart', 'chanceDuration', 'chance');

$('starterPreview').onclick = () =>

  previewTrack('starterAudiofile', 'starterStart', 'starterDuration', 'starter');

$('reliefPreview').onclick = () =>

  previewTrack('reliefAudiofile', 'reliefStart', 'reliefDuration', 'relief');

document.querySelectorAll('.tab').forEach(b => {

  b.onclick = () => {

    document.querySelectorAll('.tab').forEach(x => {

      x.classList.toggle('active', x === b);

    });

    $('play').classList.toggle('hidden', b.dataset.tab !== 'play');

    $('manage').classList.toggle('hidden', b.dataset.tab !== 'manage');

  };

});

if ('serviceWorker' in navigator) {

  window.addEventListener('load', () => {

    navigator.serviceWorker.register('./sw.js').catch(console.error);

  });

}

init();
