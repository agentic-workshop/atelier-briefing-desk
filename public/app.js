import { openDesk } from './runtime/client.js';
import { examples } from './examples.js';

const main = document.querySelector('#desk');
const addButton = document.querySelector('#open-submit');
const inboxTab = document.querySelector('#tab-inbox');
const historyTab = document.querySelector('#tab-history');
const queueTab = document.querySelector('#tab-queue');
const queueCount = document.querySelector('#queue-count');
const notice = document.querySelector('#notice');
const finishedBrief = document.querySelector('#finished-brief');
const finishedTitle = document.querySelector('#finished-title');
const openFinished = document.querySelector('#open-finished');
const dialog = document.querySelector('#submit-dialog');
const submitForm = document.querySelector('#submit-form');
const submitError = document.querySelector('#submit-error');
const submitButton = submitForm.querySelector('[type="submit"]');
const configRoot = new URL('./', import.meta.url);
const mediaRoot = new URL('./media/', configRoot);
const sampleSources = new URL('./sample-sources.html', configRoot);
const commentDrafts = new Map();
const unconfirmedSubmissions = new Map();
const consentedImages = new Set();
const activeMutations = new Set();
const localDates = new Intl.DateTimeFormat('en', { dateStyle: 'long' });
const localTimes = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

let desk;
let items = [];
let serializedItems;
const viewTabs = { inbox: inboxTab, history: historyTab, queue: queueTab };
const viewTitles = { inbox: 'Inbox', history: 'History', queue: 'Queue' };

let view = 'inbox';
let selectedStory;
let expandedQueueId;
let finishedStoryId;
let gesture;

function element(tag, className, content) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (content != null) result.textContent = content;
  return result;
}

function button(label, className = 'button') {
  const result = element('button', className, label);
  result.type = 'button';
  return result;
}

function dateLabel(value, full = false) {
  if (typeof value !== 'string' || !value) return '';
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(isDateOnly ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.getTime())) return '';
  return full && !isDateOnly ? localTimes.format(date) : localDates.format(date);
}

function dateElement(value, className, full = false) {
  const formatted = dateLabel(value, full);
  if (!formatted) return null;
  const time = element('time', className, formatted);
  time.dateTime = value;
  return time;
}

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    return null;
  }
  return null;
}

function localPath(value) {
  if (typeof value !== 'string' || !value.startsWith('./')) return null;
  try {
    const url = new URL(value, configRoot);
    return url.origin === configRoot.origin ? url : null;
  } catch {
    return null;
  }
}

function sourceUrl(value) {
  const local = localPath(value);
  if (local && local.pathname === sampleSources.pathname) return local;
  return httpsUrl(value);
}

function sourceLink(url, label) {
  const link = element('a', '', label);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-description', 'Opens in a new tab');
  return link;
}

function section(title) {
  const group = element('section', 'story-group');
  group.append(element('h2', '', title));
  return group;
}

function setNotice(message) {
  notice.textContent = message;
  notice.hidden = !message;
}

function clearFinished() {
  finishedStoryId = undefined;
  finishedBrief.hidden = true;
  finishedTitle.textContent = '';
}

function mutationMessage(error, fallback) {
  if (error?.status === 409) return 'This entry changed. Review the latest version and try again.';
  return fallback;
}

function statusLabel(status) {
  return {
    queued: 'Queued',
    researching: 'Under review',
    blocked: 'Needs source',
    ready: 'Incomplete brief',
  }[status] ?? 'Queued';
}

function isReady(item) {
  return item.status === 'ready' && item.headline && item.summary;
}

function readingItems() {
  return items.filter(item => view === 'history' || !isRead(item))
    .sort((first, second) => String(second.briefDate ?? second.createdAt ?? '')
      .localeCompare(String(first.briefDate ?? first.createdAt ?? '')));
}

function queuedItems() {
  return items.filter(item => !isReady(item));
}

