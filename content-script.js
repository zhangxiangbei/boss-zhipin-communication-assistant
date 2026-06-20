(() => {
  if (globalThis.__bossJobBatchOpenerLoaded) return;
  globalThis.__bossJobBatchOpenerLoaded = true;

  const LIST_ROOT_SELECTORS = [
    '.job-list-box',
    '.job-list-container .job-list-box',
    '.job-list-container',
    '.job-list-content',
    '.job-list',
    '.job-list-container ul',
    '.search-job-result .job-list-box',
    '.search-job-result'
  ];

  const JOB_LINK_SELECTOR = [
    '.job-card-wrapper a.job-card-left[href*="/job_detail/"]',
    '.job-card-wrapper a.job-info[href*="/job_detail/"]',
    '.job-card-wrapper a[href*="/job_detail/"]',
    '.job-card-box a[href*="/job_detail/"]',
    '.job-list-card a[href*="/job_detail/"]',
    '.job-item a[href*="/job_detail/"]',
    'li a.job-card-left[href*="/job_detail/"]',
    'li a.job-info[href*="/job_detail/"]',
    'a[href*="/job_detail/"]'
  ].join(',');

  const SEARCH_INPUT_SELECTORS = [
    'input[name="query"]',
    'input[ka="search-job-query"]',
    'input.ipt-search',
    '.search-input-box input',
    'input[placeholder*="搜索职位"]',
    'input[placeholder*="职位"]'
  ];

  const NEXT_PAGE_SELECTORS = [
    'a[ka="page-next"]',
    '.options-pages a:has(.ui-icon-arrow-right)',
    '.page a:has(.ui-icon-arrow-right)'
  ];

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function t(key, substitutions) {
    return chrome.i18n.getMessage(key, substitutions) || key;
  }

  function normalizeUrl(href) {
    try {
      const url = new URL(href, location.origin);
      if (url.origin !== location.origin || !url.pathname.includes('/job_detail/')) return '';
      return url.toString();
    } catch {
      return '';
    }
  }

  function visible(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
  }

  function findListRoot() {
    for (const selector of LIST_ROOT_SELECTORS) {
      const roots = [...document.querySelectorAll(selector)];
      const root = roots.find((candidate) => {
        if (!visible(candidate)) return false;
        const links = [...candidate.querySelectorAll('a[href*="/job_detail/"]')].filter(visible);
        return links.length >= 2;
      });
      if (root) return root;
    }
    return null;
  }

  function findSearchQuery() {
    for (const selector of SEARCH_INPUT_SELECTORS) {
      const input = document.querySelector(selector);
      if (input && typeof input.value === 'string' && input.value.trim()) return input.value.trim();
    }
    return new URL(location.href).searchParams.get('query') || '';
  }

  function readText(element) {
    return (element?.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function collectJobs() {
    const root = findListRoot();
    const allDetailLinks = [...document.querySelectorAll('a[href*="/job_detail/"]')].filter(visible);
    const links = root
      ? [...root.querySelectorAll('a[href*="/job_detail/"]')]
      : allDetailLinks.filter((link) => {
        const rect = link.getBoundingClientRect();
        return rect.left < window.innerWidth * 0.52;
      });

    if (!root && links.length < 2) {
      return { root: null, jobs: [], totalDetailLinks: allDetailLinks.length };
    }

    const seen = new Set();
    const jobs = [];
    for (const link of links) {
      const url = normalizeUrl(link.href || link.getAttribute('href'));
      if (!url || seen.has(url)) continue;

      const card = link.closest('.job-card-wrapper, .job-card-box, .job-list-card, .job-card, .job-item, li') || link;
      if (!visible(card)) continue;

      const titleElement = card.querySelector('.job-name, .job-title, [class*="job-name"], [class*="jobName"], h3, h4');
      const companyElement = card.querySelector('.company-name, [class*="company-name"]');
      const salaryElement = card.querySelector('.salary, [class*="salary"]');
      const title = readText(titleElement) || readText(link).split(' ')[0] || t('unnamedJob');

      seen.add(url);
      jobs.push({
        url,
        title,
        company: readText(companyElement),
        salary: readText(salaryElement),
        card
      });
    }

    return { root: root || document.scrollingElement, jobs, totalDetailLinks: allDetailLinks.length };
  }

  function publicJob(job) {
    return {
      url: job.url,
      title: job.title,
      company: job.company,
      salary: job.salary
    };
  }

  function pageSnapshot() {
    const { jobs, totalDetailLinks } = collectJobs();
    return {
      supported: location.hostname === 'www.zhipin.com' && location.pathname === '/web/geek/jobs',
      pageUrl: location.href,
      query: findSearchQuery(),
      count: jobs.length,
      totalDetailLinks,
      preview: jobs.slice(0, 6).map(publicJob)
    };
  }

  function clickCardWithoutOpeningLink(card) {
    const target = card.querySelector('.job-card-body') || card;
    target.scrollIntoView({ block: 'center', behavior: 'auto' });
    target.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window
    }));
  }

  function findVisibleClickableByText(text) {
    const candidates = [...document.querySelectorAll('button, a, [role="button"], .btn')];
    return candidates.find((candidate) => visible(candidate) && readText(candidate) === text) || null;
  }

  async function waitForClickableByText(text, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const candidate = findVisibleClickableByText(text);
      if (candidate) return candidate;
      await wait(200);
    }
    return null;
  }

  async function communicateWithJob(job) {
    clickCardWithoutOpeningLink(job.card);
    await wait(900);

    const communicateButton = await waitForClickableByText('立即沟通', 6000);
    if (!communicateButton) {
      const existingConversation = ['继续沟通', '查看沟通', '已沟通']
        .map(findVisibleClickableByText)
        .find(Boolean);
      if (existingConversation) {
        return {
          ok: false,
          skip: true,
          job: publicJob(job),
          error: t('alreadyCommunicatedSkipped')
        };
      }
      return {
        ok: false,
        skip: true,
        job: publicJob(job),
        error: t('communicateButtonMissing')
      };
    }

    communicateButton.click();
    const stayButton = await waitForClickableByText('留在此页', 8000);
    if (!stayButton) {
      return {
        ok: false,
        job: publicJob(job),
        error: t('stayButtonMissingPaused')
      };
    }

    stayButton.click();
    await wait(500);
    return {
      ok: true,
      communicated: true,
      stayedOnPage: true,
      job: publicJob(job)
    };
  }

  function scrollList(root) {
    const candidates = [root, root.parentElement, document.scrollingElement].filter(Boolean);
    for (const candidate of candidates) {
      if (candidate.scrollHeight <= candidate.clientHeight + 20) continue;
      const before = candidate.scrollTop;
      candidate.scrollBy({ top: Math.max(600, candidate.clientHeight * 0.85), behavior: 'auto' });
      if (candidate.scrollTop !== before) return true;
    }
    window.scrollBy({ top: 900, behavior: 'auto' });
    return true;
  }

  function findNextPageButton() {
    for (const selector of NEXT_PAGE_SELECTORS) {
      const buttons = [...document.querySelectorAll(selector)];
      const button = buttons.find((candidate) => {
        const stateText = [
          candidate.className,
          candidate.parentElement?.className,
          candidate.getAttribute('aria-disabled')
        ].join(' ');
        return visible(candidate) && !/disabled|true/.test(stateText);
      });
      if (button) return button;
    }
    return null;
  }

  async function nextJob(seenUrls) {
    const processed = new Set(seenUrls || []);
    let result = collectJobs();
    let job = result.jobs.find((candidate) => !processed.has(candidate.url));

    if (job) {
      return communicateWithJob(job);
    }

    if (result.root) {
      scrollList(result.root);
      await wait(1200);
      result = collectJobs();
      job = result.jobs.find((candidate) => !processed.has(candidate.url));
      if (job) {
        return communicateWithJob(job);
      }
    }

    const nextButton = findNextPageButton();
    if (nextButton) {
      nextButton.click();
      await wait(2200);
      result = collectJobs();
      job = result.jobs.find((candidate) => !processed.has(candidate.url));
      if (job) {
        return communicateWithJob(job);
      }
    }

    return {
      ok: false,
      exhausted: true,
      available: result.jobs.length,
      error: result.root ? t('noNewJobLinks') : t('jobListMissing')
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const handle = async () => {
      if (message.type === 'PING') return { ok: true };
      if (message.type === 'SCAN_PAGE') return { ok: true, snapshot: pageSnapshot() };
      if (message.type === 'COMMUNICATE_NEXT') return nextJob(message.seenUrls);
      return { ok: false, error: t('unknownMessage') };
    };

    handle().then(sendResponse).catch((error) => {
      sendResponse({ ok: false, error: error.message || String(error) });
    });
    return true;
  });
})();
