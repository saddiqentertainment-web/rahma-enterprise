const q = (s, root = document) => root.querySelector(s);
const make = (tag, text, cls) => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Please try again.');
  return data;
}
const icons = {
  briefcase:'M3 7h18v14H3z M8 7V4h8v3 M3 12h18 M10 12v2h4v-2',
  pen:'M4 20l4-1L20 7l-4-4L4 15z M14 5l4 4 M4 20h16',
  image:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h1',
  book:'M5 3h14v18H5z M8 3v18 M11 8h5 M11 12h5',
  printer:'M7 8V3h10v5 M7 17H3V8h18v9h-4 M7 14h10v7H7z M17 11h1',
  clipboard:'M8 5H5v16h14V5h-3 M8 3h8v4H8z M8 11h8 M8 15h8',
  shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M8 12l3 3 5-6',
  layers:'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  file:'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6',
  flag:'M5 22V3 M5 4h15l-3 4 3 4H5',
  gift:'M3 9h18v4H3z M5 13v8h14v-8 M12 9v12 M12 9C3 9 5 1 9 4l3 5c9 0 7-8 3-5z',
  mail:'M3 5h18v14H3z M3 6l9 7 9-7',
  card:'M3 5h18v14H3z M7 10h4v4H7z M14 10h4 M14 14h4',
  shirt:'M8 3l4 3 4-3 6 5-3 4-2-1v10H7V11l-2 1-3-4z',
  link:'M9 15l6-6 M9 17l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0 M13 15a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2',
  cup:'M4 5h13v10a5 5 0 0 1-13 0z M17 7h3a2 2 0 0 1 0 5h-3 M3 21h16',
  screen:'M3 4h18v12H3z M8 21h8 M12 16v5'
};
const orders = q('#order-form');

function show(id) {
  const dialog = q('#' + id);
  if (dialog && !dialog.open) dialog.showModal();
}
document.querySelectorAll('[data-open]').forEach(button => button.onclick = () => show(button.dataset.open));
document.querySelectorAll('dialog .close').forEach(button => button.onclick = () => button.closest('dialog').close());
function icon(type) {
  const node = make('span', '', 'icon');
  node.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[type] + '"/></svg>';
  return node;
}
const serviceRequest = api('./services.json').then(services => {
  const filters = q('#filters'), cards = q('#cards'), select = q('select', orders);
  select.append(new Option('Choose a service', ''));
  for (const [name] of services) select.append(new Option(name, name));
  const categories = ['All services', ...new Set(services.map(item => item[1]))];
  function render(category) {
    for (const button of filters.children) button.setAttribute('aria-pressed', String(button.textContent === category));
    const visible = services.filter(item => category === 'All services' || item[1] === category);
    cards.replaceChildren(...visible.map(([name, group, type]) => {
      const card = make('button', '', 'card');
      card.append(icon(type), make('b', name), make('small', 'Request a quote'));
      card.onclick = () => { select.value = name; show('order'); };
      return card;
    }));
  }
  for (const category of categories) {
    const button = make('button', category);
    button.onclick = () => render(category);
    filters.append(button);
  }
  render(categories[0]);
});
serviceRequest.catch(err => q('#cards').textContent = err.message);
document.querySelectorAll('[data-service]').forEach(button => {
  button.addEventListener('click', async () => {
    try {
      await serviceRequest;
      const select = q('select', orders);
      select.value = button.dataset.service;
      if (!select.value) throw new Error('Choose a service in the order form.');
      show('order');
    } catch (error) { show('order'); q('.status', orders).textContent = error.message; }
  });
});
const installButton = q('#install-app');
let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
window.addEventListener('appinstalled', () => { installPrompt = undefined; installButton.hidden = true; });
installButton.onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = undefined;
  installButton.hidden = true;
};
function showConnection() { q('#offline-notice').hidden = navigator.onLine; }
window.addEventListener('online', showConnection);
window.addEventListener('offline', showConnection);
showConnection();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
const shortcut = new URLSearchParams(location.search).get('open');
if (shortcut === 'order' || shortcut === 'messages') show(shortcut);

orders.addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(orders);
  const message = ['Rahma Enterprise quote request', 'Service: ' + form.get('service'), 'Name: ' + form.get('name'), 'Phone: ' + form.get('phone'), 'Quantity: ' + form.get('quantity'), 'Details: ' + form.get('details')].join('\n');
  location.href = 'https://wa.me/23276705726?text=' + encodeURIComponent(message);
});

const quickMessage = q('#quick-message');
if (quickMessage) quickMessage.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(quickMessage);
  const name = String(fields.get('name') || '').trim();
  const note = String(fields.get('message') || '').trim();
  if (!name || !note) { return; }
  const message = ['Hello Rahma Enterprise!', 'Name: ' + name, note].join('\n');
  location.href = 'https://wa.me/23276705726?text=' + encodeURIComponent(message);
});
