const menuButton = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('.site-nav');
const themeButton = document.querySelector('.theme-toggle');
const themeIcon = document.querySelector('.theme-icon');
const themeMeta = document.querySelector('meta[name="theme-color"]');
const themeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function resolvedTheme() {
  return document.documentElement.dataset.theme || (themeQuery.matches ? 'dark' : 'light');
}

function updateThemeButton() {
  const dark = resolvedTheme() === 'dark';
  themeIcon.textContent = dark ? '☀' : '☾';
  themeButton.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  themeButton.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
  themeMeta.content = dark ? '#0b1220' : '#f7f9fc';
}

try {
  const savedTheme = localStorage.getItem('jobbridge-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
} catch (_) {
  // The operating-system theme remains available when browser storage is disabled.
}
updateThemeButton();

themeButton.addEventListener('click', () => {
  const nextTheme = resolvedTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = nextTheme;
  try { localStorage.setItem('jobbridge-theme', nextTheme); } catch (_) { /* Theme still changes for this visit. */ }
  updateThemeButton();
});

themeQuery.addEventListener?.('change', () => {
  if (!document.documentElement.dataset.theme) updateThemeButton();
});

menuButton.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Open navigation' : 'Close navigation');
  siteNav.classList.toggle('open', !isOpen);
});

siteNav.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
    siteNav.classList.remove('open');
  });
});

const searchInput = document.querySelector('#role-search');
const searchButton = document.querySelector('#role-search-button');
const searchStatus = document.querySelector('#search-status');
const noResults = document.querySelector('#no-results');
const roleList = document.querySelector('#role-list');
const databaseStatus = document.querySelector('#database-status');
let activeFilter = 'all';