function setView(next) {
  if (view === next && !selectedStory) return;
  selectedStory = undefined;
  expandedQueueId = undefined;
  if (next !== 'queue') clearFinished();
  view = next;
  setNotice('');
  render();
}

function isRead(item) {
  return item.read === true;
}

function renderReadActions(item, descriptionId) {
  const read = isRead(item);
  const actions = element('div', 'read-actions');
  const status = element('span', read ? 'read-state' : 'read-state unread', read ? 'Read' : 'Unread');
  status.id = `read-state-${item.id}`;
  const control = button(read ? 'Mark as unread' : 'Mark as read');
  control.id = `read-status-${item.id}`;
  control.disabled = activeMutations.has(item.id);
  control.setAttribute('aria-describedby', `${descriptionId} ${status.id}`);
  control.addEventListener('click', async () => {
    if (activeMutations.has(item.id)) return;
    const origin = view;
    const hadFocus = document.activeElement === control;
    const row = control.closest('.queue-item');
    const nextControl = row?.nextElementSibling?.querySelector('.read-actions button');
    const previousControl = row?.previousElementSibling?.querySelector('.read-actions button');
    activeMutations.add(item.id);
    control.disabled = true;
    try {
      const saved = await desk.update(item.id, { read: !read }, item.version);
      const displayed = items.find(candidate => candidate.id === item.id);
      if (displayed && saved?.version > displayed.version) {
        onChange(items.map(candidate => candidate.id === item.id ? saved : candidate));
      }
      setNotice(read ? 'Marked as unread.' : 'Marked as read.');
    } catch (error) {
      setNotice(mutationMessage(error, 'The read status could not be saved. Try again.'));
    } finally {
      activeMutations.delete(item.id);
      const restoreFocus = hadFocus && view === origin && document.activeElement === document.body;
      render();
      if (restoreFocus) {
        const target = document.getElementById(control.id)
          ?? document.getElementById(nextControl?.id)
          ?? document.getElementById(previousControl?.id)
          ?? main.querySelector('#desk-view-heading');
        target?.focus();
      }
    }
  });
  actions.append(status, control);
  return actions;
}

function openStory(id) {
  expandedQueueId = undefined;
  selectedStory = id;
  setNotice('');
  render();
  main.querySelector('#story-headline')?.focus();
}

function changeStory(offset, from = 'swipe') {
  const briefs = readingItems().filter(isReady);
  const current = briefs.findIndex(item => item.id === selectedStory);
  const next = briefs[current + offset];
  if (!next) return;
  setNotice('');
  selectedStory = next.id;
  render();
  const headline = main.querySelector('#story-headline');
  if (from === 'footer') {
    headline.scrollIntoView({ block: 'start' });
    headline.focus({ preventScroll: true });
    return;
  }
  const storyNav = main.querySelector('.story-nav');
  if (storyNav && storyNav.getBoundingClientRect().top < 0) storyNav.scrollIntoView({ block: 'start' });
  if (from !== 'toolbar') return;
  const repeat = main.querySelector(offset > 0 ? '#next-story' : '#previous-story');
  if (repeat && !repeat.disabled) repeat.focus({ preventScroll: true });
  else headline.focus({ preventScroll: true });
}

function storyNeighbors(position, count, from) {
  const previous = button();
  previous.id = from === 'toolbar' ? 'previous-story' : 'previous-story-footer';
  const previousArrow = element('span', 'story-arrow', '←');
  previousArrow.setAttribute('aria-hidden', 'true');
  previous.append(previousArrow, 'Previous');
  previous.disabled = position === 0;
  previous.addEventListener('click', () => changeStory(-1, from));
  const next = button('', 'button primary');
  next.id = from === 'toolbar' ? 'next-story' : 'next-story-footer';
  const nextArrow = element('span', 'story-arrow', '→');
  nextArrow.setAttribute('aria-hidden', 'true');
  next.append('Next', nextArrow);
  next.disabled = position === count - 1;
  next.addEventListener('click', () => changeStory(1, from));
  return [previous, next];
}

