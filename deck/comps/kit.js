// 장면 공통 스크립트(29 파티 구함) — 유리 밑 흐린 사진 조각 · 예능 자막 윤곽 미리보기 · 지도 핀 · 교정 줄.
(() => {
  // 장면 이름: comps/<이름>.html (변환 중엔 _native_<이름>.html)
  const SCENE = decodeURIComponent((location.pathname.split('/').pop() || '')).replace(/^_native_/, '').replace(/^_glass_/, '').replace(/\.html$/, '');
  window.SCENE = SCENE;
  function glassUnder() {
    // <div class="glass"> 마다 바로 앞에 흐린 사진 조각(그림)을 같은 자리 · 같은 둥근 모서리로 깐다(tools/glass.py 가 구운 파일).
    // data-noblur 를 단 유리는 건너뜀. 순서 = 문서 순서(glass.py 와 같은 규칙).
    let i = 0;
    document.querySelectorAll('.glass').forEach((g) => {
      if (g.hasAttribute('data-noblur')) return;
      const n = i++;
      if (g.previousElementSibling && g.previousElementSibling.classList.contains('glass-under')) return;
      const img = document.createElement('img');
      img.setAttribute('data-photo', '');
      img.className = 'glass-under';
      img.src = `../assets/glass/${SCENE}_${n}.jpg`;
      const cs = getComputedStyle(g);
      Object.assign(img.style, { left: g.offsetLeft + 'px', top: g.offsetTop + 'px', width: g.offsetWidth + 'px', height: g.offsetHeight + 'px',
        borderRadius: cs.borderRadius, zIndex: cs.zIndex === 'auto' ? '' : cs.zIndex });
      g.parentElement.insertBefore(img, g);
    });
  }
  function strokePreview() {
    // 예능 자막 윤곽 미리보기: data-stroke="색:윤곽px:그림자px" → -webkit-text-stroke(뒤에 칠함) + 아래 그림자. 도형 뽑기 직전 hooks 가 지움.
    document.querySelectorAll('[data-stroke]').forEach((el) => {
      const [c, w, d] = el.dataset.stroke.split(':');
      const col = '#' + (c || '11131D').replace('#', '');
      el.style.webkitTextStroke = `${2 * (+w || 6)}px ${col}`;
      el.style.paintOrder = 'stroke fill';
      if (+d) el.style.textShadow = `0 ${+d + (+w || 6) * 0.6}px 0 ${col}`;
    });
  }
  window.__glassUnder = glassUnder;
  document.addEventListener('DOMContentLoaded', () => {
    window.lucide && lucide.createIcons();
    glassUnder();
    strokePreview();

    // 지도 핀: <div class="pin" data-c="#FF4F8B" style="left:…; top:…"><b>1</b></div> → 물방울 SVG(끝점이 left · top)
    const PIN = getComputedStyle(document.documentElement).getPropertyValue('--pin').trim() || '#FF4F8B';
    const PIN_LINE = getComputedStyle(document.documentElement).getPropertyValue('--pin-line').trim() || '#fff';
    document.querySelectorAll('.pin').forEach((p) => {
      const c = p.dataset.c || PIN;
      p.insertAdjacentHTML('afterbegin', `<svg width="34" height="44" viewBox="0 0 34 44"><path d="M17 42 C 15 37 3 27 3 17 A 14 14 0 0 1 31 17 C 31 27 19 37 17 42 Z" fill="${c}" stroke="${PIN_LINE}" stroke-width="3" stroke-linejoin="round"/></svg>`);
    });

    // 교정 줄: <span class="del" data-strike="-4">비싸서</span> → 글자 위에 줄(따로 그린 선)
    document.querySelectorAll('[data-strike]').forEach((s) => {
      const host = s.offsetParent || document.body, r = s.getBoundingClientRect(), hr = host.getBoundingClientRect();
      const ang = +s.dataset.strike || 0, pad = 4;
      const L = document.createElement('div');
      L.className = 'del-line';
      const w = r.width + 2 * pad;
      Object.assign(L.style, { left: (r.left - hr.left - pad) + 'px', top: (r.top - hr.top + r.height * 0.52) + 'px', width: w + 'px',
        borderTopWidth: (s.dataset.sw || 3) + 'px', borderTopColor: s.dataset.sc || '' });
      if (ang) { L.style.transform = `rotate(${ang}deg)`; L.setAttribute('data-pic', ''); L.style.height = '4px'; }
      host.appendChild(L);
    });
  });
})();
