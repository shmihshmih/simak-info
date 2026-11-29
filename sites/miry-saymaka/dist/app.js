'use strict';

const { books, ratingsDate } = window.simakCatalog;
const minYear = Math.min(...books.map(book => book.year));
const maxYear = Math.max(...books.map(book => book.year));
const minRating = Math.floor(Math.min(...books.map(book => book.rating)) * 10) / 10;
const maxRating = Math.ceil(Math.max(...books.map(book => book.rating)) * 10) / 10;
const number = new Intl.NumberFormat('ru-RU');
const decimal = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const axisNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, useGrouping: false });
const plural = new Intl.PluralRules('ru');

const exhibit = document.querySelector('#exhibit');
const plot = document.querySelector('#plot');
const plane = document.querySelector('#plot-plane');
const guides = document.querySelector('#plot-guides');
const selection = document.querySelector('#plot-selection');
const cards = document.querySelector('#cards');
const chart = document.querySelector('.chart');
const sources = document.querySelector('.sources');
const title = document.querySelector('#chart-title');
const description = document.querySelector('#chart-description');
const modeButtons = document.querySelectorAll('[data-mode]');
const genre = document.querySelector('#genre');
const fullscreen = document.querySelector('#fullscreen');
const annotationDialog = document.querySelector('#book-annotation');
const annotationTitle = document.querySelector('#annotation-title');
const annotationOriginal = document.querySelector('#annotation-original');
const annotationText = document.querySelector('#annotation-text');
const annotationCover = document.querySelector('#annotation-cover');
const annotationMeta = document.querySelector('#annotation-meta');
const annotationSource = document.querySelector('#annotation-source');
const annotationPlot = document.querySelector('#annotation-plot');
const annotationPlotText = document.querySelector('#annotation-plot-text');
const annotationPlotSource = document.querySelector('#annotation-plot-source');

let mode = 'time';
let sortedBooks = [];
let axisMarks = [];
let selectedPoint;
let axisLayout;
let fitFrame;
let annotationTrigger;

function node(tag, className, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (label !== undefined) element.textContent = label;
  return element;
}

function withCount(count, forms) {
  return `${number.format(count)} ${forms[plural.select(count)] ?? forms.many}`;
}

function workCount(count) {
  return withCount(count, { one: 'произведение', few: 'произведения', many: 'произведений' });
}

function voteCount(count) {
  return withCount(count, { one: 'оценка', few: 'оценки', many: 'оценок' });
}

function compareTime(a, b) {
  return a.year - b.year || a.title.localeCompare(b.title, 'ru');
}

function bookValue(book) {
  return mode === 'time' ? book.year : book.rating;
}

function axisFraction(value) {
  return mode === 'time' ? (value - minYear) / (maxYear - minYear) : (maxRating - value) / (maxRating - minRating);
}

function setAxisPosition(element, value) {
  const { start, span } = axisLayout;
  element.style.setProperty('--position', `${start + span * axisFraction(value)}px`);
}

function formatYearRange(first, last) {
  return first === last ? String(first) : `${first}–${last}`;
}

function clearHighlight() {
  selectedPoint?.button?.setAttribute('aria-pressed', 'false');
  selectedPoint = undefined;
  selection.hidden = true;
  for (const card of cards.querySelectorAll('.highlighted')) card.classList.remove('highlighted');
}

function highlightWorks(works, button) {
  clearHighlight();
  const value = bookValue(works[0]);
  selectedPoint = { button, value };
  button?.setAttribute('aria-pressed', 'true');
  for (const { id } of works) document.getElementById(`work-${id}`).classList.add('highlighted');
  selection.firstElementChild.textContent = mode === 'time' ? value : decimal.format(value);
  setAxisPosition(selection, value);
  selection.hidden = false;
}

function connectPoint(button, works) {
  const cardIds = works.map(book => `work-${book.id}`);
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-controls', cardIds.join(' '));
  button.addEventListener('click', () => {
    if (selectedPoint?.button === button) clearHighlight();
    else highlightWorks(works, button);
  });
}

function axisTick(value, additional = false) {
  const element = node('div', `plot-guide major${additional ? ' additional' : ''}`);
  element.append(node('span', 'tick-label', axisNumber.format(value)));
  element.setAttribute('aria-hidden', 'true');
  return { value, element };
}

function timelineMarks() {
  const ticks = [axisTick(minYear), axisTick(maxYear)];
  for (let year = Math.ceil(minYear / 5) * 5; year < maxYear; year += 5) {
    if (year - minYear >= 4 && maxYear - year >= 4) ticks.push(axisTick(year, year % 10 !== 0));
  }
  const years = new Map();
  for (const book of sortedBooks) {
    if (!years.has(book.year)) years.set(book.year, []);
    years.get(book.year).push(book);
  }
  const markers = [...years].map(([year, works]) => {
    const element = node('div', 'plot-guide');
    const button = node('button', 'year-marker');
    button.type = 'button';
    const text = `${year} · ${workCount(works.length)}`;
    button.title = text;
    button.setAttribute('aria-label', text);
    connectPoint(button, works);
    element.append(button);
    return { value: year, element };
  });
  return [...ticks, ...markers];
}

