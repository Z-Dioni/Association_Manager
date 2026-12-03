import { logout } from './auth.js';

const STATUS_LABELS = {
  membre: {
    actif: 'Actif',
    inactif: 'Inactif',
  },
  cercle: {
    actif: 'Actif',
    inactif: 'Inactif',
  },
  rapport: {
    brouillon: 'Brouillon',
    transmis: 'Transmis',
    en_cours: 'En cours',
    valide: 'Validé',
    rejete: 'Rejeté',
  },
};

const STATUS_CLASSES = {
  actif: 'actif',
  inactif: 'inactif',
  brouillon: 'brouillon',
  transmis: 'transmis',
  en_cours: 'en-cours',
  valide: 'valide',
  rejete: 'rejete',
};

const MENUS = {
  admin: [
    { label: 'Tableau de bord', href: 'dashboard.html', key: 'dashboard' },
    { label: 'Cercles', href: 'cercles.html', key: 'cercles' },
    { label: 'Membres', href: 'membres.html', key: 'membres' },
    { label: 'Rapports', href: 'rapports.html', key: 'rapports' },
    { label: 'Utilisateurs', href: 'utilisateurs.html', key: 'utilisateurs' },
    { label: 'Statistiques', href: 'statistiques.html', key: 'statistiques' },
    { label: 'Historique', href: 'historique.html', key: 'historique' },
  ],
  agent: [
    { label: 'Tableau de bord', href: 'dashboard.html', key: 'dashboard' },
    { label: 'Membres', href: 'membres.html', key: 'membres' },
    { label: 'Rapports', href: 'rapports.html', key: 'rapports' },
  ],
};

function getToastContainer() {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    document.body.append(container);
  }
  return container;
}

export function toast(type, message) {
  const knownTypes = ['success', 'error', 'warning', 'info'];
  const toastType = knownTypes.includes(type) ? type : 'info';
  const element = document.createElement('div');
  element.className = `toast toast--${toastType}`;
  element.setAttribute('role', toastType === 'error' ? 'alert' : 'status');
  element.textContent = String(message);
  getToastContainer().append(element);
  window.setTimeout(() => element.remove(), 5000);
}

export function confirmDialog(message) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    const text = document.createElement('p');
    text.textContent = String(message);

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.textContent = 'Annuler';
    cancelButton.addEventListener('click', () => dialog.close('cancel'));

    const confirmButton = document.createElement('button');
    confirmButton.type = 'button';
    confirmButton.textContent = 'Confirmer';
    confirmButton.addEventListener('click', () => dialog.close('confirm'));

    dialog.append(text, cancelButton, confirmButton);
    dialog.addEventListener(
      'close',
      () => {
        resolve(dialog.returnValue === 'confirm');
        dialog.remove();
      },
      { once: true },
    );
    document.body.append(dialog);
    dialog.showModal();
    cancelButton.focus();
  });
}

export function showLoader(message = 'Chargement…') {
  let loader = document.querySelector('.app-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.className = 'app-loader';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-live', 'polite');
    document.body.append(loader);
  }
  loader.textContent = String(message);
  loader.hidden = false;
}

