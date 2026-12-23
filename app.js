

const $ = id => document.getElementById(id);

const audio = $('audio');

let sb = null;

let user = null;

let rows = [];

let current = null;

let stopTimer = null;

const DB = 'maddogs-audio-v1';

const STORE = 'tracks';

const BUCKET = 'maddogs-songs';

// IndexedDBを開く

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

// 音源をiPhone内に保存

async function cachePut(id, blob) {

  const d = await dbopen();

  return new Promise((res, rej) => {

    const t = d.transaction(STORE, 'readwrite');

    t.objectStore(STORE).put(blob, id);

    t.oncomplete = res;

    t.onerror = () => rej(t.error);

  });

}

// iPhone内の音源を取得

async function cacheGet(id) {

  const d = await dbopen();

  return new Promise((res, rej) => {

    const r = d.transaction(STORE).objectStore(STORE).get(id);

    r.onsuccess = () => res(r.result);

    r.onerror = () => rej(r.error);

  });

}

// Supabase接続情報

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

// ONLINE / OFFLINE表示

function setNet() {

  $('net').textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE';

  $('net').style.color = navigator.onLine ? '#bde8ce' : '#ffd0a5';

}

window.addEventListener('online', setNet);

window.addEventListener('offline', setNet);

setNet();

// Supabaseのデータをアプリ用に変換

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

    chance_duration_sec: p.chance_playback_seconds

  };

}

// 初期表示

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

// 接続情報を保存

$('saveconfig').onclick = () => {

  localStorage.setItem('maddogs-sb', JSON.stringify({

    url: $('sburl').value.trim(),

    key: $('sbkey').value.trim()

  }));

  location.reload();

};

// 管理者ログイン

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

// ログアウト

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

// 選手情報を読み込む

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

// 画面表示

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

    name.textContent = p.name;

    const song = document.createElement('div');

    song.className = 'psong';

    song.textContent =

      '通常：' + (p.audio_path ? '登録済み' : '未登録') +

      ' ／ チャンス：' + (p.chance_audio_path ? '登録済み' : '未登録');

    const buttons = document.createElement('div');

    buttons.className = 'playbuttons';

    const normal = document.createElement('button');

    normal.className = 'mini';

    normal.textContent = '通常';

    normal.disabled = !p.audio_path;

    normal.onclick = () => play(p, 'normal');

    const chance = document.createElement('button');

    chance.className = 'mini chance';

    chance.textContent = 'チャンス';

    chance.disabled = !p.chance_audio_path;

    chance.onclick = () => play(p, 'chance');

    buttons.append(normal, chance);

    card.append(number, name, song, buttons);

    $('players').appendChild(card);

  });

  // 管理画面の選手一覧

  $('adminlist').innerHTML = '';

  rows.forEach(p => {

    const d = document.createElement('div');

    d.className = 'adminrow';

    const grow = document.createElement('div');

    grow.className = 'grow';

    const strong = document.createElement('strong');

    strong.textContent = '#' + p.number + ' ' + p.name;

    const small = document.createElement('small');

    small.textContent =

      '通常：' + (p.audio_path ? '登録済み' : '未登録') +

      ' ／ チャンス：' + (p.chance_audio_path ? '登録済み' : '未登録');

    grow.append(strong, small);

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

// HTML表示用の文字処理

function esc(s) {

  return String(s ?? '').replace(/[&<>"']/g, c => ({

    '&': '&amp;',

    '<': '&lt;',

    '>': '&gt;',

    '"': '&quot;',

    "'": '&#39;'

  }[c]));

}

// 曲種に応じた音源を取得

async function getAudio(p, mode) {

  const isChance = mode === 'chance';

  const path = isChance ? p.chance_audio_path : p.audio_path;

  const cacheKey = isChance ? p.id + ':chance' : p.id;

  if (!path) {

    throw Error('この曲は登録されていません。');

  }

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

  const blob = await cacheGet(cacheKey);

  if (blob) {

    return URL.createObjectURL(blob);

  }

  throw Error('音源を取得できません。ネット接続を確認してください。');

}

// 曲を再生

async function play(p, mode) {

  try {

    clearTimeout(stopTimer);

    if (current) audio.pause();

    current = p;

    const isChance = mode === 'chance';

    const start = isChance ? p.chance_start_sec : p.start_sec;

    const duration = isChance ? p.chance_duration_sec : p.duration_sec;

    const songName = isChance

      ? p.chance_song_name

      : p.song_name;

    const modeName = isChance ? 'チャンス曲' : '通常曲';

    $('nowname').textContent =

      '#' + p.number + ' ' + p.name +

      (songName ? ' ／ ' + songName : '');

    status('音源を準備中…');

    const url = await getAudio(p, mode);

    audio.src = url;

    await new Promise((res, rej) => {

      if (audio.readyState >= 1) return res();

      audio.onloadedmetadata = res;

      audio.onerror = rej;

    });

    audio.currentTime = Number(start || 0);

    await audio.play();

    const seconds = Number(duration || 20);

    status(modeName + 'を再生中 ・ ' + seconds + '秒');

    $('stop').disabled = false;

    stopTimer = setTimeout(stop, seconds * 1000);

  } catch (e) {

    status(e.message || '再生できませんでした');

    $('stop').disabled = true;

    current = null;

  }

}

// 再生停止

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

      { path: p.chance_audio_path, key: p.id + ':chance' }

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

// 選手・音源の保存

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

  let normalPath = old?.audio_path || null;

  let chancePath = old?.chance_audio_path || null;

  const normalFile = $('audiofile').files[0];

  const chanceFile = $('chanceAudiofile').files[0];

  // 通常曲をアップロード

  if (normalFile) {

    const ext = normalFile.name.toLowerCase().endsWith('.m4a')

      ? 'm4a' : 'mp3';

    normalPath = `${id}/normal-${Date.now()}.${ext}`;

    const { error } = await sb.storage

      .from(BUCKET)

      .upload(normalPath, normalFile, {

        upsert: true,

        contentType: normalFile.type || 'audio/mpeg'

      });

    if (error) {

      setMsg('通常曲の保存に失敗：' + error.message);

      return;

    }

  }

  // チャンス曲をアップロード

  if (chanceFile) {

    const ext = chanceFile.name.toLowerCase().endsWith('.m4a')

      ? 'm4a' : 'mp3';

    chancePath = `${id}/chance-${Date.now()}.${ext}`;

    const { error } = await sb.storage

      .from(BUCKET)

      .upload(chancePath, chanceFile, {

        upsert: true,

        contentType: chanceFile.type || 'audio/mpeg'

      });

    if (error) {

      setMsg('チャンス曲の保存に失敗：' + error.message);

      return;

    }

  }

  const payload = {

    id,

    player_number: Number($('number').value),

    player_name: name,

    song_name: $('songname').value.trim(),

    storage_path: normalPath,

    chorus_start_seconds: Number($('start').value || 0),

    playback_seconds: Number($('duration').value || 20),

    chance_song_name: $('chanceSongname').value.trim(),

    chance_storage_path: chancePath,

    chance_chorus_start_seconds: Number($('chanceStart').value || 0),

    chance_playback_seconds: Number($('chanceDuration').value || 20)

  };

  const { error } = await sb.from('players').upsert(payload);

  if (error) {

    setMsg(error.message);

    return;

  }

  // 新しい音源をiPhone内にも保存

  if (normalFile) {

    await cachePut(id, normalFile);

  }

  if (chanceFile) {

    await cachePut(id + ':chance', chanceFile);

  }

  setMsg('保存しました');

  clearForm();

  await loadRows();

};

