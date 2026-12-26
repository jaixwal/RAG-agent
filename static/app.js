const $ = selector => document.querySelector(selector);
const lessons = JSON.parse($('#lessons').textContent);
const icons = {
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  lecture: '<path d="M1 9l11-5 11 5-11 5L1 9Zm4 2v5c4 4 10 4 14 0v-5m3-1v6"/>',
  start: '<path d="M6 4.8a1 1 0 0 1 1.5-.9l12 7.2a1 1 0 0 1 0 1.8l-12 7.2A1 1 0 0 1 6 19.2Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" stroke="none"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  library: '<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M6 3h12m-8 8 5 3-5 3Z"/>',
  bookmark: '<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5Z"/>',
  history: '<path d="M3 4v5h5M3.4 9a9 9 0 1 1 .6 7M12 7v5l3 2"/>',
  moon: '<path d="M20.8 13.5A9 9 0 0 1 10.5 3.2a9 9 0 1 0 10.3 10.3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3.3-1.2 4.7-3m4.6-6C16 7 17 6 19 6h2m-3-3 3 3-3 3"/>',
  arrow: '<path d="M6 18 18 6M6 6h12v12"/>',
  code: '<path d="m6.5 7-5 5 5 5m11-10 5 5-5 5M14.5 4l-5 16"/>',
  bolt: '<path d="M13.4 2 4 13h7l-.4 9L20 10.5h-7Z"/>',
  play: '<circle cx="12" cy="12" r="9.5"/><path d="m10 8 6 4-6 4Z" fill="currentColor" stroke="none"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  chat: '<path d="M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 3V5a2 2 0 0 1 2-2Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'
};
const icon = name => `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const time = t => [Math.floor(t/60), Math.floor(t%60)].map(x => String(x).padStart(2,'0')).join(':');
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('sigma.'+key)) ?? fallback; }
  catch { return fallback; }
};
function write(key, value) {
  try { localStorage.setItem('sigma.'+key, JSON.stringify(value)); }
  catch { notify('Storage unavailable. Changes will only last for this session.'); }
}
let timer;
function notify(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  timer = setTimeout(() => $('#toast').hidden = true, 3500);
}
function theme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon');
  $('#theme').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
theme(read('darkMode', false));
$('#theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  theme(dark);
  write('darkMode', dark);
};
const cards = {
  2: ['How do I build my first HTML website?', 'How do I link CSS to HTML?', 'How do I set up Live Preview?', 'How do I add JavaScript to my page?', 'Which VS Code extensions are used?', 'Where is the GitHub repository set up?'],
  6: ['What are Core Web Vitals and why do they matter?', 'How do I run a Lighthouse audit?', 'What is SEO and how does it work?', 'How can I reduce layout shift?', 'What is a meta description?', 'What does LCP measure?'],
  10: ['How do I embed a video in HTML?', 'How do I add an audio player?', 'How do I embed a YouTube video?', 'How do I use SVG images?', 'How does audio preload work?', 'How can I autoplay a muted video?']
};
const input = $('textarea');
let scope = '', offset = 0;
function suggestions() {
  const numbers = scope ? [scope,scope,scope] : Object.keys(cards).filter(n => lessons[n] && !lessons[n].uploaded);
  $('.suggestions').hidden = !numbers.length;
  if (!Object.keys(lessons).length) {
    $('.intro p').textContent = 'Upload a video to start asking questions.';
  } else if (!Object.keys(cards).some(n => lessons[n] && !lessons[n].uploaded)) {
    $('.intro p').textContent = 'Ask about your videos or select one to see suggested questions.';
  }
  $('#cards').innerHTML = numbers.map((n,i) => {
    const list = (!lessons[n]?.uploaded && cards[n]) || ['Summarize this video.', 'What is covered at the beginning?', 'What is covered at the end?', 'What is discussed in the middle?', 'Give me an overview of the video.', 'Summarize the end of the video.'];
    const q = list[(offset+(scope ? i : 0)) % list.length];
    return `<button class="card"><span class="card-top"><span class="tile ${['','energy','media'][i]}">${icon(['code','bolt','play'][i])}</span>${icon('arrow')}</span><span>${q}</span></button>`;
  }).join('');
}
$('#shuffle').onclick = () => { offset += scope ? 3 : 1; suggestions(); };
$('#cards').onclick = e => {
  const card = e.target.closest('button');
  if (card) ask(card.textContent.trim());
};
function toggleOptions(show) {
  $('#options').hidden = !show;
  $('#scope').setAttribute('aria-expanded', show);
}
function select(number) {
  scope = number;
  offset = 0;
  $('#scope').innerHTML = icon('layers') + '<span>' + escapeHTML(lessons[number]?.title || 'All videos') + '</span>' + icon('down');
  $('#options').innerHTML = ['',...Object.keys(lessons)].map(n =>
    `<button type="button" data-number="${n}" class="${n===scope?'selected':''}">${icon(n?'play':'layers')}${n?'#'+n+' '+escapeHTML(lessons[n].title):'All videos'}</button>`
  ).join('');
  toggleOptions(false);
  suggestions();
}
select('');
$('#scope').onclick = () => toggleOptions($('#options').hidden);
$('#options').onclick = e => {
  const option = e.target.closest('button');
  if (option) { select(option.dataset.number); input.focus(); }
};
document.addEventListener('click', e => { if (!e.target.closest('.filter')) toggleOptions(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#options').hidden) { toggleOptions(false); $('#scope').focus(); }
});
function route() {
  const page = ['#ask','#saved','#library'].includes(location.hash) ? location.hash : '#home';
  if (page !== '#home') $('#sample').pause();
  document.querySelectorAll('main > section').forEach(el => el.hidden = '#'+el.id !== page);
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (page === '#saved') renderSaved();
  window.scrollTo(0,0);
}
window.addEventListener('hashchange', route);
document.querySelectorAll('header a').forEach(link => link.addEventListener('click', e => {
  if (location.hash === link.hash) {
    e.preventDefault();
    window.scrollTo(0,0);
  }
}));

let saved = read('saved', []);
const savedAt = (n, start) => saved.some(s => s.number === n && s.start === start);
function toggleSave(source) {
  const {number, start} = source;
  const exists = savedAt(number, start);
  if (exists) saved = saved.filter(s => s.number !== number || s.start !== start);
  else saved.unshift(source);
  write('saved',saved);
  if (!$('#player').open) notify(exists ? 'Moment removed' : 'Moment saved');
  renderSaved();
  document.querySelectorAll('#messages .source').forEach(updateBookmark);
  updatePlayerSave();
}
function updateBookmark(row) {
  const button = row.querySelector('.icon-btn');
  const {number, start} = row.source;
  const exists = savedAt(number, start);
  button.classList.toggle('active-save', exists);
  button.setAttribute('aria-label',exists ? 'Remove saved moment' : 'Save moment');
  button.title = button.getAttribute('aria-label');
}
function sourceRow(source) {
  const {number, start, title} = source;
  const row = document.createElement('div');
  row.className = 'source';
  row.source = source;
  row.innerHTML = `<button><span class="time">${icon('play')}${time(start)}</span><span><strong>${escapeHTML(title)}</strong>
    <small>${lessons[number].uploaded ? 'Uploaded video' : 'Tutorial'} #${number}${title===lessons[number].title ? '' : ' · '+escapeHTML(lessons[number].title)}</small></span></button>
    <button class="icon-btn">${icon('bookmark')}</button>`;
  row.firstElementChild.onclick = () => play(number, start);
  row.lastElementChild.onclick = () => toggleSave(source);
  updateBookmark(row);
  return row;
}
function renderSaved() {
  $('#bookmarks').replaceChildren(...saved.filter(s => lessons[s.number]).map(sourceRow));
  if (!$('#bookmarks').children.length) $('#bookmarks').innerHTML = `<div class="empty">${icon('bookmark')}Save a timestamp from an answer or video to see it here.<a class="outline" href="#library">Explore videos</a></div>`;
}
function renderLibrary() {
  if (!Object.keys(lessons).length) {
    $('#library > p').textContent = 'Upload your first video to create a searchable transcript.';
    return;
  }
  $('#library > p').textContent = Object.values(lessons).some(item => !item.uploaded) ? 'Sigma Web Development Course' : 'Your indexed videos';
  $('#videos').innerHTML = Object.values(lessons).map(({number, title, duration, uploaded}) =>
  `<button class="video-card" data-number="${number}"><div><img src="/poster/${number}" alt=""><span class="duration">${time(duration)}</span></div>
    <small>${uploaded ? 'Uploaded video' : 'Tutorial'} #${number}</small><strong>${escapeHTML(title)}</strong></button>`
).join('');
}
renderLibrary();
$('#videos').onclick = e => {
  const card = e.target.closest('button');
  if (card) play(card.dataset.number,0);
};