function renderNavigator(position, count) {
  const nav = element('nav', 'story-nav');
  nav.setAttribute('aria-label', 'Browse briefs');
  const [previous, next] = storyNeighbors(position, count, 'toolbar');
  const indicator = element('div', 'story-position', `Story ${position + 1} of ${count}`);
  indicator.setAttribute('aria-live', 'polite');
  if (count <= 8) {
    const dots = element('div', 'story-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < count; index++) {
      dots.append(element('span', index === position ? 'story-dot current' : 'story-dot'));
    }
    indicator.append(dots);
  }
  nav.append(previous, indicator, next);
  return nav;
}

function addImage(figure, url, alt) {
  const image = element('img');
  image.alt = alt;
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('error', () => {
    const message = element('p', 'notice', `Image unavailable. ${alt}`);
    image.replaceWith(message);
  }, { once: true });
  image.src = url.href;
  figure.prepend(image);
}

function renderImage(item) {
  if (!item || typeof item.alt !== 'string' || !item.alt.trim()) return null;
  const local = localPath(item.url);
  const bundled = local && local.pathname.startsWith(mediaRoot.pathname)
    && /\.(avif|gif|jpe?g|png|webp)$/i.test(local.pathname);
  const url = bundled ? local : httpsUrl(item.url);
  if (!url) return null;
  const figure = element('figure', 'inline-figure');
  if (item.caption) figure.append(element('figcaption', '', item.caption));
  if (bundled || consentedImages.has(url.href)) {
    addImage(figure, url, item.alt);
    return figure;
  }
  const placeholder = element('div', 'remote-image');
  const load = button(`Load image from ${url.hostname}`);
  placeholder.append(element('p', '', item.alt), load);
  load.addEventListener('click', () => {
    consentedImages.add(url.href);
    placeholder.remove();
    addImage(figure, url, item.alt);
  }, { once: true });
  figure.prepend(placeholder);
  return figure;
}

function renderFollowUps(item) {
  if (!Array.isArray(item.followUps) || item.followUps.length === 0) return null;
  const list = element('ul', 'follow-list');
  item.followUps.forEach((followUp, index) => {
    if (!followUp?.text) return;
    const row = element('li');
    const label = element('label');
    const input = element('input');
    input.type = 'checkbox';
    input.checked = followUp.done === true;
    input.disabled = activeMutations.has(item.id);
    input.id = `follow-up-${index}`;
    input.addEventListener('change', async () => {
      if (activeMutations.has(item.id)) {
        input.checked = followUp.done === true;
        return;
      }
      const focusId = input.id;
      activeMutations.add(item.id);
      list.querySelectorAll('input').forEach(checkbox => { checkbox.disabled = true; });
      try {
        const updated = item.followUps.map((current, currentIndex) => (
          currentIndex === index ? { ...current, done: input.checked } : current
        ));
        await desk.update(item.id, { followUps: updated }, item.version);
        setNotice(input.checked ? 'Follow-up marked complete.' : 'Follow-up reopened.');
      } catch (error) {
        setNotice(mutationMessage(error, 'The follow-up could not be saved.'));
      } finally {
        activeMutations.delete(item.id);
        const restoreFocus = selectedStory === item.id
          && (!document.activeElement || document.activeElement === document.body);
        render();
        if (restoreFocus) document.getElementById(focusId)?.focus({ preventScroll: true });
      }
    });
    label.append(input, element('span', '', followUp.text));
    row.append(label);
    list.append(row);
  });
  return list.childElementCount ? list : null;
}

