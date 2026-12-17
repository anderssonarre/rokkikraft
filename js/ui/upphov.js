// Inställningar → Upphovspersoner och licenser: alla 3D-modeller från andra upphovspersoner (titel, upphovsperson, licens, länk till
// originalet och hur modellen har bearbetats), plus kupén, musiken och three.js. Listan skrivs av tools/modeller/credits.py (js/credits.js).
import { CREDITS, CREDITS_OTHER } from '../credits.js';
import { ddPanel, esc } from './core.js';

const link = (txt, url) => url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(txt)}</a>` : esc(txt);
export function creditsPanel() {
  const body = () => `<p class="dim">Rokkikraft använder 3D-modeller av andra upphovspersoner. Här står vem som gjort dem, under vilken licens de används och hur de har bearbetats för spelet. Originalen kan laddas ner på länkarna.</p>
    <div class="cred-list">${CREDITS.map(r => `<div class="cred">
      <div class="cred-h"><b data-noi18n>${esc(r.title)}</b><span class="dim">${esc(r.use)}</span></div>
      <div class="cred-r"><span class="lbl">Upphovsperson</span><span data-noi18n>${link(r.author || '–', r.authorUrl)}</span></div>
      <div class="cred-r"><span class="lbl">Licens</span><span data-noi18n>${link(r.license || '–', r.licenseUrl)}</span></div>
      <div class="cred-r"><span class="lbl">Original</span><span data-noi18n>${r.source ? link('sketchfab.com', r.source) : '–'}</span></div>
      <div class="cred-r"><span class="lbl">Bearbetning</span><span>${esc(r.changes)}</span></div></div>`).join('')}</div>
    <h3>Övrigt</h3><ul class="cred-other">${CREDITS_OTHER.map(o => `<li><b>${esc(o.what)}</b>: <span data-noi18n>${o.url ? link(o.by, o.url) : esc(o.by)}</span> (${esc(o.license)})</li>`).join('')}</ul>`;
  return ddPanel('s-cred', 'Upphovspersoner och licenser', body, { ico: '📜', sub: `${CREDITS.length} modeller av andra upphovspersoner, musiken och three.js` });
}
