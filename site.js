(() => {
  const root = document.documentElement;
  const motion = document.querySelector('.motion');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  function setMotion(still) {
    root.classList.toggle('still', still);
    motion.querySelector('use').setAttribute('href', still ? '#play' : '#pause');
    motion.setAttribute('aria-label', still ? 'Play animations' : 'Pause animations');
    document.dispatchEvent(new Event('motionchange'));
  }
  motion.hidden = false;
  motion.addEventListener('click', () => setMotion(!root.classList.contains('still')));
  preference.addEventListener('change', () => setMotion(preference.matches));
  setMotion(preference.matches);

  const canvas = document.querySelector('.stars');
  const ctx = canvas.getContext('2d');
  function drawSky() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    let seed = 317;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    for (let i = 0; i < (width * height) / 1240; i++) {
      const x = width * random(),
        y = height * random(),
        r = 0.28 + 1.07 * random() ** 4;
      ctx.globalAlpha = 0.28 + 0.69 * random();
      ctx.fillStyle = i % 3 === 0 ? '#b4a4ff' : '#eae5ff';
      if (r > 1.1) {
        ctx.shadowBlur = 7;
        ctx.shadowColor = '#a18bff';
      } else ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  new ResizeObserver(drawSky).observe(canvas);
})();

(() => {
  const root = document.documentElement;
  const menu = document.querySelector('.menu');
  const header = document.querySelector('header');
  const links = [...document.querySelectorAll('nav a')];
  const sections = links.map((a) => document.querySelector(a.hash));
  const contact = document.getElementById('contact');
  const scene = document.querySelector('.scene');

  function toggleMenu(open) {
    root.classList.toggle('expanded', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.addEventListener('click', () => {
    const open = !root.classList.contains('expanded');
    toggleMenu(open);
    if (open) links[0].focus({ preventScroll: true });
  });
  document.addEventListener('click', (e) => {
    if (!header.contains(e.target) || e.target.closest('a')) toggleMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('expanded')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin', (e) => {
    if (!header.contains(e.target)) toggleMenu(false);
  });
  matchMedia('(min-width: 761px)').addEventListener('change', () => toggleMenu(false));

  let active = 0;
  function updateHeader() {
    header.classList.toggle('scrolled', window.scrollY > 26);
    if (scrollY < innerHeight + 200 && !root.classList.contains('still')) {
      scene.style.setProperty('--drift', Math.max(0, scrollY) * 0.125 + 'px');
    }
    const top = Math.min(innerHeight * 0.32, 230);
    let index = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= top) index = i;
    });
    if (contact.getBoundingClientRect().top < innerHeight * 0.56) index = -1;
    if (index !== active) {
      links[active]?.removeAttribute('aria-current');
      links[index]?.setAttribute('aria-current', 'location');
      active = index;
    }
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });
  window.addEventListener('resize', updateHeader);
  const reveal = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('pending');
          reveal.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px 3% 0px' }
  );
  document.querySelectorAll('.reveal').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add('pending');
    reveal.observe(el);
  });
  const process = document.querySelector('#process');
  function showProcess() {
    if (location.hash === '#process') process.open = true;
  }
  showProcess();
  window.addEventListener('hashchange', showProcess);

  // An illustrative waveform. There is no microphone or account access.
  const wave = document.querySelector('.wave');
  for (let i = 0; i < 30; i++) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const points = [];
    for (let x = 0; x <= 420; x += 2) {
      const u = x / 420,
        t = i / 30;
      const envelope = Math.sin(u * Math.PI) ** 2;
      const height = 47 * Math.sin(15 * u + t * 3.1) * Math.cos(4 * u + t * 2.5) * envelope;
      points.push(x + ',' + (59 + height).toFixed(1));
    }
    path.setAttribute('d', 'M' + points.join(' '));
    path.setAttribute('stroke', 'url(#spectrum)');
    path.setAttribute('opacity', 0.48);
    path.setAttribute('stroke-width', '1.1');
    path.style.animationDelay = -i * 0.033 + 's';
    wave.appendChild(path);
  }
  const waveObserver = new IntersectionObserver(([entry]) => {
    for (const path of wave.querySelectorAll('path'))
      path.style.animationPlayState = entry.isIntersecting ? 'running' : 'paused';
  });
  waveObserver.observe(wave);

  const workflows = {
    support: [
      [
        '“Where’s my order?”',
        'Start a voice session',
        'LiveKit connects the browser to the Python agent. Speech recognition turns the question into text, and the agent identifies an order lookup request.',
      ],
      [
        '“The headphones I ordered yesterday.”',
        'Find the right order',
        'The agent calls an order lookup tool with the signed-in customer’s context. Supabase limits the results to orders that account can access.',
      ],
      [
        '“Your headphones are out for delivery.”',
        'Respond or escalate',
        'The agent turns the order status into a spoken reply. If the customer needs more help, it can open a ticket and pass the issue to a person.',
      ],
    ],
    booking: [
      [
        '“Can I book a consultation?”',
        'Identify the service',
        'The agent checks the service list and keeps the selection in the conversation so the customer can give the date and time separately.',
      ],
      [
        '“What’s open on Wednesday?”',
        'Check availability',
        'A Python tool checks the schedule for that service and date. The agent can offer available times without asking for the service again.',
      ],
      [
        '“Yes, book 11:30.”',
        'Validate the booking',
        'The booking tool checks that the time is still open before saving the appointment to PostgreSQL. If the slot has filled up, the agent needs to offer another time.',
      ],
    ],
  };
  const dialog = document.querySelector('dialog');
  const stepBar = dialog.querySelector('.steps');
  const next = dialog.querySelector('.next');
  let workflow, step;
  function showStep(index) {
    step = index;
    const [quote, heading, text] = workflow[step];
    dialog.querySelector('blockquote').textContent = quote;
    dialog.querySelector('h3').textContent = heading;
    dialog.querySelector('.explanation p').textContent = text;
    [...stepBar.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === step)));
    next.querySelector('span').textContent = step === workflow.length - 1 ? 'Finish' : 'Next step';
  }
  document.querySelectorAll('[data-case]').forEach((button) => {
    button.addEventListener('click', () => {
      workflow = workflows[button.dataset.case];
      dialog.querySelector('h2').textContent = button.closest('article').querySelector('h3').textContent;
      stepBar.replaceChildren();
      workflow.forEach((_, i) => {
        const tab = document.createElement('button');
        tab.textContent = 'Step ' + (i + 1);
        tab.addEventListener('click', () => showStep(i));
        stepBar.appendChild(tab);
      });
      showStep(0);
      dialog.showModal();
      dialog.scrollTop = 0;
    });
  });
  next.addEventListener('click', () =>
    step === workflow.length - 1 ? dialog.close() : showStep(step + 1)
  );
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('.dismiss,.discuss')) dialog.close();
  });
  const copy = document.querySelector('.copy');
  const feedback = document.querySelector('.mail [role=status]');
  let clearMessage;
  copy.addEventListener('click', async () => {
    const email = document.querySelector('.mail a').textContent.trim();
    try {
      await navigator.clipboard.writeText(email);
      feedback.textContent = 'Email address copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.mail a'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = 'Address selected. Use Copy to save it.';
    }
    clearTimeout(clearMessage);
    clearMessage = setTimeout(() => {
      feedback.textContent = '';
    }, 3300);
  });
  document.querySelector('#year').textContent = new Date().getFullYear();
})();