function renderAssessment(item) {
  const assessment = item.assessment;
  const followUps = renderFollowUps(item);
  if (!assessment && !followUps) return null;
  const group = element('section', 'story-group');
  const heading = element('div', 'section-heading');
  heading.append(element('h2', '', 'Assessment'));
  if (assessment?.confidence) {
    heading.append(element('span', 'confidence', `Confidence · ${assessment.confidence}`));
  }
  group.append(heading);
  if (assessment?.finding) group.append(element('p', '', assessment.finding));
  const columns = element('div', 'assessment-columns');
  for (const [field, label] of [['why', 'Why it matters'], ['uncertainty', 'Uncertainty']]) {
    if (!assessment?.[field]) continue;
    const column = element('div', 'assessment-portion');
    column.append(element('h3', '', label), element('p', '', assessment[field]));
    columns.append(column);
  }
  if (columns.childElementCount) group.append(columns);
  if (followUps || assessment?.followUp) {
    const follow = element('div', 'follow-up');
    follow.append(element('h3', '', 'Follow-up'));
    if (assessment?.followUp) follow.append(element('p', '', assessment.followUp));
    if (followUps) follow.append(followUps);
    group.append(follow);
  }
  return group;
}

function renderSources(sources) {
  if (!Array.isArray(sources)) return null;
  const list = element('ul', 'source-list');
  for (const source of sources) {
    const url = sourceUrl(source?.url);
    if (!url) continue;
    const row = element('li');
    row.append(sourceLink(url, source.label || url.hostname || 'Source'));
    const date = dateElement(source.date, 'source-date');
    if (date) row.append(' · ', date);
    list.append(row);
  }
  if (!list.childElementCount) return null;
  const group = section('Sources');
  group.append(list);
  return group;
}

function renderDiscussion(item) {
  const group = section('Discussion');
  const comments = Array.isArray(item.comments) ? item.comments : [];
  if (comments.length) {
    const list = element('ol', 'comment-list');
    for (const comment of comments) {
      if (!comment?.text) continue;
      const row = element('li');
      const header = element('div', 'comment-meta');
      const author = comment.actor === 'dot' ? 'Dot' : 'You';
      header.append(element('strong', '', author));
      const date = dateElement(comment.createdAt, '', true);
      if (date) header.append(date);
      row.append(header, element('p', '', comment.text));
      list.append(row);
    }
    group.append(list);
  }

  const form = element('form', 'comment-form');
  const label = element('label', 'visually-hidden', 'Add a comment');
  const input = element('textarea');
  input.id = 'comment-text';
  label.htmlFor = input.id;
  input.placeholder = 'Add a comment or question';
  input.rows = 2;
  input.maxLength = 2000;
  input.required = true;
  input.value = commentDrafts.get(item.id) || '';
  input.addEventListener('input', () => commentDrafts.set(item.id, input.value));

  const send = element('button', 'button', 'Post comment');
  send.type = 'submit';
  send.disabled = activeMutations.has(item.id);
  form.append(label, input, send);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || activeMutations.has(item.id)) return;
    activeMutations.add(item.id);
    send.disabled = true;
    try {
      await desk.comment(item.id, message);
      if (commentDrafts.get(item.id)?.trim() === message) commentDrafts.delete(item.id);
      setNotice('Comment posted.');
    } catch {
      setNotice('The comment could not be posted. Your draft is still here.');
    } finally {
      activeMutations.delete(item.id);
      const restoreFocus = (!document.activeElement || document.activeElement === document.body)
        && (selectedStory === item.id || expandedQueueId === item.id);
      render();
      if (restoreFocus) main.querySelector('#comment-text')?.focus({ preventScroll: true });
    }
  });
  group.append(form);
  return group;
}

function attachSwipe(article) {
  article.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    if (event.target.closest('a, button, form, input, label, textarea')) return;
    gesture = { x: event.clientX, y: event.clientY };
  });
  article.addEventListener('pointercancel', () => { gesture = null; });
  article.addEventListener('pointerup', event => {
    const start = gesture;
    gesture = null;
    if (!start || event.pointerType !== 'touch' || !event.isPrimary) return;
    const horizontal = event.clientX - start.x;
    const vertical = event.clientY - start.y;
    if (Math.abs(horizontal) >= 56 && Math.abs(horizontal) > Math.abs(vertical) * 1.4) {
      changeStory(horizontal < 0 ? 1 : -1);
    }
  });
}