let playing, lines = [], current;
const video = $('video'), transcript = $('#transcript');
function updatePlayerSave() {
  if (!playing) return;
  const exists = savedAt(playing, Math.floor(video.currentTime));
  $('#save-current').innerHTML = icon('bookmark') + (exists ? 'Saved ' : 'Save ') + time(video.currentTime);
  $('#save-current').classList.toggle('active-save', exists);
}
function syncTranscript(scroll) {
  const i = lines.findLastIndex(line => line.start <= video.currentTime);
  const line = transcript.querySelector('[data-i="'+i+'"]');
  if (line === current && !scroll) return;
  current?.classList.remove('current');
  current = line;
  current?.classList.add('current');
  if (current && (scroll || (!$('#search').value && current.offsetTop - transcript.offsetTop >
      transcript.scrollTop + transcript.clientHeight - current.offsetHeight))) {
    transcript.scrollTop = current.offsetTop - transcript.offsetTop - 35;
  }
}
function renderTranscript() {
  const q = $('#search').value.toLowerCase().trim();
  transcript.innerHTML = lines.map((line,i) => line.text.toLowerCase().includes(q)
    ? `<button data-i="${i}"><span>${time(line.start)}</span>${escapeHTML(line.text)}</button>` : '').join('') || 'No matching lines.';
  transcript.scrollTop = 0;
  syncTranscript(!q);
}
async function play(number, start) {
  playing = number;
  lines = [];
  $('#player-title').textContent = lessons[number].title;
  $('#external').hidden = !lessons[number].youtube;
  $('#search').value = '';
  transcript.textContent = 'Loading transcript…';
  $('#sample').pause();
  $('#player').showModal();
  video.poster = '/poster/'+number;
  video.src = '/media/'+number;
  video.currentTime = start;
  video.play().catch(() => {});
  updatePlayerSave();
  try {
    const result = await fetch('/api/transcript/'+number);
    const data = await result.json();
    if (playing !== number) return;
    lines = data;
    renderTranscript();
  } catch { transcript.textContent = 'Transcript unavailable.'; }
}
video.ontimeupdate = () => {
  if (!playing) return;
  updatePlayerSave();
  syncTranscript(false);
};
video.onseeked = () => syncTranscript(true);
$('#ask-video').onclick = () => {
  const number = playing;
  $('#player').close();
  setChat(null);
  select(number);
  input.focus({preventScroll:true});
};
$('#external').onclick = () => {
  video.pause();
  $('#external').href = 'https://www.youtube.com/watch?v='+lessons[playing].youtube+'&t='+Math.floor(video.currentTime)+'s';
};
$('#save-current').onclick = () => {
  video.pause();
  toggleSave({number:playing, start:Math.floor(video.currentTime), title:lessons[playing].title});
};
$('#search').oninput = renderTranscript;
transcript.onclick = e => {
  const line = e.target.closest('button');
  if (line) { video.currentTime = lines[line.dataset.i].start; video.play().catch(() => {}); }
};
$('#player').onclose = () => {
  playing = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
};
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = e => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  };
});