function ratingMarks() {
  const ticks = [];
  for (let step = Math.ceil(minRating * 4); step <= maxRating * 4; step++) {
    ticks.push(axisTick(step / 4));
  }
  return ticks;
}

function genreLabel(book) {
  return book.genre === 'novel' ? 'Роман' : 'Повесть';
}

function openAnnotation(book, trigger) {
  highlightWorks([book]);
  annotationTitle.textContent = book.title;
  annotationOriginal.textContent = book.originalTitle;
  annotationText.textContent = book.annotation;
  annotationCover.src = book.cover;
  annotationMeta.textContent = `${genreLabel(book)} · ${book.year} · ${decimal.format(book.rating)} / 10`;
  annotationSource.href = book.annotationSource ?? book.ratingSource;
  annotationPlot.open = false;
  annotationPlotText.textContent = book.plot;
  annotationPlotSource.href = book.plotSource;
  annotationTrigger = trigger;
  annotationDialog.showModal();
  annotationDialog.scrollTop = 0;
}

function bookCard(book, index) {
  const card = node('article', 'book-card entrance');
  card.id = `work-${book.id}`;
  card.style.setProperty('--delay', `${index * 9}ms`);

  const cover = node('div', 'cover');
  const image = node('img');
  image.src = book.cover;
  image.alt = '';
  image.decoding = 'async';
  cover.append(image);
  if (mode === 'rating') {
    const place = index + 1;
    const rank = node('span', 'rank', `№ ${place}`);
    rank.setAttribute('aria-label', `${place} место`);
    cover.append(rank);
  }

  const text = node('div', 'book-text');
  const meta = node('p', 'book-meta');
  const year = node('time', 'book-year', book.year);
  year.dateTime = String(book.year);
  meta.append(year, node('span', '', genreLabel(book)));
  text.append(node('h3', 'book-title', book.title), meta);

  if (mode === 'rating') {
    const score = node('div', 'book-score');
    const label = node('p', 'score-label');
    label.append(node('span', 'score-value', `${decimal.format(book.rating)} / 10`), node('span', 'vote-count', voteCount(book.votes)));
    const meter = node('div', 'meter');
    meter.style.setProperty('--score', `${book.rating * 10}%`);
    meter.setAttribute('aria-hidden', 'true');
    meter.append(node('span'));
    score.append(label, meter);
    text.append(score);
  }

  const point = node('div', 'book-point');
  const button = node('button', 'book-target');
  button.type = 'button';
  const value = mode === 'time' ? book.year : `${decimal.format(book.rating)} из 10`;
  button.title = `${book.title} · ${value}`;
  button.setAttribute('aria-label', `Открыть аннотацию «${book.title}» · ${value}`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => openAnnotation(book, button));
  card.append(cover, text);
  point.append(card, button);
  return point;
}

function isExpanded() {
  return document.fullscreenElement === exhibit || exhibit.classList.contains('presentation-view');
}

function resizePlot() {
  const expanded = isExpanded();
  const area = plot.getBoundingClientRect();
  const chartPadding = chart.getBoundingClientRect().bottom - area.bottom;
  const top = expanded ? area.top - exhibit.getBoundingClientRect().top + exhibit.scrollTop : area.top + window.scrollY;
  const sourceStyle = getComputedStyle(sources);
  const sourceReserve = expanded ? 0 : sources.querySelector('summary').offsetHeight +
    parseFloat(sourceStyle.paddingTop) + parseFloat(sourceStyle.paddingBottom);
  const availableHeight = document.documentElement.clientHeight - top - chartPadding - sourceReserve - 4;
  plot.style.height = `${Math.max(225, Math.floor(availableHeight))}px`;
}

function packCards(scale, fractions, { primarySpace, crossSpace, primaryCard, crossCard, gap, minimumInset }) {
  const extent = primaryCard * scale;
  const start = Math.max(minimumInset, extent / 2 + 3);
  const span = primarySpace - start * 2;
  if (span <= 0) return null;

  // Use the first free track. Only the coordinate perpendicular to the scale can move.
  const ends = [];
  const points = fractions.map(fraction => {
    const primary = start + span * fraction - extent / 2;
    const availableTrack = ends.findIndex(end => end + gap <= primary);
    const track = availableTrack === -1 ? ends.length : availableTrack;
    ends[track] = primary + extent;
    return { primary, track };
  });
  const step = crossCard * scale + gap;
  const crossExtent = ends.length * step - gap;
  if (crossExtent + 6 > crossSpace) return null;
  return { scale, start, span, points, step, crossExtent, tracks: ends.length };
}