function renderArticle(item) {
  const article = element('article', 'story');
  article.setAttribute('aria-labelledby', 'story-headline');
  const meta = element('div', 'article-meta');
  const date = dateElement(item.briefDate || item.updatedAt || item.createdAt);
  if (date) meta.append(date);
  if (item.sample) meta.append(element('span', '', 'Sample brief'));
  const heading = element('h1', '', item.headline);
  heading.id = 'story-headline';
  heading.tabIndex = -1;
  if (meta.childElementCount) article.append(meta);
  article.append(heading, element('p', 'story-lead', item.summary));
  for (const image of Array.isArray(item.images) ? item.images : []) {
    const figure = renderImage(image);
    if (figure) article.append(figure);
  }
  const assessment = renderAssessment(item);
  const sources = renderSources(item.sources);
  if (assessment) article.append(assessment);
  if (sources) article.append(sources);
  article.append(renderDiscussion(item));
  attachSwipe(article);
  return article;
}

function renderBlank(title, explanation, showAdd = true) {
  const blank = element('section', 'blank-state');
  blank.append(viewHeading(title), element('p', '', explanation));
  if (showAdd) {
    const add = button('Add a source', 'button primary');
    add.addEventListener('click', openSubmit);
    blank.append(add);
  }
  return blank;
}

function viewHeading(title) {
  const heading = element('h1', '', title);
  heading.id = 'desk-view-heading';
  heading.tabIndex = -1;
  return heading;
}

function backToBriefs() {
  const back = button('', 'button reading-back');
  back.setAttribute('aria-label', `Back to ${viewTitles[view]}`);
  const arrow = element('span', 'story-arrow', '←');
  arrow.setAttribute('aria-hidden', 'true');
  back.append(arrow, viewTitles[view]);
  back.addEventListener('click', () => {
    const previousId = selectedStory;
    selectedStory = undefined;
    setNotice('');
    render();
    const target = document.getElementById(`open-story-${previousId}`) ?? main.querySelector('#desk-view-heading');
    target?.focus();
  });
  return back;
}

function renderStory(briefs, position) {
  const toolbar = element('div', 'reading-toolbar');
  toolbar.append(backToBriefs(), renderReadActions(briefs[position], 'story-headline'));
  const article = renderArticle(briefs[position]);
  const footer = element('nav', 'reading-footer');
  footer.setAttribute('aria-label', 'After reading');
  footer.append(backToBriefs());
  if (briefs.length > 1) {
    footer.append(...storyNeighbors(position, briefs.length, 'footer'));
    main.replaceChildren(toolbar, renderNavigator(position, briefs.length), article, footer);
  } else {
    main.replaceChildren(toolbar, article, footer);
  }
}

function appendQueueField(list, label, value) {
  if (!value) return;
  const row = element('div');
  const detail = element('dd');
  detail.append(value);
  row.append(element('dt', '', label), detail);
  list.append(row);
}

