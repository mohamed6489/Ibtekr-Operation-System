/* «تخيّل مع ابتكر» — «الصورة الحقيقية» on the studio's results (part two — decision 15, phase 8): the prototype said «الصورة الواقعية
   هتتولد بالذكاء الاصطناعي» under its approximate preview; here it is made — one picture of the shopper's own design by the tool the team
   chose, under the team's weekly limit (ai-images imagine_shop). Shown only while the limit is set (settings room_open). The shopper's room
   photo goes to that one request and only to a tool that takes it inline (OpenAI / Gemini — never kept in a tool's account); the picture comes back as bytes and lives in this page only. Runs after app.js on the
   customer's page (its globals). */
Object.assign(T.ar, { viewReal: 'الصورة الحقيقية', realT: 'شوف تصميمك صورة حقيقية', realS: 'صورة واقعية بالذكاء الاصطناعي من نفس القطع اللي اخترتها.',
  realPhoto: 'لو أداة الصور بتشتغل على صور الأوض، التصميم هيتعمل جوه صورة أوضتك — صورتك بتتستخدم للصورة دي بس ومابتتحفظش عندنا.', realNoTool: 'التصميم اتعمل في أوضة شبه أوضتك — صورتك مااتبعتتش لأداة الصور.', realNoPhoto: 'ارفع صورة أوضتك في خطوة «المقاس» لو عايز التصميم جواها.', realBtn: 'اعمل الصورة',
  realBusy: 'بنعمل الصورة… ممكن تاخد دقيقة', realWeek: 'صور الأسبوع ده خلصت — جرّب الأسبوع الجاي. المعاينة التقريبية لسه موجودة.', realErr: 'مقدرناش نعمل الصورة دلوقتي — جرّب تاني بعد شوية.',
  realRefused: 'الصورة دي ماتعملتش — جرّب صورة أوضة تانية.', realMany: 'طلبات كتير دلوقتي — جرّب بعد شوية.', realAgain: 'اعمل صورة تانية', realSave: 'نزّل الصورة',
  realNote: 'صورة بالذكاء الاصطناعي — ممكن تختلف شوية عن مقاس القطع ولونها الحقيقي' });
Object.assign(T.en, { viewReal: 'Real photo', realT: 'See your design as a real photo', realS: 'A realistic AI photo made from the same pieces you picked.',
  realPhoto: 'If the image tool works on room photos, the design is made inside your photo — it is used for this picture only and never stored by us.', realNoTool: 'The design was made in a room like yours — your photo was not sent to the image tool.', realNoPhoto: 'Upload your room photo in the «size» step to see the design inside it.', realBtn: 'Make the photo',
  realBusy: 'Making the photo… it may take a minute', realWeek: 'This week’s photos are used up — try next week. The approximate preview is still here.', realErr: 'We could not make the photo right now — try again shortly.',
  realRefused: 'This photo could not be made — try another room photo.', realMany: 'Too many requests right now — try again shortly.', realAgain: 'Make another photo', realSave: 'Download the photo',
  realNote: 'AI photo — it may differ a little from the pieces’ real size and colour' });

