// server.js - Express API using lowdb (JSON file) for demo / local use
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Low, JSONFile } = require('lowdb');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

function sign(user){
  return jwt.sign({ id: user.id, username: user.username, isAdmin: !!user.isAdmin }, JWT_SECRET, { expiresIn: '12h' });
}

function authMiddleware(req, res, next){
  const h = req.headers.authorization;
  if(!h) return res.status(401).json({ message: 'Unauthorized' });
  const token = h.split(' ')[1];
  try{
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch(e){
    return res.status(401).json({ message: 'Invalid token' });
  }
}

function adminOnly(req, res, next){
  if(!req.user || !req.user.isAdmin) return res.status(403).json({ message: 'Admin only' });
  next();
}

// LowDB setup
const file = path.join(__dirname, 'data.json');
const adapter = new JSONFile(file);
const db = new Low(adapter);

function nextId(arr){
  if(!arr || arr.length === 0) return 1;
  return Math.max(...arr.map(x=>x.id)) + 1;
}

(async function init(){
  await db.read();
  db.data ||= { users: [], listings: [], orders: [], order_items: [] };

  // ensure default admin exists
  if(!db.data.users.find(u => u.username === 'admin')){
    const hashed = bcrypt.hashSync('admin123', 10);
    db.data.users.push({ id: nextId(db.data.users), username: 'admin', password: hashed, balance: 100, isAdmin: 1 });
    await db.write();
    console.log('Created default admin -> username: admin, password: admin123');
  }

  // --- Auth ---
  app.post('/api/auth/register', async (req, res) => {
    const { username, password } = req.body;
    if(!username || !password) return res.status(400).json({ message: 'Missing fields' });
    if(db.data.users.find(u => u.username === username)) return res.status(400).json({ message: 'Username exists' });
    const hashed = bcrypt.hashSync(password, 10);
    const user = { id: nextId(db.data.users), username, password: hashed, balance: 0, isAdmin: 0 };
    db.data.users.push(user);
    await db.write();
    const token = sign(user);
    res.json({ token });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    if(!username || !password) return res.status(400).json({ message: 'Missing fields' });
    const user = db.data.users.find(u => u.username === username);
    if(!user) return res.status(400).json({ message: 'Invalid creds' });
    if(!bcrypt.compareSync(password, user.password)) return res.status(400).json({ message: 'Invalid creds' });
    const token = sign(user);
    res.json({ token, user: { id: user.id, username: user.username, balance: user.balance, isAdmin: !!user.isAdmin } });
  });

  // --- Users ---
  app.get('/api/users/me', authMiddleware, (req, res) => {
    const user = db.data.users.find(u => u.id === req.user.id);
    if(!user) return res.status(404).json({ message: 'Not found' });
    res.json({ id: user.id, username: user.username, balance: user.balance, isAdmin: !!user.isAdmin });
  });

  app.post('/api/users/balance', authMiddleware, async (req, res) => {
    const { amount } = req.body;
    const num = Number(amount);
    if(Number.isNaN(num) || num <= 0) return res.status(400).json({ message: 'Invalid amount' });
    const user = db.data.users.find(u => u.id === req.user.id);
    user.balance = (user.balance || 0) + num;
    await db.write();
    res.json({ id: user.id, username: user.username, balance: user.balance });
  });

  // --- Listings ---
  app.get('/api/listings', (req, res) => {
    const items = db.data.listings.map(l => ({ ...l, seller: (db.data.users.find(u => u.id === l.sellerId) || {}).username || '' }));
    res.json(items.sort((a,b)=> (b.created_at||'') - (a.created_at||'')));
  });

  app.post('/api/listings', authMiddleware, async (req, res) => {
    const { title, game, description, price } = req.body;
    if(!title || !price) return res.status(400).json({ message: 'Missing fields' });
    const listing = { id: nextId(db.data.listings), title, game: game||'', description: description||'', price: Number(price), sellerId: req.user.id, created_at: new Date().toISOString() };
    db.data.listings.push(listing);
    await db.write();
    res.json(listing);
  });

  app.delete('/api/listings/:id', authMiddleware, async (req, res) => {
    const id = Number(req.params.id);
    const idx = db.data.listings.findIndex(l => l.id === id);
    if(idx === -1) return res.status(404).json({ message: 'Not found' });
    const listing = db.data.listings[idx];
    if(listing.sellerId !== req.user.id && !req.user.isAdmin) return res.status(403).json({ message: 'Not allowed' });
    db.data.listings.splice(idx,1);
    await db.write();
    res.json({ ok: true });
  });

  // --- Checkout (mock) ---
  app.post('/api/checkout', authMiddleware, async (req, res) => {
    const { listingIds } = req.body;
    if(!Array.isArray(listingIds) || listingIds.length === 0) return res.status(400).json({ message: 'Empty' });
    const listings = db.data.listings.filter(l => listingIds.includes(l.id));
    if(listings.length === 0) return res.status(400).json({ message: 'No listings' });
    const total = listings.reduce((s, it) => s + Number(it.price), 0);
    const user = db.data.users.find(u => u.id === req.user.id);
    if((user.balance || 0) < total) return res.status(400).json({ message: 'Insufficient balance' });
    const order = { id: nextId(db.data.orders), userId: user.id, total, created_at: new Date().toISOString() };
    db.data.orders.push(order);
    listings.forEach(it => db.data.order_items.push({ id: nextId(db.data.order_items), orderId: order.id, listingId: it.id, price: it.price }));
    user.balance = (user.balance || 0) - total;
    await db.write();
    res.json({ ok: true, orderId: order.id, total });
  });

  // --- Admin ---
  app.get('/api/admin/users', authMiddleware, adminOnly, (req, res) => {
    const users = db.data.users.map(u => ({ id: u.id, username: u.username, balance: u.balance, isAdmin: !!u.isAdmin }));
    res.json(users);
  });

  app.get('/api/admin/listings', authMiddleware, adminOnly, (req, res) => {
    const rows = db.data.listings.map(l => ({ ...l, seller: (db.data.users.find(u => u.id === l.sellerId) || {}).username || '' }));
    res.json(rows);
  });

  // --- Admin: orders ---
  app.get('/api/admin/orders', authMiddleware, adminOnly, (req, res) => {
    const rows = (db.data.orders || []).map(o => {
      const items = (db.data.order_items || []).filter(x => x.orderId === o.id).map(x => {
        const listing = (db.data.listings || []).find(l => l.id === x.listingId) || {};
        return { id: x.id, listingId: x.listingId, title: listing.title || '', price: x.price };
      });
      const user = (db.data.users || []).find(u => u.id === o.userId) || { username: '' };
      return { id: o.id, user: { id: o.userId, username: user.username }, total: o.total, created_at: o.created_at, items };
    });
    res.json(rows);
  });

  // Admin: adjust user balance (add positive/negative amount)
  app.post('/api/admin/users/:id/balance', authMiddleware, adminOnly, async (req, res) => {
    const id = Number(req.params.id);
    const amount = Number(req.body.amount);
    if(Number.isNaN(amount)) return res.status(400).json({ message: 'Invalid amount' });
    const user = db.data.users.find(u => u.id === id);
    if(!user) return res.status(404).json({ message: 'User not found' });
    user.balance = (user.balance || 0) + amount;
    await db.write();
    res.json({ id: user.id, username: user.username, balance: user.balance, isAdmin: !!user.isAdmin });
  });

  // Admin: toggle promote/demote user to admin
  app.post('/api/admin/users/:id/promote', authMiddleware, adminOnly, async (req, res) => {
    const id = Number(req.params.id);
    const isAdmin = !!req.body.isAdmin;
    const user = db.data.users.find(u => u.id === id);
    if(!user) return res.status(404).json({ message: 'User not found' });
    user.isAdmin = isAdmin ? 1 : 0;
    await db.write();
    res.json({ id: user.id, username: user.username, balance: user.balance, isAdmin: !!user.isAdmin });
  });

  // health
  app.get('/api/ping', (req, res) => res.json({ ok: true }));

  const port = process.env.PORT || 3000;
  app.listen(port, ()=> console.log(`Server listening on http://localhost:${port}`));

})();
