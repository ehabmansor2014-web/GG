// admin.js - simple admin panel client
// admin.js - admin panel client
const qs = s => document.querySelector(s);
const TOKEN_KEY = 'auth_token';

async function apiFetch(path, opts = {}){
  const headers = opts.headers || {};
  const token = localStorage.getItem(TOKEN_KEY);
  if(token) headers['Authorization'] = 'Bearer ' + token;
  if(opts.body && !(opts.body instanceof FormData)){
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, Object.assign({}, opts, { headers }));
  return res;
}

function showLogin(){ qs('#loginArea').style.display = 'block'; qs('#adminUI').style.display = 'none'; }
function showUI(){ qs('#loginArea').style.display = 'none'; qs('#adminUI').style.display = 'block'; }

async function loadUsers(){
  const res = await apiFetch('/api/admin/users');
  if(!res.ok){ alert('خطأ جلب المستخدمين'); return; }
  const users = await res.json();
  const tbody = qs('#usersTable tbody'); tbody.innerHTML = '';
  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${u.id}</td>
      <td>${u.username}</td>
      <td>$<span id="bal-${u.id}">${u.balance}</span></td>
      <td>${u.isAdmin ? 'نعم' : 'لا'}</td>
      <td class="actions">
        <input id="add-${u.id}" placeholder="مبلغ" style="width:100px" />
        <button data-id="${u.id}" class="add-balance">أضف</button>
        <button data-id="${u.id}" class="toggle-admin">${u.isAdmin ? 'إلغاء مشرف' : 'جعل مشرف'}</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadListings(){
  const res = await apiFetch('/api/admin/listings');
  if(!res.ok){ alert('خطأ جلب الإعلانات'); return; }
  const rows = await res.json();
  const tbody = qs('#listingsTable tbody'); tbody.innerHTML = '';
  rows.forEach(l => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${l.id}</td>
      <td>${l.title}</td>
      <td>${l.game}</td>
      <td>$${l.price}</td>
      <td>${l.seller || ''}</td>
      <td><button data-id="${l.id}" class="del-listing">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadOrders(){
  const res = await apiFetch('/api/admin/orders');
  if(!res.ok){ alert('خطأ جلب الطلبات'); return; }
  const rows = await res.json();
  const tbody = qs('#ordersTable tbody'); tbody.innerHTML = '';
  rows.forEach(o => {
    const tr = document.createElement('tr');
    const items = o.items.map(it => `${it.title} ($${it.price})`).join('<br/>');
    tr.innerHTML = `
      <td>${o.id}</td>
      <td>${o.user.username}</td>
      <td>$${o.total}</td>
      <td>${o.created_at || ''}</td>
      <td>${items}</td>
    `;
    tbody.appendChild(tr);
  });
}

document.addEventListener('DOMContentLoaded', async ()=>{
  const token = localStorage.getItem(TOKEN_KEY);
  if(token){
    try{
      const ok = await apiFetch('/api/admin/users');
      if(ok.ok){
        showUI();
        // display admin username if possible
        try{ const me = await apiFetch('/api/users/me'); if(me.ok){ const u = await me.json(); qs('#adminName').textContent = u.username; } } catch(e){}
        await loadUsers();
        await loadListings();
        await loadOrders();
      } else { showLogin(); }
    } catch(e){ showLogin(); }
  } else { showLogin(); }

  qs('#adminLoginForm').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const username = fd.get('username');
    const password = fd.get('password');
    const res = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ username, password }) });
    if(!res.ok){ alert('فشل الدخول'); return; }
    const data = await res.json();
    if(!data.user || !data.user.isAdmin){ alert('المستخدم ليس مشرفاً'); return; }
    localStorage.setItem(TOKEN_KEY, data.token);
    qs('#adminName').textContent = data.user.username || '';
    showUI();
    await loadUsers();
    await loadListings();
    await loadOrders();
  });

  qs('#adminLogout')?.addEventListener('click', ()=>{
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
  });

  document.body.addEventListener('click', async (e)=>{
    if(e.target.matches('button.add-balance')){
      const id = e.target.getAttribute('data-id');
      const input = qs('#add-' + id);
      const amount = Number(input.value);
      if(Number.isNaN(amount)){ alert('أدخل مبلغًا صالحًا'); return; }
      const res = await apiFetch('/api/admin/users/' + id + '/balance', { method:'POST', body: { amount } });
      if(!res.ok){ alert('فشل تحديث الرصيد'); return; }
      const user = await res.json();
      qs('#bal-' + id).textContent = user.balance;
      input.value = '';
    }
    if(e.target.matches('button.toggle-admin')){
      const id = e.target.getAttribute('data-id');
      const res = await apiFetch('/api/admin/users/' + id + '/promote', { method:'POST', body: { isAdmin: true } });
      if(!res.ok){ alert('فشل تعديل صلاحيات'); return; }
      await loadUsers();
    }
    if(e.target.matches('button.del-listing')){
      if(!confirm('حذف الإعلان نهائياً؟')) return;
      const id = e.target.getAttribute('data-id');
      const res = await apiFetch('/api/listings/' + id, { method:'DELETE' });
      if(!res.ok){ alert('فشل الحذف'); return; }
      await loadListings();
    }
  });

});
    }
    if(e.target.matches('button.del-listing')){
      if(!confirm('حذف الإعلان نهائياً؟')) return;
      const id = e.target.getAttribute('data-id');
      const res = await apiFetch('/api/listings/' + id, { method:'DELETE' });
      if(!res.ok){ alert('فشل الحذف'); return; }
      await loadData();
    }
  });
});