let chats = read('chats', []), chat = null, pending = null;
function renderMessages() {
  const active = !!chat?.turns.length;
  $('#ask').classList.toggle('chat',active);
  $('.chat-head').hidden = !active;
  input.placeholder = active ? 'Ask another question…' : 'Ask a question about the course…';
  input.rows = active ? 1 : 2;
  input.style.height = 'auto';
  $('#send').innerHTML = icon(pending ? 'stop' : 'up');
  $('#send').title = pending ? 'Stop answering' : 'Send question';
  $('#send').setAttribute('aria-label',$('#send').title);
  $('#send').type = pending ? 'button' : 'submit';
  $('#messages').replaceChildren();
  for (const {question, result} of chat?.turns || []) {
    const turn = document.createElement('div');
    const reply = document.createElement('div');
    turn.className = 'question';
    turn.textContent = question;
    reply.className = 'reply';
    reply.innerHTML = `<img src="/static/sigma.svg" alt=""><div><h3>Sigma AI${result?.mode==='search'?'<small>Course search</small>':''}</h3><p></p></div>`;
    const text = result ? result.text : 'Searching the course…';
    reply.querySelector('p').innerHTML = escapeHTML(text).replace(/`([^`]+)`/g,'<code>$1</code>');
    for (const source of result?.sources || []) if (lessons[source.number]) reply.lastElementChild.append(sourceRow(source));
    $('#messages').append(turn,reply);
  }
}
function scrollToTurn() {
  const turn = $('#messages').lastElementChild?.previousElementSibling;
  if (turn && !$('#ask').hidden) window.scrollTo({top: window.scrollY + turn.getBoundingClientRect().top - 20, behavior: 'smooth'});
}
function setChat(next) {
  pending?.abort();
  pending = null;
  chat = next;
  input.value = '';
  select(next?.number || '');
  renderMessages();
  if (location.hash !== '#ask') location.hash = 'ask';
  window.scrollTo(0,0);
  if (next) requestAnimationFrame(scrollToTurn);
}
$('#new').onclick = () => setChat(null);
function renderChats() {
  $('#chats').replaceChildren();
  if (!chats.length) $('#chats').innerHTML = `<div class="empty">${icon('chat')}Your conversations will appear here.</div>`;
  for (const item of chats) {
    const row = document.createElement('div');
    row.className = 'history-row';
    row.innerHTML = `<button>${icon('chat')}${escapeHTML(item.turns[0].question)}</button><button class="icon-btn" aria-label="Delete chat">${icon('trash')}</button>`;
    row.firstElementChild.onclick = () => { $('#drawer').close(); setChat(structuredClone(item)); };
    row.lastElementChild.onclick = () => {
      chats = chats.filter(c => c.id !== item.id);
      if (chat?.id === item.id) setChat(null);
      write('chats',chats);
      renderChats();
    };
    $('#chats').append(row);
  }
}
$('#history').onclick = () => { $('#sample').pause(); renderChats(); $('#drawer').showModal(); };
async function ask(question) {
  if (!question || pending) return;
  if (!Object.keys(lessons).length) return uploader.showModal();
  const controller = new AbortController();
  pending = controller;
  const turn = {question};
  chat ??= {id:Date.now(), turns:[]};
  const previous = chat.number === scope ? chat.turns.at(-1)?.question : undefined;
  chat.number = scope;
  chat.turns.push(turn);
  input.value = '';
  renderMessages();
  scrollToTurn();
  try {
    const response = await fetch('/api/ask', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({question,number:scope,previous}), signal:controller.signal
    });
    if (!response.ok) throw Error();
    turn.result = await response.json();
    if (pending !== controller) return;
    chats = [structuredClone(chat), ...chats.filter(c => c.id !== chat.id)].slice(0,60);
    write('chats',chats);
  } catch {
    if (pending !== controller) return;
    chat.turns.pop();
    input.value = question;
    if (!controller.signal.aborted) notify('Could not reach the course assistant. Please try again.');
  } finally {
    if (pending === controller) { pending = null; renderMessages(); scrollToTurn(); }
  }
}
$('#composer').onsubmit = e => { e.preventDefault(); ask(input.value.trim()); };
$('#send').onclick = e => {
  if (pending) { e.preventDefault(); pending.abort(); }
};
input.onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!pending) $('#composer').requestSubmit();
  }
};
input.oninput = () => {
  input.style.height = 'auto';
  input.style.height = input.scrollHeight+'px';
};
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  const mic = $('#mic');
  mic.hidden = false;
  const speech = new Speech();
  speech.lang = 'en-US';
  mic.onclick = () => {
    if (mic.classList.contains('listening')) return speech.stop();
    try { speech.start(); } catch { notify('Dictation is unavailable right now.'); }
  };
  speech.onstart = () => { mic.classList.add('listening'); input.placeholder = 'Listening…'; };
  speech.onresult = e => { input.value = (input.value+' '+e.results[0][0].transcript).trim().slice(0,1000); input.oninput(); };
  speech.onerror = () => notify('Dictation unavailable. Check your browser’s microphone permissions.');
  speech.onend = () => {
    mic.classList.remove('listening');
    input.placeholder = chat?.turns.length ? 'Ask another question…' : 'Ask a question about the course…';
  };
}
route();

const uploader = $('#uploader'), uploadForm = $('#upload-form');
const fileInput = uploadForm.elements.video, uploadStatus = $('#upload-status');
const uploadSubmit = uploadForm.querySelector('button[type=submit]');
const transfer = $('#transfer');
const uploadHeaders = {'X-Sigma-Upload':'1'};
let transferring = false, pollTimer, refreshing = false;
document.querySelectorAll('.open-upload').forEach(button => button.onclick = () => { $('#sample').pause(); uploader.showModal(); });
function showFile() {
  const file = fileInput.files[0];
  $('#file-name').innerHTML = icon('upload') + escapeHTML(file?.name || 'Choose a video or drop it here');
  uploadForm.elements.title.placeholder = file?.name.replace(/\.[^.]+$/, '') || 'Use the file name';
  uploadStatus.textContent = file?.size > 1024**3 ? 'Choose a file up to 1 GB.' : '';
  uploadSubmit.disabled = file?.size > 1024**3;
}
fileInput.onchange = showFile;
function setTransfer(active) {
  transferring = active;
  uploadSubmit.disabled = fileInput.disabled = uploadForm.elements.title.disabled = active;
  transfer.hidden = !active;
  transfer.value = 0;
}
uploadForm.onsubmit = event => {
  event.preventDefault();
  if (transferring || !fileInput.files.length) return;
  const formData = new FormData(uploadForm);
  setTransfer(true);
  const xhr = new XMLHttpRequest();
  xhr.open('POST','/api/uploads');
  xhr.setRequestHeader('X-Sigma-Upload','1');
  xhr.responseType = 'json';
  uploadStatus.textContent = 'Uploading video…';
  xhr.upload.onprogress = event => {
    if (!event.lengthComputable) return;
    transfer.value = Math.round(event.loaded / event.total * 100);
    uploadStatus.textContent = transfer.value < 100 ? 'Uploading · '+transfer.value+'%' : 'Checking video…';
  };
  xhr.onloadend = () => {
    setTransfer(false);
    if (xhr.status !== 202) {
      uploadStatus.textContent = xhr.response?.error || (xhr.status === 413 ?
        'Choose a file up to 1 GB.' : 'Upload failed. Check the local server and retry.');
      if (!uploader.open) notify(uploadStatus.textContent);
      return;
    }
    uploadForm.reset();
    showFile();
    if (uploader.open) {
      uploader.close();
      location.hash = 'library';
    }
    notify('Upload complete. Track processing in the video library.');
    refreshUploads();
  };
  xhr.send(formData);
};
function showJobs(jobs) {
  $('#jobs').replaceChildren();
  for (const job of jobs.filter(j => j.state !== 'ready')) {
    const row = document.createElement('div');
    row.className = 'job';
    row.innerHTML = icon('upload')+'<div><strong>'+escapeHTML(job.title)+'</strong><p>'+escapeHTML(job.message)+'</p></div>';
    if (job.state === 'failed') {
      const retry = document.createElement('button');
      retry.className = 'outline';
      retry.textContent = 'Retry';
      retry.onclick = async () => {
        retry.disabled = true;
        try {
          const response = await fetch('/api/uploads/'+job.number+'/retry',{method:'POST',headers:uploadHeaders});
          if (!response.ok) throw Error();
        } catch { notify('Could not retry this upload. Check the server.'); }
        retry.disabled = false;
        refreshUploads();
      };
      row.append(retry);
    }
    $('#jobs').append(row);
  }
}
async function refreshUploads() {
  if (refreshing) return;
  refreshing = true;
  clearTimeout(pollTimer);
  try {
    const response = await fetch('/api/uploads',{cache:'no-store'});
    if (!response.ok) throw Error();
    const {jobs,lessons: current} = await response.json();
    const added = Object.values(current).filter(item => !lessons[item.number]);
    if (added.length) {
      Object.assign(lessons,current);
      renderLibrary();
      select(scope);
      notify(added.map(item => item.title).join(', ')+' is ready to search.');
    }
    showJobs(jobs);
    if (jobs.some(job => job.state==='processing' || job.state==='queued')) {
      pollTimer = setTimeout(refreshUploads,2000);
    }
  } catch {
    $('#jobs').textContent = 'Could not check uploads. Reconnecting…';
    pollTimer = setTimeout(refreshUploads,6000);
  } finally { refreshing = false; }
}
window.addEventListener('focus', refreshUploads);
window.addEventListener('hashchange', () => { if (location.hash==='#library') refreshUploads(); });
refreshUploads();

// English excerpts edited for clarity. The player and TXT export use the full Whisper transcript.
const examples = {
  6: [
    [107, 'The most important thing on a page is the content. A page with useful information can still rank well in search.'],
    [115, 'When two pages have similar content, Core Web Vitals can help us compare the experience of using them.'],
    [127, 'Let’s start with Cumulative Layout Shift. Watch what happens to the buttons as this page loads.'],
    [142, 'The layout shifts just as the user clicks. They end up placing an order they meant to cancel.']
  ],
  2: [
    [305, 'I’ll create three files for our first website. The first one is index.html, followed by style.css and script.js.'],
    [315, 'You can choose other names, but I like to keep each file name self-explanatory.'],
    [330, 'Now open index.html. Type an exclamation mark to bring up the starting HTML for the page.'],
    [348, 'This is the HTML code we’ll use to build the website.']
  ],
  10: [
    [155, 'Let’s look at the attributes of a video element. I’ve put the video file here, but you can also use an external URL.'],
    [176, 'The controls attribute adds buttons for play, pause, and volume.'],
    [192, 'With autoplay, the video can start playing as soon as the page loads.'],
    [206, 'The next attribute is loop. It starts the video again when playback reaches the end.']
  ]
};
const sample = $('#sample');
let exampleNumber, excerptIndex;
function highlightExcerpt(i) {
  excerptIndex = i;
  const rows = $('#excerpts').children;
  for (const row of rows) row.classList.toggle('selected',row === rows[i]);
}
function chooseExample(number) {
  sample.pause();
  sample.removeAttribute('src');
  sample.load();
  exampleNumber = number;
  const lesson = lessons[number];
  document.querySelectorAll('[data-example]').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.example === number)));
  $('#example-video img').src = '/static/example-'+number+'.jpg';
  $('#example-video strong').textContent = lesson.title;
  $('#example-video small').textContent = time(lesson.duration)+' · Edited excerpts';
  $('#excerpts').innerHTML = examples[number].map(([start,text],i) =>
    `<button data-excerpt="${i}"><small>Instructor <span>·</span> ${time(start)}</small><span>${escapeHTML(text)}</span></button>`
  ).join('');
  $('#excerpts').scrollTop = 0;
  highlightExcerpt(0);
}
function playExcerpt(i) {
  const start = examples[exampleNumber][i][0];
  if (!sample.hasAttribute('src')) sample.src = '/media/'+exampleNumber;
  highlightExcerpt(i);
  sample.currentTime = start;
  sample.play().catch(error => {
    if (error.name !== 'AbortError') play(exampleNumber,start);
  });
}
sample.onplay = () => { $('#example-play').innerHTML = icon('pause')+'Pause'; };
sample.onpause = () => { $('#example-play').innerHTML = icon('start')+'Play'; };
sample.ontimeupdate = () => {
  if (sample.paused) return;
  const rows = examples[exampleNumber];
  if (sample.currentTime >= rows.at(-1)[0] + 9) {
    sample.pause();
    sample.removeAttribute('src');
    sample.load();
    highlightExcerpt(0);
    $('#excerpts').scrollTop = 0;
    return;
  }
  const i = rows.findLastIndex(([start]) => start <= sample.currentTime);
  if (i >= 0 && i !== excerptIndex) {
    highlightExcerpt(i);
    const active = $('#excerpts .selected');
    $('#excerpts').scrollTop = active.offsetTop - 6;
  }
};
$('#example-play').onclick = () => {
  if (!sample.paused) sample.pause();
  else if (sample.hasAttribute('src')) sample.play().catch(() => playExcerpt(excerptIndex));
  else playExcerpt(excerptIndex);
};
$('#excerpts').onclick = e => {
  const row = e.target.closest('button');
  if (row) playExcerpt(Number(row.dataset.excerpt));
};
$('#example-video').onclick = () => play(exampleNumber,examples[exampleNumber][excerptIndex][0]);
document.querySelectorAll('[data-example]').forEach(el => el.onclick = () => chooseExample(el.dataset.example));
const availableExamples = [...document.querySelectorAll('[data-example]')].filter(el => {
  const item = lessons[el.dataset.example];
  el.hidden = !item || item.uploaded;
  return !el.hidden;
});
if (availableExamples.length) {
  chooseExample(availableExamples[0].dataset.example);
} else {
  $('.examples').hidden = true;
  $('.preview').hidden = true;
  $('.overview').style.justifyContent = 'center';
  $('.hero-actions a').href = '#library';
  $('.hero-actions a').innerHTML = 'Video library ' + icon('right');
}

async function downloadTranscript(number) {
  try {
    const result = await fetch('/api/transcript/'+number);
    if (!result.ok) throw Error();
    const transcript = await result.json();
    const title = lessons[number].title;
    const text = title+'\n\n'+transcript.map(line => '['+time(line.start)+'] '+line.text).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download = title+'.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch { notify('Could not download the transcript. Please try again.'); }
}
$('#example-download').onclick = () => downloadTranscript(exampleNumber);
$('#download').onclick = () => downloadTranscript(playing);
