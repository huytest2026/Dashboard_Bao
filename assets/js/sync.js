(() => {
  'use strict';
  const KEY = 'digitalWorkspace.v1', ls = localStorage;
  const local = () => { try { return JSON.parse(ls.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const apps = () => JSON.stringify(local().apps || []);

  /* Ẩn/hiện cột "Truy cập gần đây" */
  const style = document.createElement('style');
  style.textContent = '.columns.no-activity{grid-template-columns:minmax(0,1fr)}.columns.no-activity .activity{display:none}';
  document.head.append(style);
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'linkbtn'; b.textContent = text; b.onclick = fn;
    return b;
  };
  const columns = document.querySelector('.columns');
  const head = columns?.querySelector('.panelhead');
  if (!head) return;
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;margin-left:auto;margin-right:10px';
  head.insertBefore(box, head.lastElementChild);
  const side = button('', () => { ls.setItem('dw_noside', ls.getItem('dw_noside') === '1' ? '0' : '1'); paint(); });
  const paint = () => {
    const off = ls.getItem('dw_noside') === '1';
    columns.classList.toggle('no-activity', off);
    side.textContent = off ? 'Hiện cột gần đây' : 'Ẩn cột gần đây';
  };
  paint();

  /* Đồng bộ với Google Sheet. URL và mã chỉ lưu trên trình duyệt này */
  let busy = false, paused = false;
  const status = button('', () => {
    const url = prompt('Dán URL Web App (kết thúc bằng /exec). Để trống để tắt đồng bộ.', ls.getItem('dw_url') || '');
    if (url === null) return;
    const key = url.trim() ? prompt('Nhập mã đồng bộ (SYNC_KEY):') : '';
    if (key === null) return;
    ['dw_ver', 'dw_base'].forEach(k => ls.removeItem(k));
    ls.setItem('dw_url', url.trim()); ls.setItem('dw_key', key);
    paused = false; status.textContent = '☁ Đồng bộ'; sync();
  });
  status.textContent = '☁ Đồng bộ';
  box.append(side, status);

  async function call(body) {
    const r = await fetch(ls.getItem('dw_url'), { method: 'POST', body: JSON.stringify({ ...body, key: ls.getItem('dw_key') }) });
    const d = await r.json();
    if (d.error && d.error !== 'conflict') throw Error(d.error);
    return d;
  }
  const done = (version, base) => {
    ls.setItem('dw_ver', version); ls.setItem('dw_base', base);
    status.textContent = '☁ Đã đồng bộ';
  };
  const pull = remote => {
    ls.setItem('dw_backup', apps());
    ls.setItem(KEY, JSON.stringify({ ...local(), apps: remote.apps }));
    done(remote.version, JSON.stringify(remote.apps));
    location.reload();
  };
  const push = async version => {
    const sent = apps();
    const d = await call({ action: 'save', version, apps: JSON.parse(sent) });
    if (!d.error) done(d.version, sent);
  };

  async function sync() {
    if (busy || paused || !ls.getItem('dw_url')) return;
    busy = true;
    try {
      const remote = await call({ action: 'load' });
      const known = ls.getItem('dw_ver');
      const dirty = apps() !== ls.getItem('dw_base');
      if (!remote.version) await push(0);
      else if (String(remote.version) === known) { if (dirty) await push(remote.version); else done(known, apps()); }
      else if (apps() === JSON.stringify(remote.apps)) done(remote.version, apps());
      else if (known && !dirty) pull(remote);
      else if (confirm('Danh sách trên Sheet khác máy này. Lấy bản trên Sheet về?')) pull(remote);
      else if (confirm('Đẩy danh sách của máy này ĐÈ lên Sheet?')) await push(remote.version);
      else { paused = true; status.textContent = '☁ Tạm dừng đồng bộ'; }
    } catch (e) {
      status.textContent = '☁ Lỗi đồng bộ';
      status.title = e.message;
    }
    busy = false;
  }
  setInterval(() => { if (ls.getItem('dw_base') !== apps()) sync(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  sync();
})();
