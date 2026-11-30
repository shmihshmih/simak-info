'use strict';

const { books, ratingsDate } = window.simakCatalog;
const illustrations = window.simakIllustrations ?? {};
const illustrationOrder = window.simakIllustrationOrder ?? {};
const minYear = Math.min(...books.map(book => book.year));
const maxYear = Math.max(...books.map(book => book.year));
const minRating = Math.floor(Math.min(...books.map(book => book.rating)) * 10) / 10;
const maxRating = Math.ceil(Math.max(...books.map(book => book.rating)) * 10) / 10;
const number = new Intl.NumberFormat('ru-RU');
const decimal = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const axisNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, useGrouping: false });
const plural = new Intl.PluralRules('ru');
const chronologyTitle = 'Первые публикации';
const chronologyDescription = 'По горизонтали — год первой публикации. Нажмите на карточку для аннотации.';

const exhibit = document.querySelector('#exhibit');
const plot = document.querySelector('#plot');
const plane = document.querySelector('#plot-plane');
const guides = document.querySelector('#plot-guides');
const selection = document.querySelector('#plot-selection');
const cards = document.querySelector('#cards');
const scatter = document.querySelector('#rating-by-year');
const scatterPlane = document.querySelector('#scatter-plane');
const scatterScroll = document.querySelector('#scatter-scroll');
const scatterScale = document.querySelector('#scatter-scale');
const scatterLeaders = document.querySelector('#scatter-leaders');
const scatterPreview = document.querySelector('#scatter-preview');
const scatterPreviewImage = scatterPreview.querySelector('img');
const scatterPreviewTitle = scatterPreview.querySelector('.scatter-preview-title');
const scatterPreviewMeta = scatterPreview.querySelector('.scatter-preview-meta');
const scatterPreviewScore = scatterPreview.querySelector('.scatter-preview-score');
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
const annotationGallery = document.querySelector('#annotation-gallery');
const illustrationImage = document.querySelector('#illustration-image');
const illustrationCaption = document.querySelector('#illustration-caption');
const illustrationCount = document.querySelector('#illustration-count');
const illustrationError = document.querySelector('#illustration-error');
const illustrationPrevious = document.querySelector('#illustration-previous');
const illustrationNext = document.querySelector('#illustration-next');

let mode = 'time';
let sortedBooks = [];
let axisMarks = [];
let selectedPoint;
let axisLayout;
let fitFrame;
let annotationTrigger;
let illustrationGallery;
let scatterPreviewTrigger;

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

