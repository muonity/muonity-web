'use strict';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];

function navigation() {
  const button = $('.menu');
  const bar = $('.bar');
  const open = () => button.getAttribute('aria-expanded') === 'true';
  function toggle(value) {
    button.setAttribute('aria-expanded', String(value));
    button.setAttribute('aria-label', value ? 'Zavřít navigaci' : 'Otevřít navigaci');
  }

  const narrow = matchMedia('(max-width: 900px)');
  function layout() {
    button.hidden = !narrow.matches;
    toggle(false);
  }
  layout();
  narrow.addEventListener('change', layout);
  button.addEventListener('click', () => toggle(!open()));
  document.addEventListener('click', event => {
    if (open() && !button.contains(event.target)) toggle(false);
  });
  document.addEventListener('focusin', event => {
    if (open() && !bar.contains(event.target)) toggle(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open()) {
      toggle(false);
      button.focus();
    }
  });

  const links = all('.bar a[href^="#"]:not(.brand)');
  const sections = links.map(a => $(a.hash));
  if (!links.length) return;
  let active;
  function showSection() {
    const line = bar.offsetHeight + Math.min(innerHeight * 0.3, 240);
    const i = sections.reduce((last, el, j) => el.getBoundingClientRect().top <= line ? j : last, 0);
    if (i !== active) {
      links[active]?.removeAttribute('aria-current');
      links[i].setAttribute('aria-current', 'location');
      active = i;
    }
  }
  showSection();
  window.addEventListener('scroll', showSection, {passive:true});
  window.addEventListener('resize', showSection);
}

function gallery() {
  const images = all('.photos picture');
  const labels = ['Frézování tvarové plochy', 'Měření dotykovou sondou', 'Frézované oběžné kolo'];
  const markers = all('.meter i');
  let current = 0;
  function slide(offset) {
    current = (current + offset + images.length) % images.length;
    images.forEach((image, i) => {
      image.classList.toggle('shown', current === i);
      markers[i].classList.toggle('active', current === i);
    });
    $('.meter b').textContent = String(current + 1).padStart(2, '0');
    $('.gallery .sr').textContent = `Ilustrace ${current + 1} ze ${images.length}. ${labels[current]}.`;
  }
  $('.gallery').hidden = false;
  $('.next').addEventListener('click', () => slide(1));
  $('.previous').addEventListener('click', () => slide(-1));
  $('.gallery').addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') slide(-1);
    if (e.key === 'ArrowRight') slide(1);
  });
  slide(0);
}

function inquiries(form) {
  const send = form.querySelector('button');
  const status = form.querySelector('.status');
  const fields = [...form.querySelectorAll('.fields input:not([name="_gotcha"]), select, textarea')];
  const code = form.dataset.code;
  function report(message = '', state = '') {
    status.dataset.state = state;
    status.textContent = message;
  }

  function problem(field) {
    const value = field.value.trim();
    if (field.required && !value) return field.name === 'tema' ? 'Vyberte prosím téma.' : 'Vyplňte prosím toto pole.';
    if (field.name === 'email' && (field.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(value)))
      return 'Zadejte platnou e-mailovou adresu.';
    if (field.name === 'telefon' && value &&
        (!/^\+?[\d\s().-]+$/.test(value) || !/^[0-9]{6,15}$/.test(value.replace(/\D/g,''))))
      return 'Zkontrolujte telefonní číslo včetně předvolby.';
    if (!field.validity.valid) return 'Zkontrolujte prosím zadanou hodnotu.';
    return '';
  }

  for (const field of fields) {
    const msg = document.createElement('small');
    msg.id = 'error-' + field.name;
    msg.className = 'error';
    msg.hidden = true;
    field.after(msg);
    field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'),msg.id].filter(Boolean).join(' '));
    field.addEventListener('input', () => {
      if (field.hasAttribute('aria-invalid')) validate(field);
      if (status.textContent && !send.disabled) report();
    });
  }
  function validate(field) {
    const msg = $('#error-' + field.name);
    const reason = problem(field);
    msg.hidden = !reason;
    msg.textContent = reason;
    if (reason) field.setAttribute('aria-invalid','true');
    else field.removeAttribute('aria-invalid');
    return !reason;
  }
  for (const link of all('a[data-topic]')) {
    link.addEventListener('click', () => {
      if (send.disabled) return;
      const select = form.elements.tema;
      const choice = [...select.options].find(o => o.dataset.key === link.dataset.topic);
      if (choice) { select.value = choice.value; validate(select); report(); }
    });
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    if (form.elements._gotcha.value) {
      report('Odeslání se nezdařilo. Zkuste přímý kontakt e-mailem.', 'error');
      return;
    }
    const invalid = fields.filter(f => !validate(f));
    if (invalid.length) {
      report('Zkontrolujte označená pole.', 'error');
      invalid[0].focus();
      return;
    }
    if (!code) {
      report('Údaje jsou vyplněné správně. Toto je pouze náhled, zpráva se neodeslala.', 'preview');
      return;
    }
    const body = new FormData(form);
    for (const field of fields) body.set(field.name, field.value.trim());
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    send.disabled = true;
    fields.forEach(f => f.disabled = true);
    report('Odesílám zprávu…');
    try {
      const response = await fetch('https://form.taxi/s/' + encodeURIComponent(code), {
        method:'POST', headers:{Accept:'application/json'}, credentials:'omit', redirect:'error',
        signal:controller.signal, body
      });
      if (response.status !== 200 || (await response.json()).success !== true) throw Error();
      report('Děkuji. Služba Form.taxi přijala zprávu k doručení.', 'success');
      form.reset();
    } catch {
      report('Přijetí zprávy se nepodařilo potvrdit. Text zůstal ve formuláři. Můžete mi napsat přímo na uvedený e-mail.', 'error');
    } finally {
      clearTimeout(timeout);
      fields.forEach(f => f.disabled = false);
      send.disabled = false;
    }
  });
  form.noValidate = true;
  send.disabled = false;
}

navigation();
if ($('.gallery')) gallery();
if ($('#dotaz')) inquiries($('#dotaz'));