I.download = '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>';
const realOn = () => !!(S.settings && S.settings.roomOpen);
// the design the picture belongs to: a change in it = a new picture
function realSig(st) {
  const ids = st.path === 'piece' ? [st.pid] : (st.picks || []).filter((x) => x.on).map((x) => x.id);
  return [st.path, st.room, st.style, st.palette, ids.join(','), st.photo ? st.photo.length : 0, st.spot ? st.spot.x + ',' + st.spot.y : ''].join('|');
}
function realBody(st) {
  const pal = st.style ? (pals()[st.style] || []).find((p) => p.id === st.palette) : null;
  const body = { room: st.room, style: st.style || null, palette: pal ? pal.sw.filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c)).slice(0, 5) : [] };
  if (st.path === 'piece') { body.items = [st.pid]; if (st.spot) body.spot = { x: st.spot.x, y: st.spot.y }; }
  else {
    const rank = { furniture: 1, rugs: 2, lighting: 3, cushions: 4, decor: 5 };
    body.items = (st.picks || []).filter((x) => x.on).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (rank[a.sec] || 9) - (rank[b.sec] || 9)).map((x) => x.id).slice(0, 5);
    body.size = { L: st.L, W: st.W };
  }
  if (st.photo && /^data:image\/(jpeg|png|webp);base64,/.test(st.photo)) body.photo = st.photo;
  return body;
}
const realWord = (r) => (r.error === 'week' ? 'realWeek' : r.status === 429 ? 'realMany' : r.result === 'refused' ? 'realRefused' : 'realErr');
async function realMake(rerender) {
  const st = S.st; const sig = realSig(st);
  st.real = { sig, state: 'busy' }; rerender();
  let r = await IBImagineAPI.real(realBody(st));
  for (let i = 0; r.ok && r.result === 'pending' && i < 40; i++) { await new Promise((ok) => setTimeout(ok, 5000)); if (!st.real || st.real.sig !== sig) return; r = await IBImagineAPI.realFetch(r.run_id, r.key); }
  if (!st.real || st.real.sig !== sig) return;
  st.real = r.ok && r.result === 'ok' && /^data:image\//.test(r.image || '') ? { sig, state: 'done', img: r.image, noPhoto: r.photo === false } : { sig, state: 'err', word: realWord(r) };
  rerender();
}
function realPanel(st) {
  const t = L10(); const R = st.real && st.real.sig === realSig(st) ? st.real : null;
  if (R && R.state === 'done') return `<div class="canvas real"><img class="base" src="${R.img}" alt="${esc(t.viewReal)}"><span class="cap">${ic('spark', 's')}<span>${t.realNote}</span></span></div>${R.noPhoto ? `<p class="xs muted">${t.realNoTool}</p>` : ''}
    <div class="row"><a class="btn btn-line" href="${R.img}" download="imagine-ibtekr.png">${ic('download', 's')}${t.realSave}</a><button class="btn btn-ghost" id="stReal">${ic('refresh', 's')}${t.realAgain}</button></div>`;
  const busy = R && R.state === 'busy';
  return `<div class="canvas real-empty"><div class="real-box">${ic('spark')}<b>${t.realT}</b><span class="small muted">${t.realS}</span>
    <span class="xs muted">${st.photo ? t.realPhoto : t.realNoPhoto}</span>
    ${R && R.state === 'err' ? `<span class="callout">${ic('info', 's')}<span>${t[R.word]}</span></span>` : ''}
    ${busy ? `<span class="real-busy" role="status"><span class="skel"></span>${t.realBusy}</span>` : `<button class="btn btn-gold" id="stReal">${ic('spark', 's')}${t.realBtn}</button>`}</div></div>`;
}
// the third view next to «المعاينة» / «المخطط بالمقاسات» (the room), and the same two views on the piece's page
function realTabs(st, views) {
  const t = L10(); const cur = st.view || 'prev';
  return `<div class="seg" style="justify-self:start">${views.map(([v, i, l]) => `<button data-sview="${v}" aria-pressed="${cur === v}">${ic(i, 's')}${l}</button>`).join('')}</div>`;
}
const renderStudioRoomR = renderStudioRoom;
renderStudioRoom = function () {
  renderStudioRoomR(); const st = S.st; if (!st.picks || !realOn()) return; const t = L10();
  const seg = document.querySelector('.look .stack > .seg'); if (!seg) return;
  seg.insertAdjacentHTML('beforeend', `<button data-sview="real" aria-pressed="${st.view === 'real'}">${ic('spark', 's')}${t.viewReal}</button>`);
  if (st.view === 'real') { const cv = seg.nextElementSibling; const w = document.createElement('div'); w.className = 'stack'; w.style.gap = '10px'; w.innerHTML = realPanel(st); cv.replaceWith(w); }
};
const renderStudioPieceR = renderStudioPiece;
renderStudioPiece = function () {
  renderStudioPieceR(); const st = S.st; if (!st.pid || !realOn()) return; const t = L10(); if (st.view === 'plan') st.view = 'prev';
  const cv = document.querySelector('.look .stack > .canvas'); if (!cv) return;
  cv.insertAdjacentHTML('beforebegin', realTabs(st, [['prev', 'image', t.viewPrev], ['real', 'spark', t.viewReal]]));
  if (st.view === 'real') { const w = document.createElement('div'); w.className = 'stack'; w.style.gap = '10px'; w.innerHTML = realPanel(st); cv.replaceWith(w); }
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  const r = route();
  if (t.dataset.sview && r === 'studio-piece') { S.st.view = t.dataset.sview; renderStudioPiece(); e.stopImmediatePropagation(); return; }
  if (t.id === 'stReal') realMake(() => (route() === 'studio-piece' ? renderStudioPiece() : renderStudioRoom()));
}, true);