function renderEntry(item) {
  const ready = isReady(item);
  const row = element('li', 'queue-item');
  const summary = element('div', 'queue-summary');
  const entry = element('div', 'queue-entry');
  const heading = element('h2');
  const disclosure = button(ready ? item.headline : item.title || 'Untitled submission', '');
  disclosure.id = `${ready ? 'open-story' : 'queue-entry'}-${item.id}`;
  const isExpanded = !ready && item.id === expandedQueueId;
  const panelId = `queue-detail-${item.id}`;
  if (ready) disclosure.addEventListener('click', () => openStory(item.id));
  else {
    disclosure.setAttribute('aria-expanded', String(isExpanded));
    disclosure.setAttribute('aria-controls', panelId);
    disclosure.addEventListener('click', () => {
      expandedQueueId = isExpanded ? undefined : item.id;
      render();
      document.getElementById(disclosure.id)?.focus({ preventScroll: true });
    });
  }
  heading.append(disclosure);
  entry.append(heading);
  const date = dateElement(item.briefDate || item.createdAt, 'queue-time');
  const labels = element('p', 'queue-time');
  if (item.sample) labels.append(ready ? 'Sample brief' : 'Sample lead');
  if (item.sample && date) labels.append(' · ');
  if (date) labels.append(date);
  if (labels.childNodes.length) entry.append(labels);
  summary.append(entry, element('span', 'queue-state', ready ? 'Brief ready' : statusLabel(item.status)));
  row.append(summary, renderReadActions(item, disclosure.id));
  if (ready) return row;
  if (!isExpanded) {
    const closed = element('div');
    closed.id = panelId;
    closed.hidden = true;
    row.append(closed);
    return row;
  }

  const panel = element('div', 'queue-detail');
  panel.id = panelId;
  const fields = element('dl');
  const url = sourceUrl(item.sourceUrl);
  if (url) appendQueueField(fields, 'Source', sourceLink(url, url.href));
  appendQueueField(fields, 'Submitted text or note', item.submission);
  appendQueueField(fields, 'Investigation update', item.issue);
  if (fields.childElementCount) panel.append(fields);
  panel.append(renderDiscussion(item));
  if (view === 'queue') panel.append(renderRemove(item));
  row.append(panel);
  return row;
}

function renderRemove(item) {
  const remove = button('Remove from queue', 'queue-remove');
  remove.addEventListener('click', async () => {
    if (activeMutations.has(item.id) || !window.confirm('Remove this submission from the queue?')) return;
    activeMutations.add(item.id);
    remove.disabled = true;
    try {
      await desk.remove(item.id, item.version);
      commentDrafts.delete(item.id);
      expandedQueueId = undefined;
      render();
      setNotice('Submission removed.');
      main.querySelector('#desk-view-heading')?.focus({ preventScroll: true });
    } catch (error) {
      setNotice(mutationMessage(error, 'The submission could not be removed.'));
    } finally {
      activeMutations.delete(item.id);
      remove.disabled = false;
    }
  });
  return remove;
}

function renderEntries(entries) {
  if (!entries.length) {
    const [title, explanation, showAdd] = {
      inbox: ['Inbox is clear', 'Unread briefs and submissions appear here. Open History to see all entries.', false],
      history: ['No entries yet', 'Add a source to start your briefing history.', true],
      queue: ['Queue is empty', 'Add a link, article text or note to begin an investigation.', true],
    }[view];
    main.replaceChildren(renderBlank(title, explanation, showAdd));
    return;
  }
  const page = element('section', 'queue-page');
  const list = element('ul', 'queue-list');
  for (const item of entries) list.append(renderEntry(item));
  page.append(viewHeading(viewTitles[view]), list);
  main.replaceChildren(page);
}

