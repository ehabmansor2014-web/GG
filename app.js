// Frontend integration with API
const API_BASE = '';
const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

const qs = s => document.querySelector(s);

function apiFetch(path, opts = {}){
  const headers = opts.headers || {};
  const token = localStorage.getItem(TOKEN_KEY);
  if(token) headers['Authorization'] = 'Bearer ' + token;
  if(opts.body && !(opts.body instanceof FormData)){
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  return fetch(API_BASE + path, Object.assign({}, opts, { headers }));
}

function setUser(user){
  if(user){
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    qs('#userPanel').style.display = 'block';
    qs('#authForms').style.display = 'none';
    qs('#userName').textContent = user.username;
    qs('#userBalance').textContent = (user.balance || 0);
  } else {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    qs('#userPanel').style.display = 'none';
    qs('#authForms').style.display = 'block';
    qs('#userName').textContent = '';
    qs('#userBalance').textContent = '0';
  }
}

async function fetchUser(){
  const token = localStorage.getItem(TOKEN_KEY);
  if(!token) return null;
  try{
    const res = await apiFetch('/api/users/me');
    if(!res.ok) throw new Error('not ok');
    const user = await res.json();
    setUser(user);
    return user;
  } catch(e){ setUser(null); return null; }
}

function escapeHtml(str){ if(!str) return ''; return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;'); }

async function renderListings(filter=''){
  const container = qs('#listings');
  container.innerHTML = '';
  const res = await apiFetch('/api/listings');
  const items = await res.json();
  const filtered = items.filter(it => {
    if(!filter) return true;
    const t = (it.title + ' ' + it.game + ' ' + it.description).toLowerCase();
    return t.includes(filter.toLowerCase());
  });
  if(filtered.length === 0){ container.innerHTML = '<div class="meta">لا توجد إعلانات حالياً.</div>'; return; }
  const currentUser = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  filtered.forEach(it => {
    const card = document.createElement('article');
    card.className = 'card';
    const isOwner = currentUser && (String(currentUser.id) === String(it.sellerId));
    const isAdmin = currentUser && currentUser.isAdmin;
    card.innerHTML = `
      <div class="thumb">${escapeHtml(it.game)}</div>
      <h4>${escapeHtml(it.title)}</h4>
      <div class="meta">${escapeHtml(it.game)} — <span class="price">$${escapeHtml(it.price)}</span></div>
      <p>${escapeHtml(it.description)}</p>
      <div class="card-footer">
        <div class="badge">البائع: ${escapeHtml(it.seller || '')}</div>
        <div style="display:flex;gap:8px">
          <button data-id="${it.id}" class="add-to-cart">أضف للعربة</button>
          <button data-id="${it.id}" class="buy buy-now">اشترِ الآن</button>
          ${ (isOwner || isAdmin) ? `<button data-id="${it.id}" class="remove-listing danger">حذف</button>` : '' }
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

function readCart(){ try{ return JSON.parse(localStorage.getItem('cart')||'[]'); }catch(e){return [];} }
function writeCart(v){ localStorage.setItem('cart', JSON.stringify(v)); }

function renderCart(){
  const cart = readCart();
  const el = qs('#cartSummary');
  if(cart.length === 0){ el.innerHTML = 'لا توجد منتجات في العربة.'; return; }
  let html = '<ul style="padding-inline-start:18px;margin:0">';
  let total = 0;
  cart.forEach(ci => { html += `<li>${escapeHtml(ci.title)} — $${escapeHtml(ci.price)}</li>`; total += Number(ci.price); });
  html += `</ul><div class="meta">المجموع: $${total}</div>`;
  el.innerHTML = html;
}

document.addEventListener('DOMContentLoaded', async ()=>{
  // wire auth forms
  qs('#loginForm').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const username = fd.get('username').trim();
    const password = fd.get('password');
    const res = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ username, password }) });
    if(!res.ok){ alert('فشل تسجيل الدخول'); return; }
    const data = await res.json();
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
    await renderListings(qs('#searchInput').value);
    renderCart();
  });

  qs('#registerForm').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const username = fd.get('username').trim();
    const password = fd.get('password');
    const res = await fetch('/api/auth/register', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ username, password }) });
    if(!res.ok){ alert('فشل التسجيل، قد يكون اسم المستخدم موجوداً'); return; }
    const data = await res.json();
    localStorage.setItem(TOKEN_KEY, data.token);
    await fetchUser();
    await renderListings();
  });

  qs('#logoutBtn').addEventListener('click', ()=>{ setUser(null); renderListings(); renderCart(); });

  qs('#addBalanceBtn').addEventListener('click', async ()=>{
    const amount = Number(qs('#addBalanceAmount').value);
    if(Number.isNaN(amount) || amount <= 0){ alert('أدخل مبلغًا صالحًا'); return; }
    const res = await apiFetch('/api/users/balance', { method:'POST', body: { amount } });
    if(!res.ok){ alert('فشل إضافة الرصيد'); return; }
    const user = await res.json();
    setUser(user);
    alert('تمت إضافة الرصيد');
  });

  // add listing (requires auth)
  qs('#addListingForm').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fm = e.target;
    const title = fm.title.value.trim();
    const game = fm.game.value.trim();
    const price = fm.price.value.trim();
    const description = fm.description.value.trim();
    if(!title || !price){ alert('الرجاء تعبئة الحقول المطلوبة (العنوان، السعر).'); return; }
    const token = localStorage.getItem(TOKEN_KEY);
    if(!token){ alert('يجب تسجيل الدخول لنشر إعلان'); return; }
    const res = await apiFetch('/api/listings', { method:'POST', body: { title, game, price, description } });
    if(!res.ok){ alert('فشل نشر الإعلان'); return; }
    fm.reset();
    await renderListings(qs('#searchInput').value);
    alert('تم نشر الإعلان');
  });

  // search
  qs('#searchInput').addEventListener('input', (e)=>{ renderListings(e.target.value); });

  // listing actions
  document.body.addEventListener('click', async (e)=>{
    if(e.target.matches('button.add-to-cart')){
      const id = e.target.getAttribute('data-id');
      // fetch listing detail from server list
      const res = await apiFetch('/api/listings');
      const items = await res.json();
      const item = items.find(x => String(x.id) === String(id));
      if(!item) return;
      const cart = readCart();
      cart.push(item);
      writeCart(cart);
      renderCart();
      alert('أضيف المنتج إلى العربة');
    }
    if(e.target.matches('button.buy-now')){
      const id = Number(e.target.getAttribute('data-id'));
      if(!confirm('شراء فوري (تجريبي) — تأكيد؟')) return;
      const res = await apiFetch('/api/checkout', { method:'POST', body: { listingIds: [id] } });
      if(!res.ok){ const txt = await res.json().catch(()=>({message:'خطأ'})); alert('فشل الشراء: ' + (txt.message||'')); return; }
      const data = await res.json();
      // refresh user and cart
      localStorage.removeItem('cart'); renderCart();
      await fetchUser();
      alert('تم الشراء (تجريبي). المجموع: $' + data.total);
      await renderListings(qs('#searchInput').value);
    }
    if(e.target.matches('button.remove-listing')){
      if(!confirm('هل تريد حذف هذا الإعلان؟')) return;
      const id = e.target.getAttribute('data-id');
      const res = await apiFetch('/api/listings/' + id, { method: 'DELETE' });
      if(!res.ok){ alert('فشل حذف الإعلان'); return; }
      await renderListings(qs('#searchInput').value);
    }
  });

  // checkout
  qs('#checkoutBtn').addEventListener('click', async ()=>{
    const cart = readCart();
    if(cart.length === 0){ alert('العربة فارغة.'); return; }
    const listingIds = cart.map(x => x.id);
    if(!confirm('هذا شراء تجريبي — لا توجد مدفوعات حقيقية. تأكيد؟')) return;
    const res = await apiFetch('/api/checkout', { method:'POST', body: { listingIds } });
    if(!res.ok){ const txt = await res.json().catch(()=>({message:'خطأ'})); alert('فشل عملية الشراء: ' + (txt.message||'')); return; }
    const data = await res.json();
    localStorage.removeItem('cart');
    renderCart();
    // refresh user balance
    await fetchUser();
    alert('تمت عملية الشراء (تجريبي). المجموع: $' + data.total);
  });

  qs('#clearCartBtn').addEventListener('click', ()=>{ if(confirm('تفريغ العربة؟')){ localStorage.removeItem('cart'); renderCart(); } });

  // initial load
  await fetchUser();
  await renderListings();
  renderCart();
});

/* Notes: token stored in localStorage for demo. For production, use secure httpOnly cookies and server-side session management. */