function compareRating(a, b) {
  return b.rating - a.rating || b.votes - a.votes || compareTime(a, b);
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

function renderIllustration(index) {
  const { bookId, captions } = illustrationGallery;
  const current = (index + captions.length) % captions.length;
  const fileNumber = illustrationOrder[bookId]?.[current] ?? current + 1;
  illustrationGallery.index = current;
  illustrationImage.hidden = false;
  illustrationError.hidden = true;
  illustrationImage.src = `art/${bookId}/${fileNumber}.webp`;
  illustrationCaption.textContent = captions[fileNumber - 1];
  illustrationCount.textContent = `${current + 1} / ${captions.length}`;
}

function openIllustrations(book) {
  const captions = illustrations[book.id] ?? [];
  annotationGallery.hidden = captions.length === 0;
  illustrationGallery = captions.length ? { bookId: book.id, captions, index: 0 } : undefined;
  if (!illustrationGallery) return;
  illustrationPrevious.disabled = captions.length === 1;
  illustrationNext.disabled = captions.length === 1;
  renderIllustration(0);
}

function stepIllustration(direction) {
  if (illustrationGallery?.captions.length > 1) renderIllustration(illustrationGallery.index + direction);
}

function openAnnotation(book, trigger) {
  if (mode === 'year-rating') scatterPreview.hidden = true;
  else highlightWorks([book]);
  annotationTitle.textContent = book.title;
  annotationOriginal.textContent = book.originalTitle;
  annotationText.textContent = book.annotation;
  annotationCover.src = book.cover;
  annotationMeta.textContent = `${genreLabel(book)} · ${book.year} · ${decimal.format(book.rating)} / 10`;
  annotationSource.href = book.annotationSource ?? book.ratingSource;
  annotationPlot.open = false;
  annotationPlotText.textContent = book.plot;
  annotationPlotSource.href = book.plotSource;
  openIllustrations(book);
  annotationTrigger = trigger;
  annotationDialog.showModal();
  annotationDialog.scrollTop = 0;
}

function showScatterPreview(book, button) {
  scatterPreviewImage.src = book.cover;
  scatterPreviewTitle.textContent = book.title;
  scatterPreviewMeta.textContent = `${genreLabel(book)} · ${book.year}`;
  scatterPreviewScore.textContent = `${decimal.format(book.rating)} / 10`;
  scatterPreview.hidden = false;
  scatterPreviewTrigger = button;
  positionScatterPreview(button);
}

function positionScatterPreview(button) {
  const graph = scatterPreview.parentElement.getBoundingClientRect();
  const cover = button.getBoundingClientRect();
  const visible = scatterScroll.getBoundingClientRect();
  if (cover.right <= visible.left || cover.left >= visible.right) {
    scatterPreview.hidden = true;
    return;
  }
  const { width, height } = scatterPreview.getBoundingClientRect();
  const gap = 8;
  const right = cover.right - graph.left + gap;
  const left = cover.left - graph.left - gap - width;
  const below = cover.bottom - graph.top + gap;
  const above = cover.top - graph.top - gap - height;
  const visibleTop = Math.max(0, 4 - graph.top);
  const visibleBottom = Math.min(graph.height, document.documentElement.clientHeight - graph.top - 4);
  const fitsRight = right + width <= graph.width;
  const fitsBeside = fitsRight || left >= 0;
  const x = fitsBeside
    ? (fitsRight ? right : left)
    : cover.left - graph.left + (cover.width - width) / 2;
  const y = fitsBeside
    ? cover.top - graph.top + (cover.height - height) / 2
    : (below + height <= visibleBottom || above < visibleTop ? below : above);
  const maxTop = visibleBottom - height;
  scatterPreview.style.left = `${Math.max(0, Math.min(x, graph.width - width))}px`;
  scatterPreview.style.top = `${Math.max(Math.min(visibleTop, maxTop), Math.min(y, maxTop))}px`;
}

function scatterBook(book, leader) {
  const point = node('div', leader ? 'scatter-book scatter-leader' : 'scatter-book');
  const button = node('button', 'book-target');
  button.type = 'button';
  button.setAttribute('aria-label', `${book.title} · ${book.year} · ${decimal.format(book.rating)} / 10`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') showScatterPreview(book, button);
  });
  button.addEventListener('pointerleave', () => {
    if (!button.matches(':focus-visible')) scatterPreview.hidden = true;
  });
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible') && !annotationDialog.open) showScatterPreview(book, button);
  });
  button.addEventListener('blur', () => { scatterPreview.hidden = true; });
  button.addEventListener('click', () => openAnnotation(book, button));
  point.append(bookCardContent(book), button);
  return point;
}

function renderYearRating(works) {
  const firstYear = minYear - 1;
  const lastYear = maxYear + 1;
  const lowestRating = Math.floor(minRating * 4) / 4;
  const highestRating = Math.ceil(maxRating * 4) / 4;
  const x = year => `${(year - firstYear) / (lastYear - firstYear) * 100}%`;
  const y = rating => `${(highestRating - rating) / (highestRating - lowestRating) * 100}%`;

  const ticks = [];
  for (let year = Math.ceil(firstYear / 10) * 10; year <= lastYear; year += 10) {
    const tick = node('div', 'scatter-tick scatter-year');
    tick.style.left = x(year);
    tick.append(node('span', '', year));
    ticks.push(tick);
  }
  const ratings = [];
  for (let rating = Math.ceil(lowestRating * 2) / 2; rating <= highestRating; rating += .5) {
    const tick = node('div', 'scatter-tick scatter-rating');
    tick.style.top = y(rating);
    ticks.push(tick);
    const label = node('span', '', axisNumber.format(rating));
    label.style.top = tick.style.top;
    ratings.push(label);
  }
  for (const tick of ticks) tick.setAttribute('aria-hidden', 'true');
  scatterScale.replaceChildren(...ratings);

  const leaders = [...works].sort(compareRating).slice(0, 3);
  const ordered = [...works].sort((a, b) => a.year - b.year || compareRating(a, b));
  const positions = ordered.map(book => {
    const position = node('div', 'scatter-position');
    position.style.left = x(book.year);
    position.style.top = y(book.rating);
    position.append(scatterBook(book, leaders.includes(book)));
    return position;
  });
  scatterPlane.replaceChildren(...ticks, ...positions);
  scatterLeaders.replaceChildren(...leaders.map(book => {
    const item = node('li');
    const button = node('button', 'scatter-top-book');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.append(node('strong', '', decimal.format(book.rating)), node('span', '', `${book.title} · ${book.year}`));
    button.addEventListener('click', () => openAnnotation(book, button));
    item.append(button);
    return item;
  }));
}

