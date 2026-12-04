function filterPortfolio(portfolio, category) {
  portfolio.classList.toggle('vp-static-filtered', category !== '*');
  for (const card of portfolio.querySelectorAll('.vp-portfolio__item-wrap')) {
    card.hidden = category !== '*' && !card.dataset.vpFilter?.split(',').includes(category);
  }
  for (const link of portfolio.querySelectorAll('.vp-filter a[data-vp-filter]')) {
    const active = link.dataset.vpFilter === category;
    link.parentElement.classList.toggle('vp-filter__item-active', active);
    if (active) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  window.dispatchEvent(new Event('resize'));
}

document.addEventListener('click', event => {
  const link = event.target.closest('.vp-filter a[data-vp-filter]');
  const portfolio = link?.closest('.vp-portfolio');
  if (!portfolio) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  filterPortfolio(portfolio, link.dataset.vpFilter);
  const url = new URL(location.href);
  if (link.dataset.vpFilter === '*') url.searchParams.delete('vp_filter');
  else url.searchParams.set('vp_filter', link.dataset.vpFilter);
  history.replaceState(null, '', url);
}, true);

const initialCategory = new URLSearchParams(location.search).get('vp_filter');
if (initialCategory) {
  for (const portfolio of document.querySelectorAll('.vp-portfolio')) {
    if ([...portfolio.querySelectorAll('.vp-filter a')].some(link => link.dataset.vpFilter === initialCategory)) {
      filterPortfolio(portfolio, initialCategory);
    }
  }
}
