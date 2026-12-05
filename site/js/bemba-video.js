/*
 * BEMBA 背景動画の再生制御（ドローン空撮ページのメイン動画・トップページのカード）
 *
 * 対象：<video data-bemba-video="hero">（すぐ再生）／<video data-bemba-video="lazy">（画面に近づいたら読み込み）
 * - iPhone で自動再生されるよう、消音・インライン再生をプログラム側でも明示する。
 * - 自動再生が止められた場合（低電力モードなど）は「▶ 再生」ボタンを表示し、タップで再生する。
 *   画面のどこかを一度タップしたときにも再生を試みる。
 * - 「視差効果を減らす（動きを減らす）」設定・データ節約モードでは自動再生せず、ボタンで再生できるようにする。
 * - 画面外では一時停止する。
 */
(function () {
  'use strict';
  var vids = Array.prototype.slice.call(document.querySelectorAll('video[data-bemba-video]'));
  if (!vids.length) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var save = !!(navigator.connection && navigator.connection.saveData);
  var noAuto = reduce || save;
  var en = (document.documentElement.lang || '').slice(0, 2) === 'en';
  var LABEL = en ? 'Play video' : '動画を再生';

  var style = document.createElement('style');
  style.textContent =
    '.bemba-play{position:absolute;top:12px;right:12px;z-index:4;display:none;align-items:center;gap:6px;' +
    'min-height:40px;padding:8px 14px;border:0;border-radius:999px;background:rgba(5,20,35,.62);color:#fff;' +
    'font:700 13px/1.2 "Noto Sans JP",sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.bemba-play.is-shown{display:inline-flex}' +
    '.bemba-play:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '.bemba-play svg{width:12px;height:12px;fill:currentColor}';
  document.head.appendChild(style);

  function prep(v) {
    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute('muted', '');
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.loop = true;
  }

  function button(v) {
    if (v._btn) return v._btn;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'bemba-play';
    b.setAttribute('aria-label', LABEL);
    b.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1l9 5-9 5z"/></svg>' + LABEL;
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      v._userPlay = true;
      load(v);
      play(v, true);
    });
    (v.parentNode || document.body).appendChild(b);
    v._btn = b;
    return b;
  }
  function showBtn(v) { button(v).classList.add('is-shown'); }
  function hideBtn(v) { if (v._btn) v._btn.classList.remove('is-shown'); }

  function load(v) {
    if (v._loaded) return;
    v._loaded = true;
    var sp = v.getAttribute('data-src-sp');
    if (sp) {   // 遅延読み込み型（カード）
      var small = window.matchMedia('(max-width: 540px)').matches;
      v.poster = v.getAttribute(small ? 'data-poster-sp' : 'data-poster-wide');
      v.src = v.getAttribute(small ? 'data-src-sp' : 'data-src-wide');
      v.preload = 'auto';
    }
  }

  function play(v, fromUser) {
    if (noAuto && !fromUser && !v._userPlay) { showBtn(v); return; }
    prep(v);
    var p;
    try { p = v.play(); } catch (e) { showBtn(v); return; }
    if (p && typeof p.then === 'function') {
      p.then(function () { if (!noAuto || v._userPlay) hideBtn(v); }).catch(function () { showBtn(v); });
    }
    // 再生が始まらない場合（低電力モードなどで静かに止められた場合）もボタンを出す
    clearTimeout(v._chk);
    v._chk = setTimeout(function () { if (v.paused && v._wanted) showBtn(v); }, 1800);
  }

  vids.forEach(function (v) {
    prep(v);
    v.addEventListener('playing', function () { if (!noAuto || v._userPlay) hideBtn(v); });
    v.addEventListener('pause', function () { if (v._wanted && (v._userPlay || !noAuto)) { clearTimeout(v._chk); v._chk = setTimeout(function () { if (v.paused && v._wanted && document.visibilityState === 'visible') showBtn(v); }, 1200); } });
    var lazy = v.getAttribute('data-bemba-video') === 'lazy';
    v.removeAttribute('autoplay'); v.autoplay = false;   // 再生はこのプログラムだけで行う（競合防止）

    if (!lazy) {
      v._wanted = true;
      if (noAuto) { v.preload = 'metadata'; try { v.pause(); } catch (e) {} showBtn(v); }
      else play(v);
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            v._wanted = true;
            load(v);
            if (v.paused) play(v);
          } else {
            v._wanted = false;
            if (!v.paused) v.pause();
          }
        });
      }, { rootMargin: lazy ? '500px 0px' : '0px' }).observe(v);
    } else {
      v._wanted = true; load(v); play(v);
    }
  });

  // 画面を一度タップしたら、止まっている動画の再生を試みる（低電力モード対策）
  function firstTap() {
    vids.forEach(function (v) { if (v._wanted && v.paused && !noAuto) play(v, true); });
    document.removeEventListener('touchend', firstTap, true);
    document.removeEventListener('click', firstTap, true);
  }
  document.addEventListener('touchend', firstTap, { capture: true, passive: true });
  document.addEventListener('click', firstTap, true);
})();