function render() {
  if (!desk) return;
  const queue = queuedItems();
  const activeElement = document.activeElement;
  const focusId = main.contains(activeElement) ? activeElement.id : '';
  const caret = activeElement === document.querySelector('#comment-text')
    ? [activeElement.selectionStart, activeElement.selectionEnd]
    : null;
  queueCount.textContent = queue.length ? ` (${queue.length})` : '';
  for (const [name, tab] of Object.entries(viewTabs)) {
    if (name === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  const entries = view === 'queue' ? queue : readingItems();
  const briefs = selectedStory ? entries.filter(isReady) : [];
  const position = briefs.findIndex(item => item.id === selectedStory);
  if (position >= 0) renderStory(briefs, position);
  else {
    selectedStory = undefined;
    renderEntries(entries);
  }
  if (focusId) {
    const replacement = document.getElementById(focusId);
    replacement?.focus({ preventScroll: true });
    if (caret) replacement?.setSelectionRange(...caret);
  }
}

function onChange(current) {
  if (!Array.isArray(current)) return;
  const serialized = JSON.stringify(current);
  if (serialized === serializedItems) return;
  const existing = new Map(items.map(item => [item.id, item]));
  const newlyReady = current.filter(item => isReady(item) && existing.has(item.id) && !isReady(existing.get(item.id)));
  const active = document.activeElement;
  const activeQueueRow = active?.closest('.queue-item');
  const activeDisclosure = activeQueueRow?.querySelector('[aria-controls]');
  const focusedReady = newlyReady.find(item => activeDisclosure?.id === `queue-entry-${item.id}`);
  const ready = focusedReady ?? newlyReady.find(item => item.id === expandedQueueId) ?? newlyReady[0];
  items = current;
  serializedItems = serialized;
  if (view === 'queue' && ready) {
    if (newlyReady.some(item => item.id === expandedQueueId)) expandedQueueId = undefined;
    finishedStoryId = ready.id;
    setNotice('');
    finishedBrief.hidden = false;
    finishedTitle.textContent = `Brief ready · ${ready.headline}`;
  } else if (finishedStoryId && !current.some(item => item.id === finishedStoryId && isReady(item))) {
    clearFinished();
  }
  render();
  if (view === 'queue' && focusedReady) openFinished.focus({ preventScroll: true });
}

function openSubmit() {
  submitError.hidden = true;
  dialog.showModal();
  submitForm.elements.title.focus();
}

for (const [name, tab] of Object.entries(viewTabs)) {
  tab.addEventListener('click', () => setView(name));
}
openFinished.addEventListener('click', () => {
  const finished = items.find(item => item.id === finishedStoryId);
  if (!finished) return;
  view = isRead(finished) ? 'history' : 'inbox';
  clearFinished();
  openStory(finished.id);
});
addButton.addEventListener('click', openSubmit);
document.querySelector('#close-submit').addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', event => {
  if (submitButton.disabled) event.preventDefault();
});
dialog.addEventListener('close', () => addButton.focus({ preventScroll: true }));
submitForm.addEventListener('input', () => { submitError.hidden = true; });
submitForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitButton.disabled) return;
  const form = new FormData(submitForm);
  const title = form.get('title').trim();
  const requestedUrl = form.get('sourceUrl').trim();
  const submission = form.get('submission').trim();
  const url = httpsUrl(requestedUrl);
  let problem = '';
  if (!title) problem = 'Enter a title.';
  else if (requestedUrl && !url) problem = 'Enter an HTTPS link without sign-in details.';
  else if (!url && !submission) problem = 'Add a source URL, article text or a note.';
  submitError.textContent = problem;
  submitError.hidden = !problem;
  if (problem) return;
  const fields = { title, sourceUrl: url?.href || '', submission, status: 'queued', read: false };
  const draft = JSON.stringify(fields);
  if (!unconfirmedSubmissions.has(draft)) {
    unconfirmedSubmissions.set(draft, { id: crypto.randomUUID(), operationId: crypto.randomUUID() });
  }
  submitButton.disabled = true;
  document.querySelector('#close-submit').disabled = true;
  try {
    const entry = await desk.create(fields, unconfirmedSubmissions.get(draft));
    unconfirmedSubmissions.delete(draft);
    expandedQueueId = entry.id;
    view = 'queue';
    submitForm.reset();
    dialog.close();
    render();
    setNotice('Added to the investigation queue.');
  } catch {
    submitError.textContent = 'The desk could not confirm the save. Your draft is still here. Try again to check.';
    submitError.hidden = false;
  } finally {
    submitButton.disabled = false;
    document.querySelector('#close-submit').disabled = false;
  }
});

try {
  desk = await openDesk({ kind: 'briefing', seeds: examples, onChange });
  onChange(desk.items);
  render();
  addButton.disabled = false;
} catch {
  const failure = renderBlank('Desk unavailable', 'Check that you are signed in, then try again.', false);
  const reload = button('Try again', 'button primary');
  reload.addEventListener('click', () => location.reload());
  failure.append(reload);
  main.replaceChildren(failure);
} finally {
  main.removeAttribute('aria-busy');
}