function fitScatter() {
  const positions = [...scatterPlane.querySelectorAll('.scatter-position')];
  if (!positions.length) return;

  scatterPlane.style.removeProperty('--card-scale');
  scatterPlane.style.removeProperty('--card-height');
  const unscaled = measureCards(scatterPlane.querySelectorAll('.book-card'));
  const chronology = measureChronologyPlot();
  const fractions = sortedBooks.map(book => (book.year - minYear) / (maxYear - minYear));
  const layout = fitCardLayout(fractions, chronology.width, chronology.height, unscaled.width, unscaled.height, true);
  scatterPlane.style.setProperty('--card-scale', layout?.scale ?? 1);
  scatterPlane.style.setProperty('--card-height', `${unscaled.height}px`);
  const { width: cardWidth, height: cardHeight } = positions[0].firstElementChild.getBoundingClientRect();
  plot.style.setProperty('--scatter-card-width', `${cardWidth}px`);
  plot.style.setProperty('--scatter-card-height', `${cardHeight}px`);

  const scrollable = scatterScroll.firstElementChild.offsetWidth > scatterScroll.clientWidth;
  scatterScroll.tabIndex = scrollable ? 0 : -1;
  const instructions = 'Наведите на карточку для увеличения. Нажмите для аннотации.';
  description.textContent = scrollable ? `Листайте график по горизонтали. ${instructions}` : instructions;
  resizePlot();
  const scrollbarHeight = scatterScroll.offsetHeight - scatterScroll.clientHeight;
  scatterScale.style.setProperty('--scatter-scrollbar', `${scrollbarHeight}px`);
  scatterPreview.hidden = true;
  const { clientWidth: width, clientHeight: height } = scatterPlane;
  const horizontalGap = cardWidth + 2;
  const verticalGap = cardHeight + 2;
  const topEdge = verticalGap / 2;
  const bottomEdge = height - topEdge;
  const placed = [];

  // Place each cover as close to its coordinates as the surrounding covers allow.
  for (const position of positions) {
    const x = parseFloat(position.style.left) / 100 * width;
    const y = parseFloat(position.style.top) / 100 * height;
    const columns = [x, 0, width, ...placed.flatMap(other => [other.x - horizontalGap, other.x + horizontalGap])];
    const rows = [y, topEdge, bottomEdge, ...placed.flatMap(other => [other.y - verticalGap, other.y + verticalGap])];
    let center = { x, y };
    let nearest = Infinity;
    for (const column of columns) {
      if (column < 0 || column > width) continue;
      const neighbors = placed.filter(other => Math.abs(column - other.x) < horizontalGap - .01);
      for (const row of rows) {
        if (row < topEdge || row > bottomEdge) continue;
        const distance = (column - x) ** 2 + ((row - y) * 1.25) ** 2;
        if (distance >= nearest || neighbors.some(other => Math.abs(row - other.y) < verticalGap - .01)) continue;
        center = { x: column, y: row };
        nearest = distance;
      }
    }
    const offsetX = center.x - x;
    const offsetY = center.y - y;
    position.classList.toggle('scatter-displaced', offsetX !== 0 || offsetY !== 0);
    position.style.setProperty('--cover-x', `${offsetX}px`);
    position.style.setProperty('--cover-y', `${offsetY}px`);
    position.style.setProperty('--cover-distance', `${Math.hypot(offsetX, offsetY)}px`);
    position.style.setProperty('--cover-angle', `${Math.atan2(offsetY, offsetX)}rad`);
    placed.push(center);
  }
}

