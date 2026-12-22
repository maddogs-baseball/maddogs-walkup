const $ = id => document.getElementById(id);

const audio = $('audio');

let sb = null, user = null, rows = [], current = null, stopTimer = null;

const DB = 'maddogs-audio-v1';

const STORE = 'tracks';

const BUCKET = 'maddogs-songs';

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

    t.oncomplete = res;

    t.onerror = () => rej(t.error);

  });

}

async function cacheGet(id) {

  const d = await dbopen();

  return new Promise((res, rej) => {

    const r = d.transaction(STORE).objectStore(STORE).get(id);

    r.onsuccess = () => res(r.result);

    r.onerror = () => rej(r.error);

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

function init() {

  const c = cfg();

  // オフラインでは保存済みの選手一覧を表示

  if (!navigator.onLine) {

    $('setup').classList.add('hidden');

    $('auth').classList.add('hidden');

    const saved = localStorage.getItem('maddogs-players');

    if (saved) {

      try {

        rows = JSON.parse(saved);

      } catch (e) {

        rows = [];

        console.error(e);

      }

    }

    render();

    status(rows.length

      ? rows.length + '名の選手をオフライン表示中'

      : '選手一覧がありません。オンラインで同期してください。');

    return;

  }

  if (!c.url || !c.key) {

    $('setup').classList.remove('hidden');

    return;

  }

  if (!window.supabase) {

    $('setup').classList.add('hidden');

    $('auth').classList.add('hidden');

    const saved = localStorage.getItem('maddogs-players');

    if (saved) {

      try {

        rows = JSON.parse(saved);

      } catch (e) {

        rows = [];

        console.error(e);

      }

    }

    render();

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

    } else {

      const saved = localStorage.getItem('maddogs-players');

      if (saved) {

        try {

          rows = JSON.parse(saved);

          render();

        } catch (e) {

          console.error(e);

        }

      }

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

// Supabaseの列名をアプリ内部の名前に変換

function normalizePlayer(p) {

  return {

    id: p.id,

    number: p.player_number,

    name: p.player_name,

    audio_path: p.storage_path,

    start_sec: p.chorus_start_seconds,

    duration_sec: p.playback_seconds

  };

}

async function loadRows() {

  // まずiPhone内に保存された選手一覧を読み込む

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

  // オフラインなら端末内の一覧を使う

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

  // オンラインなら最新の選手一覧を取得して保存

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

function render() {

  $('players').innerHTML = '';

  if (!rows.length) {

    $('players').innerHTML =

      '<p class="muted">選手がまだ登録されていません。</p>';

  }

  rows.forEach(p => {

    const b = document.createElement('button');

    b.className = 'player';

    b.innerHTML = `

      <div class="number">${esc(p.number ?? '')}</div>

      <div class="pname">${esc(p.name)}</div>

      <div class="psong">登場曲 ${p.audio_path ? '登録済み' : '未登録'}</div>

    `;

    b.onclick = () => play(p);

    $('players').appendChild(b);

  });

  $('adminlist').innerHTML = '';

  rows.forEach(p => {

    const d = document.createElement('div');

    d.className = 'adminrow';

    d.innerHTML = `

      <div class="grow">

        <strong>#${esc(p.number)} ${esc(p.name)}</strong>

        <small>${p.audio_path ? '音源登録済み' : '音源なし'} ・ ${p.start_sec || 0}秒〜 / ${p.duration_sec || 20}秒</small>

      </div>

      <button class="secondary mini">編集</button>

      <button class="mini">削除</button>

    `;

    d.children[1].onclick = () => edit(p);

    d.children[2].onclick = () => remove(p);

    $('adminlist').appendChild(d);

  });

}

function esc(s) {

  return String(s ?? '').replace(/[&<>"']/g, c => ({

    '&': '&amp;',

    '<': '&lt;',

    '>': '&gt;',

    '"': '&quot;',

    "'": '&#39;'

  }[c]));

}

async function getAudio(p) {

  if (!p.audio_path) {

    throw Error('音源が登録されていません。');

  }

  if (navigator.onLine && sb && user) {

    const { data, error } = await sb.storage

      .from(BUCKET)

      .download(p.audio_path);

    if (!error && data) {

      await cachePut(p.id, data);

      return URL.createObjectURL(data);

    }

    console.error('最新音源の取得に失敗:', error);

  }

  const blob = await cacheGet(p.id);

  if (blob) {

    return URL.createObjectURL(blob);

  }

  throw Error('音源を取得できません。ネット接続を確認してください。');

  }

async function play(p) {

  try {

    clearTimeout(stopTimer);

    if (current) audio.pause();

    current = p;

    $('nowname').textContent = `#${p.number} ${p.name}`;

    status('音源を準備中…');

    const url = await getAudio(p);

    audio.src = url;

    await new Promise((res, rej) => {

      if (audio.readyState >= 1) return res();

      audio.onloadedmetadata = res;

      audio.onerror = rej;

    });

    audio.currentTime = Number(p.start_sec || 0);

    await audio.play();

    status(`再生中 ・ ${p.duration_sec || 20}秒`);

    $('stop').disabled = false;

    stopTimer = setTimeout(

      stop,

      Number(p.duration_sec || 20) * 1000

    );

  } catch (e) {

    status(e.message || '再生できませんでした');

    $('stop').disabled = true;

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

$('sync').onclick = async () => {

  if (!sb || !user) {

    status('同期には管理者ログインが必要です');

    return;

  }

  status('音源を同期しています…');

  let ok = 0;

  for (const p of rows) {

    if (!p.audio_path) continue;

    try {

      const { data, error } = await sb.storage

        .from(BUCKET)

        .download(p.audio_path);

      if (error) throw error;

      await cachePut(p.id, data);

      ok++;

    } catch (e) {

      console.error(e);

    }

  }

  status(`${ok}曲をこのiPhoneに保存しました。`);

};

$('saveplayer').onclick = async () => {

  if (!sb || !user) {

    setMsg('管理者ログインが必要です');

    return;

  }

  const id = $('editid').value || crypto.randomUUID();

  const old = rows.find(x => x.id === id);

  let path = old?.audio_path || null;

  const f = $('audiofile').files[0];

  if (f) {

    const ext = f.name.toLowerCase().endsWith('.m4a') ? 'm4a' : 'mp3';

    path = `${id}/${Date.now()}.${ext}`;

    const { error } = await sb.storage

      .from(BUCKET)

      .upload(path, f, {

        upsert: true,

        contentType: f.type || 'audio/mpeg'

      });

    if (error) {

      setMsg(error.message);

      return;

    }

  }

  const name = $('name').value.trim();

  if (!name) {

    setMsg('選手名を入力してください');

    return;

  }

  const payload = {

    id,

    player_number: Number($('number').value),

    player_name: name,

    storage_path: path,

    chorus_start_seconds: Number($('start').value || 0),

    playback_seconds: Number($('duration').value || 20)

  };

  const { error } = await sb.from('players').upsert(payload);

  if (error) {

    setMsg(error.message);

    return;

  }

  if (f) await cachePut(id, f);

  setMsg('保存しました');

  clearForm();

  await loadRows();

};

function edit(p) {

  $('editid').value = p.id;

  $('number').value = p.number;

  $('name').value = p.name;

  $('start').value = p.start_sec || 0;

  $('duration').value = p.duration_sec || 20;

  $('audiofile').value = '';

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

  $('start').value = 0;

  $('duration').value = 20;

  $('audiofile').value = '';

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

$('preview').onclick = async () => {

  const f = $('audiofile').files[0];

  if (!f) {

    setMsg('試聴する音源ファイルを選択してください');

    return;

  }

  clearTimeout(stopTimer);

  audio.src = URL.createObjectURL(f);

  audio.onloadedmetadata = async () => {

    audio.currentTime = Number($('start').value || 0);

    try {

      await audio.play();

      stopTimer = setTimeout(

        () => audio.pause(),

        Number($('duration').value || 20) * 1000

      );

    } catch (e) {

      setMsg('再生できません: ' + e.message);

    }

  };

};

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
