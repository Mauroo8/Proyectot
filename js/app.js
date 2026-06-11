/* ======================================================
   GRUPOANTUN — IT Ticket System  |  app.js
   ====================================================== */

const STORAGE_KEY = 'ga_tickets';

const PRIORITIES = {
  P1: { label: 'CRÍTICO',  icon: 'bi-lightning-fill',     cls: 'priority-p1', color: '#e63946' },
  P2: { label: 'ALTO',     icon: 'bi-exclamation-triangle-fill', cls: 'priority-p2', color: '#f4a261' },
  P3: { label: 'MEDIO',    icon: 'bi-info-circle-fill',   cls: 'priority-p3', color: '#2a9d8f' },
  P4: { label: 'BAJO',     icon: 'bi-arrow-down-circle-fill', cls: 'priority-p4', color: '#457b9d' },
};

const STATUSES = {
  open:      { label: 'ABIERTO',    icon: 'bi-circle',          cls: 'status-open'      },
  progress:  { label: 'EN PROCESO', icon: 'bi-gear-fill',       cls: 'status-progress'  },
  escalated: { label: 'ESCALADO',   icon: 'bi-arrow-up-circle-fill', cls: 'status-escalated' },
  resolved:  { label: 'RESUELTO',   icon: 'bi-check-circle-fill', cls: 'status-resolved'  },
};

const CATEGORIES = ['Red / Conectividad', 'Hardware', 'Software / Aplicaciones', 'Correo / Comunicaciones', 'Seguridad', 'Accesos / Permisos', 'Servidor / Infraestructura', 'Otro'];

let tickets = [];
let activeTicketId = null;
let editingTicketId = null;
let ticketCounter = 1;

/* ── Persistence ── */
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ tickets, activeTicketId, ticketCounter }));
}

function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const data = JSON.parse(raw);
    tickets = data.tickets || [];
    activeTicketId = data.activeTicketId || null;
    ticketCounter = data.ticketCounter || 1;
  }
}

/* ── ID Generator ── */
function genId() {
  const id = `INC-${String(ticketCounter).padStart(4, '0')}`;
  ticketCounter++;
  return id;
}

/* ── Clock ── */
function updateClock() {
  const now = new Date();
  document.getElementById('ga-clock').textContent =
    now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('ga-date').textContent =
    now.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
}

/* ── Stats ── */
function updateStats() {
  const open      = tickets.filter(t => t.status !== 'resolved').length;
  const resolved  = tickets.filter(t => t.status === 'resolved').length;
  const escalated = tickets.filter(t => t.status === 'escalated').length;
  const critical  = tickets.filter(t => t.priority === 'P1' && t.status !== 'resolved').length;

  el('stat-open').textContent     = open;
  el('stat-resolved').textContent = resolved;
  el('stat-escalated').textContent= escalated;
  el('stat-critical').textContent = critical;
}

/* ── Helpers ── */
function el(id) { return document.getElementById(id); }