function bookCardContent(book, place) {
  const card = node('article', 'book-card');
  const cover = node('div', 'cover');
  const image = node('img');
  image.src = book.cover;
  image.alt = '';
  image.decoding = 'async';
  cover.append(image);
  if (place !== undefined) {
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

  if (place !== undefined) {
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
  card.append(cover, text);
  return card;
}

function bookCard(book, index) {
  const card = bookCardContent(book, mode === 'rating' ? index + 1 : undefined);
  card.classList.add('entrance');
  card.id = `work-${book.id}`;
  card.style.setProperty('--delay', `${index * 9}ms`);
  const point = node('div', 'book-point');
  const button = node('button', 'book-target');
  button.type = 'button';
  const value = mode === 'time' ? book.year : `${decimal.format(book.rating)} из 10`;
  button.title = `${book.title} · ${value}`;
  button.setAttribute('aria-label', `Открыть аннотацию «${book.title}» · ${value}`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => openAnnotation(book, button));
  point.append(card, button);
  return point;
}

function isExpanded() {
  return document.fullscreenElement === exhibit || exhibit.classList.contains('presentation-view');
}

function availablePlotHeight() {
  const expanded = isExpanded();
  const area = plot.getBoundingClientRect();
  const chartPadding = chart.getBoundingClientRect().bottom - area.bottom;
  const top = expanded ? area.top - exhibit.getBoundingClientRect().top + exhibit.scrollTop : area.top + window.scrollY;
  const sourceStyle = getComputedStyle(sources);
  const sourceReserve = expanded ? 0 : sources.querySelector('summary').offsetHeight +
    parseFloat(sourceStyle.paddingTop) + parseFloat(sourceStyle.paddingBottom);
  const availableHeight = document.documentElement.clientHeight - top - chartPadding - sourceReserve - 4;
  return Math.max(225, Math.floor(availableHeight));
}

function resizePlot() {
  plot.style.height = `${availablePlotHeight()}px`;
}

function measureChronologyPlot() {
  const heading = title.textContent;
  const subtitle = description.textContent;
  title.textContent = chronologyTitle;
  description.textContent = chronologyDescription;
  const axisHeight = parseFloat(getComputedStyle(plane).bottom);
  const height = Math.round(availablePlotHeight() - axisHeight);
  title.textContent = heading;
  description.textContent = subtitle;
  return { width: plot.clientWidth, height };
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

function measureCards(elements) {
  const sizes = Array.from(elements, element => element.offsetHeight);
  return { width: elements[0].offsetWidth, height: Math.max(...sizes) };
}

function fitCardLayout(fractions, width, height, cardWidth, cardHeight, horizontal) {
  const bounds = {
    primarySpace: horizontal ? width : height,
    crossSpace: horizontal ? height : width,
    primaryCard: horizontal ? cardWidth : cardHeight,
    crossCard: horizontal ? cardHeight : cardWidth,
    gap: width < 540 ? 4 : 7,
    minimumInset: horizontal ? 18 : 5,
  };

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
  return best;
}

function fitCards() {
  resizePlot();
  cards.style.removeProperty('--card-scale');
  cards.style.removeProperty('--card-height');
  const points = [...cards.children];
  const { width, height } = measureCards(points.map(point => point.firstElementChild));
  const horizontal = mode === 'time';
  const fractions = sortedBooks.map(book => axisFraction(bookValue(book)));
  const best = fitCardLayout(fractions, plane.clientWidth, plane.clientHeight, width, height, horizontal);
  if (!best) return;
  axisLayout = best;
  const { scale, step, crossExtent, tracks } = best;
  const crossStart = ((horizontal ? plane.clientHeight : plane.clientWidth) - crossExtent) / 2;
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
  fitFrame = requestAnimationFrame(() => {
    if (mode === 'year-rating') fitScatter();
    else fitCards();
  });
}

function renderView() {
  clearHighlight();
  scatterPreview.hidden = true;
  const works = books.filter(book => genre.value === 'all' || book.genre === genre.value);
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  plot.dataset.axis = mode;
  const ratingMode = mode === 'rating';
  sortedBooks = works.sort(ratingMode ? compareRating : compareTime);
  const yearRatingMode = mode === 'year-rating';
  plane.hidden = yearRatingMode;
  scatter.hidden = !yearRatingMode;
  if (yearRatingMode) {
    title.textContent = 'Рейтинг по годам';
    renderYearRating(works);
    fitScatter();
    return;
  }

  title.textContent = ratingMode ? 'Читательский рейтинг' : chronologyTitle;
  description.textContent = ratingMode
    ? 'По вертикали — средний балл Фантлаба из 10. Нажмите на карточку для аннотации.'
    : chronologyDescription;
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
scatterScroll.addEventListener('scroll', () => {
  if (scatterPreview.hidden) return;
  if (scatterPreviewTrigger.matches(':hover, :focus-visible')) positionScatterPreview(scatterPreviewTrigger);
  else scatterPreview.hidden = true;
});
fullscreen.addEventListener('click', toggleFullscreen);
illustrationPrevious.addEventListener('click', () => stepIllustration(-1));
illustrationNext.addEventListener('click', () => stepIllustration(1));
illustrationImage.addEventListener('error', () => {
  illustrationImage.hidden = true;
  illustrationError.hidden = false;
});
annotationDialog.addEventListener('keydown', event => {
  if (!illustrationGallery || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  stepIllustration(event.key === 'ArrowLeft' ? -1 : 1);
});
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
  if (!scatterPreview.hidden) {
    scatterPreview.hidden = true;
    return;
  }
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