function fitCards() {
  resizePlot();
  cards.style.removeProperty('--card-scale');
  cards.style.removeProperty('--card-height');
  const points = [...cards.children];
  const width = points[0].firstElementChild.offsetWidth;
  const height = Math.max(...points.map(point => point.firstElementChild.offsetHeight));
  const horizontal = mode === 'time';
  const bounds = {
    primarySpace: horizontal ? plane.clientWidth : plane.clientHeight,
    crossSpace: horizontal ? plane.clientHeight : plane.clientWidth,
    primaryCard: horizontal ? width : height,
    crossCard: horizontal ? height : width,
    gap: plane.clientWidth < 540 ? 4 : 7,
    minimumInset: horizontal ? 18 : 5,
  };
  const fractions = sortedBooks.map(book => axisFraction(bookValue(book)));

  let lower = 0;
  let upper = 1;
  let best;
  for (let i = 0; i < 14; i++) {
    const scale = (lower + upper) / 2;
    const candidate = packCards(scale, fractions, bounds);
    if (candidate) {
      best = candidate;
      lower = scale;
    } else {
      upper = scale;
    }
  }
  if (!best) return;
  axisLayout = best;
  const { scale, step, crossExtent, tracks } = best;
  const crossStart = (bounds.crossSpace - crossExtent) / 2;
  cards.style.setProperty('--card-scale', scale);
  cards.style.setProperty('--card-height', `${height}px`);
  for (const [index, { primary, track }] of best.points.entries()) {
    const centeredTrack = Math.floor(tracks / 2) + (track % 2 === 0 ? track / 2 : -Math.ceil(track / 2));
    const cross = crossStart + (horizontal ? track : centeredTrack) * step;
    const point = points[index];
    point.style.setProperty('--x', `${horizontal ? primary : cross}px`);
    point.style.setProperty('--y', `${horizontal ? cross : primary}px`);
  }
  for (const { element, value } of axisMarks) setAxisPosition(element, value);
  if (selectedPoint) setAxisPosition(selection, selectedPoint.value);
}

function scheduleFit() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitCards);
}

function renderView() {
  clearHighlight();
  sortedBooks = books.filter(book => genre.value === 'all' || book.genre === genre.value);
  const ratingMode = mode === 'rating';
  sortedBooks.sort(ratingMode ? (a, b) => b.rating - a.rating || b.votes - a.votes || compareTime(a, b) : compareTime);
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  title.textContent = ratingMode ? 'Читательский рейтинг' : 'Первые публикации';
  const scaleDescription = ratingMode
    ? 'По вертикали — средний балл Фантлаба из 10'
    : 'По горизонтали — год первой публикации';
  description.textContent = `${scaleDescription}. Нажмите на карточку для аннотации.`;
  plot.dataset.axis = mode;
  axisMarks = ratingMode ? ratingMarks() : timelineMarks();
  guides.replaceChildren(...axisMarks.map(mark => mark.element));
  cards.replaceChildren(...sortedBooks.map(bookCard));
  fitCards();
}

function updateFullscreen() {
  const label = isExpanded() ? 'Выйти из полноэкранного режима' : 'На весь экран';
  fullscreen.setAttribute('aria-label', label);
  fullscreen.title = label;
  scheduleFit();
}

async function toggleFullscreen() {
  if (document.fullscreenElement === exhibit) {
    await document.exitFullscreen();
    return;
  }
  if (exhibit.classList.contains('presentation-view')) {
    exhibit.classList.remove('presentation-view');
  } else {
    try {
      await exhibit.requestFullscreen();
    } catch {
      exhibit.classList.add('presentation-view');
    }
    exhibit.scrollTop = 0;
  }
  updateFullscreen();
}

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    renderView();
  });
}
genre.addEventListener('change', renderView);
fullscreen.addEventListener('click', toggleFullscreen);
annotationDialog.addEventListener('close', () => annotationTrigger?.focus({ preventScroll: true }));
annotationDialog.addEventListener('click', event => {
  if (event.target !== annotationDialog) return;
  const { left, right, top, bottom } = annotationDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    annotationDialog.close();
  }
});
document.addEventListener('fullscreenchange', updateFullscreen);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || annotationDialog.open) return;
  if (exhibit.classList.contains('presentation-view')) toggleFullscreen();
  else clearHighlight();
});
window.addEventListener('resize', scheduleFit);

const novels = books.filter(book => book.genre === 'novel').length;
const novellas = books.length - novels;
document.querySelector('#hero-meta').textContent = [
  formatYearRange(minYear, maxYear),
  withCount(novels, { one: 'роман', few: 'романа', many: 'романов' }),
  withCount(novellas, { one: 'повесть', few: 'повести', many: 'повестей' }),
].join(' · ');
document.querySelector('#rating-date').textContent = `Снимок оценок от ${ratingsDate}.`;
renderView();