if (roleList && searchInput && searchButton && searchStatus && noResults) {
  const savedStorageKey = 'jobbridge-saved-examples';
  let savedJobIds = [];
  let currentUser = null;
  let databaseClient = null;
  let usingDatabase = false;

  function setDatabaseStatus(message, isError = false) {
    if (!databaseStatus) return;
    databaseStatus.textContent = message;
    databaseStatus.dataset.error = String(isError);
  }

  function getSavedJobIds() {
    try {
      const saved = JSON.parse(localStorage.getItem(savedStorageKey) || '[]');
      if (!Array.isArray(saved) || !saved.every((id) => typeof id === 'string')) {
        throw new Error('Saved role data has an invalid format.');
      }
      return saved.map((id) => fallbackJobs.find((job) => job.id === id || job.legacyId === id)?.id || id);
    } catch (error) {
      setDatabaseStatus(`Could not read saved roles from this browser: ${error.message}`, true);
      return [];
    }
  }

  function syncSavedButton(button, saved) {
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', `${saved ? 'Remove saved' : 'Save'} ${button.dataset.roleName || 'role'}`);
    button.textContent = saved ? '♥' : '♡';
  }

  function filterRoles() {
    const query = searchInput.value.trim().toLowerCase();
    const roles = [...roleList.querySelectorAll('.role-card')];
    let visibleCount = 0;
    roles.forEach((role) => {
      const searchableText = role.dataset.role || '';
      const matchesText = !query || searchableText.includes(query);
      const matchesFilter = activeFilter === 'all' || searchableText.split(/\s+/).includes(activeFilter);
      role.hidden = !(matchesText && matchesFilter);
      if (!role.hidden) visibleCount += 1;
    });
    noResults.hidden = visibleCount > 0;
    searchStatus.textContent = query || activeFilter !== 'all'
      ? `${visibleCount} ${usingDatabase ? 'role' : 'illustrative role example'}${visibleCount === 1 ? '' : 's'} shown`
      : usingDatabase ? 'Showing roles from the database' : 'Showing illustrative role examples';
  }

  function createRoleCard(job, index) {
    const card = document.createElement('article');
    card.className = 'role-card';
    card.dataset.jobId = job.id;
    card.dataset.role = [job.title, job.category, job.work_mode, job.location, ...(job.skills || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const icon = document.createElement('div');
    icon.className = `role-icon ${['role-violet', 'role-mint', 'role-amber'][index % 3]}`;
    icon.textContent = job.company_initial || job.company.charAt(0).toUpperCase();
    card.append(icon);

    const body = document.createElement('div');
    body.className = 'role-body';
    const type = document.createElement('span');
    type.className = 'role-type';
    type.textContent = `${job.is_example ? 'EXAMPLE ROLE' : 'ROLE'} · ${job.work_mode.replace('_', ' ').toUpperCase()}`;
    const title = document.createElement('h3');
    title.textContent = job.title;
    const companyLocation = document.createElement('p');
    companyLocation.append(document.createTextNode(job.company));
    const separator = document.createElement('span');
    separator.textContent = ' · ';
    companyLocation.append(separator, document.createTextNode(job.location));

    const tags = document.createElement('div');
    tags.className = 'role-tags';
    (job.skills || []).forEach((skill) => {
      const tag = document.createElement('span');
      tag.textContent = skill;
      tags.append(tag);
    });
    body.append(type, title, companyLocation, tags);
    card.append(body);

    const saveButton = document.createElement('button');
    saveButton.className = 'role-save';
    saveButton.type = 'button';
    saveButton.dataset.roleName = job.title;
    syncSavedButton(saveButton, savedJobIds.includes(job.id));
    card.append(saveButton);
    return card;
  }

  function renderRoles(jobs) {
    roleList.querySelectorAll('.role-card').forEach((card) => card.remove());
    jobs.forEach((job, index) => roleList.insertBefore(createRoleCard(job, index), noResults));
    filterRoles();
  }

  function bindSaveButtons() {
    roleList.querySelectorAll('.role-save').forEach((button) => {
      if (button.dataset.bound === 'true') return;
      button.dataset.bound = 'true';
      const card = button.closest('.role-card');
      const jobId = card.dataset.jobId || card.dataset.role;
      button.dataset.roleName ||= card.querySelector('h3').textContent;
      syncSavedButton(button, savedJobIds.includes(jobId));

      button.addEventListener('click', async () => {
        const currentlySaved = savedJobIds.includes(jobId);
        button.disabled = true;
        try {
          if (usingDatabase) {
            const result = currentlySaved
              ? await databaseClient.from('saved_roles').delete().eq('user_id', currentUser.id).eq('job_id', jobId)
              : await databaseClient.from('saved_roles').insert({ user_id: currentUser.id, job_id: jobId });
            if (result.error) throw new Error(result.error.message);
          } else {
            const nextSavedJobIds = currentlySaved
              ? savedJobIds.filter((id) => id !== jobId)
              : [...savedJobIds, jobId];
            localStorage.setItem(savedStorageKey, JSON.stringify(nextSavedJobIds));
          }

          savedJobIds = currentlySaved
            ? savedJobIds.filter((id) => id !== jobId)
            : [...savedJobIds, jobId];
          syncSavedButton(button, !currentlySaved);
          setDatabaseStatus(usingDatabase
            ? `${currentlySaved ? 'Removed' : 'Saved'} “${button.dataset.roleName}” to your database.`
            : 'Database not configured; saved roles are stored only in this browser.');
        } catch (error) {
          setDatabaseStatus(`Could not save this role: ${error.message}`, true);
        } finally {
          button.disabled = false;
        }
      });
    });
  }

  const fallbackJobs = [...roleList.querySelectorAll('.role-card')].map((card) => ({
    id: card.dataset.jobId || card.dataset.role,
    legacyId: card.dataset.role,
    title: card.querySelector('h3').textContent,
    company: card.querySelector('.role-body > p').textContent.split('·')[0].trim(),
    location: card.querySelector('.role-body > p').textContent.split('·').pop().trim(),
    work_mode: card.querySelector('.role-type').textContent.split('·').pop().trim().toLowerCase(),
    category: card.dataset.role.split(' ').find((word) => ['design', 'data'].includes(word)) || 'other',
    skills: [...card.querySelectorAll('.role-tags span')].map((tag) => tag.textContent),
    company_initial: card.querySelector('.role-icon').textContent.trim(),
    is_example: true,
  }));
  savedJobIds = getSavedJobIds();
  bindSaveButtons();

  searchButton.addEventListener('click', filterRoles);
  searchInput.addEventListener('input', filterRoles);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') filterRoles();
  });
  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelector('.filter-chip.active')?.classList.remove('active');
      chip.classList.add('active');
      activeFilter = chip.dataset.filter;
      filterRoles();
    });
  });
  document.querySelector('#clear-search')?.addEventListener('click', () => {
    searchInput.value = '';
    activeFilter = 'all';
    document.querySelector('.filter-chip.active')?.classList.remove('active');
    document.querySelector('[data-filter="all"]')?.classList.add('active');
    filterRoles();
    searchInput.focus();
  });

  async function loadDatabaseRoles() {
    const config = window.jobBridgeSupabaseConfig;
    if (!config || !config.url || !config.anonKey) {
      setDatabaseStatus('Database not configured; showing illustrative roles. Saves stay in this browser.');
      return;
    }
    if (!window.supabase?.createClient) {
      setDatabaseStatus('Supabase client did not load. Check the network connection and reload.', true);
      return;
    }

    try {
      databaseClient = window.supabase.createClient(config.url, config.anonKey);
      const sessionResult = await databaseClient.auth.getSession();
      if (sessionResult.error) throw new Error(sessionResult.error.message);
      let session = sessionResult.data.session;
      if (!session) {
        const signInResult = await databaseClient.auth.signInAnonymously();
        if (signInResult.error) throw new Error(signInResult.error.message);
        session = signInResult.data.session;
      }
      if (!session) throw new Error('Anonymous sign-in did not return a session.');
      currentUser = session.user;

      const [jobsResult, savedResult] = await Promise.all([
        databaseClient.from('jobs')
          .select('id, title, company, location, work_mode, category, skills, company_initial, is_example')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        databaseClient.from('saved_roles').select('job_id').eq('user_id', currentUser.id),
      ]);
      if (jobsResult.error) throw new Error(jobsResult.error.message);
      if (savedResult.error) throw new Error(savedResult.error.message);
      if (!jobsResult.data.length) {
        setDatabaseStatus('The database is connected, but it contains no active roles.', true);
        return;
      }

      savedJobIds = savedResult.data.map((record) => record.job_id);
      usingDatabase = true;
      renderRoles(jobsResult.data);
      bindSaveButtons();
      setDatabaseStatus('Connected to the roles database. Saved roles sync to this anonymous browser session.');
    } catch (error) {
      setDatabaseStatus(`Could not load roles from Supabase: ${error.message}. Showing built-in examples; saves stay in this browser.`, true);
    }
  }

  loadDatabaseRoles();
}

document.querySelectorAll('.icon-action, .save-btn').forEach((button) => {
  button.addEventListener('click', () => {
    const saved = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(saved));
    button.classList.toggle('saved', saved);
    button.textContent = saved ? '♥' : '♡';
    if (button.classList.contains('save-btn')) {
      button.setAttribute('aria-label', `${saved ? 'Saved' : 'Save'} illustrative opportunity`);
    }
  });
});

document.querySelectorAll('.faq-list details').forEach((item) => {
  item.addEventListener('toggle', () => {
    const icon = item.querySelector('summary span');
    if (icon) icon.textContent = item.open ? '×' : '＋';
  });
});