function timeSince(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} días`;
}

function priorityBadge(p) {
  const pr = PRIORITIES[p];
  return `<span class="priority-badge ${pr.cls}"><i class="bi ${pr.icon}"></i>${pr.label}</span>`;
}

function statusBadge(s) {
  const st = STATUSES[s];
  return `<span class="status-badge ${st.cls}"><i class="bi ${st.icon}"></i>${st.label}</span>`;
}

/* ── Render Queue ── */
function renderQueue() {
  const container = el('ticket-queue');
  const pending = tickets.filter(t => t.status !== 'resolved');
  const resolved = tickets.filter(t => t.status === 'resolved');
  const sorted = [
    ...pending.sort((a, b) => {
      const po = { P1: 0, P2: 1, P3: 2, P4: 3 };
      const so = { escalated: 0, progress: 1, open: 2, resolved: 3 };
      const ps = po[a.priority] - po[b.priority];
      return ps !== 0 ? ps : so[a.status] - so[b.status];
    }),
    ...resolved,
  ];

  if (sorted.length === 0) {
    container.innerHTML = `<div class="empty-queue"><i class="bi bi-inbox fs-3 d-block mb-2"></i>Sin incidentes registrados</div>`;
    return;
  }

  container.innerHTML = sorted.map(t => {
    const pr = PRIORITIES[t.priority];
    const isActive = t.id === activeTicketId;
    return `
      <div class="queue-item ${isActive ? 'active-item' : ''} fade-in"
           data-priority="${t.priority}"
           data-id="${t.id}"
           onclick="setActive('${t.id}')">
        <div class="queue-item-top">
          <span class="queue-item-id">${t.id}</span>
          <div class="d-flex gap-1 align-items-center">
            ${isActive ? '<span class="live-dot me-1"></span>' : ''}
            ${statusBadge(t.status)}
          </div>
        </div>
        <div class="queue-item-title">${t.title}</div>
        <div class="queue-item-bottom">
          ${priorityBadge(t.priority)}
          <span style="font-size:0.7rem;color:rgba(234,240,251,0.4);margin-left:auto">${timeSince(t.createdAt)}</span>
        </div>
      </div>`;
  }).join('');

  updateStats();
}

/* ── Render Active Panel ── */
function renderActive() {
  const panel = el('active-content');
  const ticket = tickets.find(t => t.id === activeTicketId);

  if (!ticket) {
    panel.innerHTML = `
      <div class="no-active">
        <i class="bi bi-display"></i>
        <p>SIN INCIDENTE ACTIVO</p>
        <span style="font-size:0.8rem;color:rgba(234,240,251,0.3)">Seleccioná un ticket de la cola</span>
      </div>`;
    return;
  }

  const pr = PRIORITIES[ticket.priority];
  const escalateBtn = ticket.status !== 'resolved' && ticket.status !== 'escalated'
    ? `<button class="btn btn-sm btn-ga-danger" onclick="changeStatus('${ticket.id}','escalated')">
         <i class="bi bi-arrow-up-circle me-1"></i>Escalar
       </button>` : '';
  const resolveBtn = ticket.status !== 'resolved'
    ? `<button class="btn btn-sm btn-ga-primary" onclick="changeStatus('${ticket.id}','resolved')">
         <i class="bi bi-check-circle me-1"></i>Resolver
       </button>` : '';
  const progressBtn = ticket.status === 'open'
    ? `<button class="btn btn-sm btn-ga-ghost" onclick="changeStatus('${ticket.id}','progress')">
         <i class="bi bi-gear me-1"></i>Tomar
       </button>` : '';
  const reopenBtn = ticket.status === 'resolved'
    ? `<button class="btn btn-sm btn-ga-ghost" onclick="changeStatus('${ticket.id}','open')">
         <i class="bi bi-arrow-counterclockwise me-1"></i>Reabrir
       </button>` : '';

  panel.innerHTML = `
    <div class="fade-in" style="display:flex;flex-direction:column;gap:16px;height:100%">
      <div class="d-flex align-items-center gap-3 flex-wrap">
        <span class="active-label">INCIDENTE ACTIVO</span>
        <span class="live-dot"></span>
      </div>

      <div>
        <div class="active-ticket-id">${ticket.id}</div>
        <div class="active-ticket-title">${ticket.title}</div>
      </div>

      <div class="d-flex gap-2 flex-wrap">
        ${priorityBadge(ticket.priority)}
        ${statusBadge(ticket.status)}
      </div>

      <div class="active-ticket-desc">${ticket.description || '<em style="opacity:.4">Sin descripción</em>'}</div>

      <div class="active-meta">
        <div class="meta-card">
          <div class="meta-card-label"><i class="bi bi-tag me-1"></i>Categoría</div>
          <div class="meta-card-value" style="font-size:0.82rem">${ticket.category}</div>
        </div>
        <div class="meta-card">
          <div class="meta-card-label"><i class="bi bi-person me-1"></i>Reportado por</div>
          <div class="meta-card-value" style="font-size:0.82rem">${ticket.reporter}</div>
        </div>
        <div class="meta-card">
          <div class="meta-card-label"><i class="bi bi-person-check me-1"></i>Asignado a</div>
          <div class="meta-card-value" style="font-size:0.82rem">${ticket.assignee || '—'}</div>
        </div>
        <div class="meta-card">
          <div class="meta-card-label"><i class="bi bi-clock me-1"></i>Creado</div>
          <div class="meta-card-value" style="font-size:0.82rem">${timeSince(ticket.createdAt)}</div>
        </div>
      </div>

      ${ticket.notes ? `
      <div style="background:rgba(255,255,255,0.04);border-radius:10px;padding:12px 16px;border-left:3px solid rgba(0,180,216,0.4)">
        <div style="font-size:0.65rem;letter-spacing:2px;color:var(--accent2);text-transform:uppercase;margin-bottom:6px">Notas</div>
        <div style="font-size:0.85rem;color:rgba(234,240,251,0.75)">${ticket.notes}</div>
      </div>` : ''}

      <div class="ticket-actions">
        ${progressBtn}${escalateBtn}${resolveBtn}${reopenBtn}
        <button class="btn btn-sm btn-ga-ghost ms-auto" onclick="openEditModal('${ticket.id}')">
          <i class="bi bi-pencil me-1"></i>Editar
        </button>
        <button class="btn btn-sm" style="background:rgba(230,57,70,0.1);color:#e63946;border:1px solid rgba(230,57,70,0.3);border-radius:8px" onclick="deleteTicket('${ticket.id}')">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    </div>`;
}

/* ── Actions ── */
function setActive(id) {
  activeTicketId = id;
  save();
  renderQueue();
  renderActive();
}

function changeStatus(id, status) {
  const t = tickets.find(t => t.id === id);
  if (!t) return;
  t.status = status;
  t.updatedAt = new Date().toISOString();
  save();
  renderQueue();
  renderActive();
  showToast(status);
}

function deleteTicket(id) {
  if (!confirm('¿Eliminar este ticket?')) return;
  tickets = tickets.filter(t => t.id !== id);
  if (activeTicketId === id) activeTicketId = tickets[0]?.id || null;
  save();
  renderQueue();
  renderActive();
}

/* ── Toast ── */
function showToast(status) {
  const msgs = {
    open: 'Ticket reabierto',
    progress: 'Ticket tomado — en proceso',
    escalated: 'Ticket escalado al siguiente nivel',
    resolved: 'Incidente resuelto correctamente',
  };
  const colors = {
    open: '#00b4d8', progress: '#f4a261',
    escalated: '#e63946', resolved: '#2a9d8f',
  };
  const toast = document.createElement('div');
  toast.style.cssText = `
    position:fixed;bottom:90px;right:30px;z-index:9999;
    background:${colors[status]};color:#fff;
    padding:12px 20px;border-radius:10px;font-weight:700;font-size:0.85rem;
    box-shadow:0 6px 24px rgba(0,0,0,0.4);
    animation:fadeInUp 0.3s ease;letter-spacing:0.5px`;
  toast.textContent = msgs[status] || 'Actualizado';
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

/* ── Modal: New / Edit Ticket ── */
function openNewModal() {
  editingTicketId = null;
  el('modal-title').textContent = 'Nuevo Incidente';
  el('ticket-form').reset();
  el('form-id-display').textContent = genIdPreview();
  new bootstrap.Modal(el('ticketModal')).show();
}

function openEditModal(id) {
  const t = tickets.find(t => t.id === id);
  if (!t) return;
  editingTicketId = id;
  el('modal-title').textContent = `Editar ${t.id}`;
  el('form-title').value       = t.title;
  el('form-priority').value    = t.priority;
  el('form-status').value      = t.status;
  el('form-category').value    = t.category;
  el('form-reporter').value    = t.reporter;
  el('form-assignee').value    = t.assignee || '';
  el('form-description').value = t.description || '';
  el('form-notes').value       = t.notes || '';
  el('form-id-display').textContent = t.id;
  new bootstrap.Modal(el('ticketModal')).show();
}

function genIdPreview() {
  return `INC-${String(ticketCounter).padStart(4, '0')}`;
}

function saveTicket() {
  const title    = el('form-title').value.trim();
  const priority = el('form-priority').value;
  const status   = el('form-status').value;
  const category = el('form-category').value;
  const reporter = el('form-reporter').value.trim();
  const assignee = el('form-assignee').value.trim();
  const description = el('form-description').value.trim();
  const notes    = el('form-notes').value.trim();

  if (!title || !reporter) {
    alert('Por favor completá los campos obligatorios.');
    return;
  }

  if (editingTicketId) {
    const t = tickets.find(t => t.id === editingTicketId);
    Object.assign(t, { title, priority, status, category, reporter, assignee, description, notes, updatedAt: new Date().toISOString() });
  } else {
    const newTicket = {
      id: genId(),
      title, priority, status, category,
      reporter, assignee, description, notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    tickets.unshift(newTicket);
    if (!activeTicketId) activeTicketId = newTicket.id;
  }

  save();
  bootstrap.Modal.getInstance(el('ticketModal'))?.hide();
  renderQueue();
  renderActive();
}

/* ── Filter ── */
function applyFilter() {
  const fStatus   = el('filter-status').value;
  const fPriority = el('filter-priority').value;
  const fText     = el('filter-text').value.toLowerCase();

  const items = el('ticket-queue').querySelectorAll('.queue-item');
  items.forEach(item => {
    const id = item.dataset.id;
    const t = tickets.find(t => t.id === id);
    if (!t) return;
    const matchStatus   = !fStatus   || t.status === fStatus;
    const matchPriority = !fPriority || t.priority === fPriority;
    const matchText     = !fText     || t.title.toLowerCase().includes(fText) || t.id.toLowerCase().includes(fText);
    item.style.display = (matchStatus && matchPriority && matchText) ? '' : 'none';
  });
}

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  load();

  // Seed demo data if empty
  if (tickets.length === 0) {
    tickets = [
      {
        id: 'INC-0001', title: 'Sin acceso a internet en piso 3',
        priority: 'P1', status: 'escalated', category: 'Red / Conectividad',
        reporter: 'Ana García', assignee: 'Carlos IT',
        description: 'Todos los equipos del piso 3 perdieron conectividad desde las 09:15.',
        notes: 'Se revisó el switch principal, parece ser el router perimetral.',
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        updatedAt: new Date(Date.now() - 1800000).toISOString(),
      },
      {
        id: 'INC-0002', title: 'PC de gerencia no enciende',
        priority: 'P2', status: 'progress', category: 'Hardware',
        reporter: 'Luis Martínez', assignee: 'Pedro Soporte',
        description: 'La PC de la Gerente General no enciende desde hoy a la mañana.',
        notes: '',
        createdAt: new Date(Date.now() - 3600000).toISOString(),
        updatedAt: new Date(Date.now() - 900000).toISOString(),
      },
      {
        id: 'INC-0003', title: 'Outlook no sincroniza correos',
        priority: 'P3', status: 'open', category: 'Correo / Comunicaciones',
        reporter: 'María López', assignee: '',
        description: 'Outlook no baja correos nuevos desde ayer tarde. Reinicio no ayudó.',
        notes: '',
        createdAt: new Date(Date.now() - 7200000).toISOString(),
        updatedAt: new Date(Date.now() - 7200000).toISOString(),
      },
      {
        id: 'INC-0004', title: 'Impresora de recepción sin papel / error',
        priority: 'P4', status: 'resolved', category: 'Hardware',
        reporter: 'Sofía Ruiz', assignee: 'Carlos IT',
        description: 'Error de atasco en impresora HP LaserJet de recepción.',
        notes: 'Se limpió atasco y se recargó papel. Resuelto.',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        updatedAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ];
    ticketCounter = 5;
    activeTicketId = 'INC-0001';
    save();
  }

  renderQueue();
  renderActive();
  updateClock();
  updateStats();
  setInterval(updateClock, 1000);
  setInterval(() => { renderQueue(); renderActive(); }, 30000);

  el('btn-save-ticket').addEventListener('click', saveTicket);
  el('filter-status').addEventListener('change', applyFilter);
  el('filter-priority').addEventListener('change', applyFilter);
  el('filter-text').addEventListener('input', applyFilter);
});