export function hideLoader() {
  const loader = document.querySelector('.app-loader');
  if (loader) {
    loader.hidden = true;
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function formatWithLocale(value, options) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const date = value instanceof Date
    ? value
    : /^\d{4}-\d{2}-\d{2}$/.test(String(value))
      ? new Date(`${value}T00:00:00`)
      : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('fr-FR', options).format(date);
}

export function formatDate(value) {
  return formatWithLocale(value, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(value) {
  return formatWithLocale(value, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function renderPagination(container, { page, pageSize, count, onPageChange }) {
  if (
    !Number.isInteger(page)
    || page < 1
    || !Number.isInteger(pageSize)
    || pageSize < 1
    || !Number.isInteger(count)
    || count < 0
    || typeof onPageChange !== 'function'
  ) {
    throw new TypeError('Paramètres de pagination invalides.');
  }

  container.replaceChildren();
  const totalPages = Math.ceil(count / pageSize);
  container.hidden = totalPages <= 1;
  if (container.hidden) {
    return;
  }

  const firstItem = ((page - 1) * pageSize) + 1;
  const lastItem = Math.min(page * pageSize, count);
  const summary = document.createElement('span');
  summary.className = 'text-muted';
  summary.textContent = `${firstItem}–${lastItem} sur ${count}`;

  const controls = document.createElement('div');
  controls.className = 'pagination__controls';
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.className = 'button button--small';
  previous.textContent = 'Précédent';
  previous.disabled = page <= 1;
  previous.addEventListener('click', () => onPageChange(page - 1));

  const current = document.createElement('span');
  current.className = 'pagination__current';
  current.setAttribute('aria-current', 'page');
  current.textContent = `${page} / ${totalPages}`;

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'button button--small';
  next.textContent = 'Suivant';
  next.disabled = page >= totalPages;
  next.addEventListener('click', () => onPageChange(page + 1));
  controls.append(previous, current, next);
  container.append(summary, controls);
}

export function statusLabel(category, status) {
  return STATUS_LABELS[category]?.[status] ?? String(status ?? 'Inconnu');
}

export function statusBadge(category, status) {
  const badge = document.createElement('span');
  const statusClass = STATUS_CLASSES[status] ?? 'inconnu';
  badge.className = `status-badge status-badge--${statusClass}`;
  badge.textContent = statusLabel(category, status);
  return badge;
}

export function renderLayout(profile, pageActive) {
  const menu = MENUS[profile?.role];
  if (!menu) {
    throw new TypeError('Rôle utilisateur inconnu pour afficher le menu.');
  }

  const root = document.querySelector('[data-app-layout]') ?? document.body;
  const sidebar = document.createElement('aside');
  sidebar.className = 'app-sidebar';
  sidebar.dataset.appSidebar = '';

  const brand = document.createElement('div');
  brand.className = 'app-sidebar__brand';
  const brandMark = document.createElement('span');
  brandMark.className = 'app-sidebar__brand-mark';
  brandMark.setAttribute('aria-hidden', 'true');
  brandMark.textContent = 'A';
  const brandName = document.createElement('span');
  brandName.textContent = 'Association Manager';
  brand.append(brandMark, brandName);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'app-sidebar-close button';
  closeButton.textContent = 'Fermer le menu';
  closeButton.addEventListener('click', () => closeMobileMenu());

  const nav = document.createElement('nav');
  nav.id = 'navigation-principale';
  nav.setAttribute('aria-label', 'Navigation principale');
  for (const item of menu) {
    const link = document.createElement('a');
    link.href = `./${item.href}`;
    link.textContent = item.label;
    if (pageActive === item.key || pageActive === item.href) {
      link.setAttribute('aria-current', 'page');
    }
    nav.append(link);
  }

  const roleLabel = profile.role === 'admin' ? 'Administrateur' : 'Agent';
  const circleName = profile.cercle?.nom
    || profile.cercle_nom
    || (profile.role === 'admin' ? 'Base générale' : 'Cercle non renseigné');
  const circleLabel = document.createElement('p');
  circleLabel.className = 'app-sidebar__circle';
  circleLabel.textContent = `Cercle : ${circleName}`;

  const logoutButton = document.createElement('button');
  logoutButton.type = 'button';
  logoutButton.className = 'button button--secondary';
  logoutButton.textContent = 'Déconnexion';
  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;
    try {
      await logout();
      window.location.assign('./index.html');
    } catch (error) {
      console.error('Échec de la déconnexion.', error);
      toast('error', 'La déconnexion a échoué. Veuillez réessayer.');
      logoutButton.disabled = false;
    }
  });

  const sidebarFooter = document.createElement('div');
  sidebarFooter.className = 'app-sidebar__footer';
  sidebarFooter.append(circleLabel, logoutButton);
  sidebar.append(brand, closeButton, nav, sidebarFooter);

  const backdrop = document.createElement('button');
  backdrop.type = 'button';
  backdrop.className = 'sidebar-backdrop';
  backdrop.setAttribute('aria-label', 'Fermer le menu');
  backdrop.addEventListener('click', () => closeMobileMenu());

  const header = document.createElement('header');
  header.className = 'app-header';
  const menuToggle = document.createElement('button');
  menuToggle.type = 'button';
  menuToggle.className = 'menu-toggle button';
  menuToggle.setAttribute('aria-controls', nav.id);
  menuToggle.setAttribute('aria-expanded', 'false');
  const menuIcon = document.createElement('span');
  menuIcon.className = 'menu-toggle__icon';
  menuIcon.setAttribute('aria-hidden', 'true');
  menuIcon.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
  const menuText = document.createElement('span');
  menuText.textContent = 'Menu';
  menuToggle.append(menuIcon, menuText);
  menuToggle.addEventListener('click', () => {
    const isOpen = root.classList.toggle('menu-open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      closeButton.focus();
    }
  });

  const userInfo = document.createElement('div');
  userInfo.className = 'app-header__user';
  const userName = document.createElement('span');
  userName.className = 'app-header__name';
  userName.textContent = [profile.prenom, profile.nom].filter(Boolean).join(' ')
    || profile.email
    || 'Utilisateur';
  const userMeta = document.createElement('span');
  userMeta.className = 'app-header__meta';
  userMeta.textContent = `${roleLabel} · ${circleName}`;
  userInfo.append(userName, userMeta);
  header.append(menuToggle, userInfo);

  function closeMobileMenu() {
    root.classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.focus();
  }

  root.onkeydown = (event) => {
    if (event.key === 'Escape' && root.classList.contains('menu-open')) {
      closeMobileMenu();
    }
  };
  root.querySelector('[data-app-sidebar]')?.remove();
  root.querySelector('.sidebar-backdrop')?.remove();
  root.querySelector('.app-header')?.remove();
  root.prepend(sidebar, backdrop, header);
}