// 選手編集

function edit(p) {

  $('editid').value = p.id;

  $('number').value = p.number;

  $('name').value = p.name;

  $('songname').value = p.song_name || '';

  $('start').value = p.start_sec ?? 0;

  $('duration').value = p.duration_sec || 20;

  $('chanceSongname').value = p.chance_song_name || '';

  $('chanceStart').value = p.chance_start_sec ?? 0;

  $('chanceDuration').value = p.chance_duration_sec || 20;

  $('audiofile').value = '';

  $('chanceAudiofile').value = '';

  setMsg('編集内容を入力してください。');

  window.scrollTo({

    top: document.body.scrollHeight,

    behavior: 'smooth'

  });

}

// フォーム初期化

function clearForm() {

  $('editid').value = '';

  $('number').value = '';

  $('name').value = '';

  $('songname').value = '';

  $('start').value = 0;

  $('duration').value = 20;

  $('audiofile').value = '';

  $('chanceSongname').value = '';

  $('chanceStart').value = 0;

  $('chanceDuration').value = 20;

  $('chanceAudiofile').value = '';

}

// 選手削除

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

// 通常曲の試聴

$('preview').onclick = async () => {

  await previewTrack('audiofile', 'start', 'duration');

};

// チャンス曲の試聴

$('chancePreview').onclick = async () => {

  await previewTrack('chanceAudiofile', 'chanceStart', 'chanceDuration');

};

// 選択した音源を試聴

async function previewTrack(fileId, startId, durationId) {

  const f = $(fileId).files[0];

  if (!f) {

    setMsg('試聴する音源ファイルを選択してください');

    return;

  }

  clearTimeout(stopTimer);

  audio.pause();

  audio.src = URL.createObjectURL(f);

  audio.onloadedmetadata = async () => {

    audio.currentTime = Number($(startId).value || 0);

    try {

      await audio.play();

      stopTimer = setTimeout(

        () => audio.pause(),

        Number($(durationId).value || 20) * 1000

      );

    } catch (e) {

      setMsg('再生できません：' + e.message);

    }

  };

}

// タブ切り替え

document.querySelectorAll('.tab').forEach(b => {

  b.onclick = () => {

    document.querySelectorAll('.tab').forEach(x => {

      x.classList.toggle('active', x === b);

    });

    $('play').classList.toggle('hidden', b.dataset.tab !== 'play');

    $('manage').classList.toggle('hidden', b.dataset.tab !== 'manage');

  };

});

// Service Worker

if ('serviceWorker' in navigator) {

  window.addEventListener('load', () => {

    navigator.serviceWorker.register('./sw.js').catch(console.error);

  });

}

// 起動

init();
