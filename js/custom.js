/*!
 * 站点自定义脚本
 * ---------------------------------------------
 * 1. 修正 Fluid 把「代码语言标签 / 复制按钮」注入 <pre class="mermaid"> 的问题。
 *    这些 div 会污染 mermaid 读取的图表源码，导致 Syntax error。
 * 2. 主动触发 mermaid 渲染（主题的刷新回调在首屏不会执行）。
 */
(function () {
  // ---- 1. 阻止 code-widget 污染 mermaid 源码 ----
  if (window.Fluid && Fluid.plugins && !Fluid.plugins.__kkPatched) {
    var original = Fluid.plugins.codeWidget;

    Fluid.plugins.codeWidget = function () {
      try {
        original.apply(this, arguments);
      } finally {
        cleanWidgets();
      }
    };

    Fluid.plugins.__kkPatched = true;
  }

  function cleanWidgets() {
    var widgets = document.querySelectorAll('pre.mermaid .code-widget');
    for (var i = 0; i < widgets.length; i++) {
      widgets[i].parentNode.removeChild(widgets[i]);
    }
  }

  // ---- 2. 渲染流程图 ----
  var tries = 0;

  function renderMermaid() {
    var nodes = document.querySelectorAll('pre.mermaid');

    if (!nodes.length) {
      return;
    }

    if (!window.mermaid) {
      if (tries++ < 100) {
        setTimeout(renderMermaid, 100);
      }
      return;
    }

    cleanWidgets();

    try {
      window.mermaid.init(undefined, nodes);
    } catch (e) {
      if (window.console) {
        console.warn('[custom] mermaid render failed:', e);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderMermaid);
  } else {
    renderMermaid();
  }
})();

/*!
 * 阅读体验强化（A 套餐）
 * ---------------------------------------------
 * 1. 代码块：语言标签 + 复制按钮，超过 24 行自动折叠
 * 2. 表格：外包滚动容器，溢出时右缘渐隐提示
 * 3. 移动端：在文章开头插入可折叠目录（Fluid 的侧栏目录在小屏会被隐藏）
 */
(function () {
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function copyText(text, btn) {
    var flash = function (ok) {
      btn.textContent = ok ? '已复制' : '复制失败';
      setTimeout(function () {
        btn.textContent = '复制';
      }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        flash(true);
      }, function () {
        flash(false);
      });
      return;
    }

    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      flash(ok);
    } catch (e) {
      flash(false);
    }
  }

  function enhanceCode(root) {
    var figures = root.querySelectorAll('figure.highlight');

    Array.prototype.forEach.call(figures, function (fig) {
      if (fig.dataset.kkCode) {
        return;
      }
      fig.dataset.kkCode = '1';

      var classes = (fig.className || '').split(/\s+/);
      var langIndex = classes.indexOf('highlight');
      var lang = langIndex > -1 && classes[langIndex + 1] ? classes[langIndex + 1] : 'code';

      var table = fig.querySelector('table');
      if (!table) {
        return;
      }

      var code = fig.querySelector('td.code pre') || fig.querySelector('pre');
      var lineCount = fig.querySelectorAll('td.gutter .line').length;

      var bar = document.createElement('div');
      bar.className = 'kk-code-bar';

      var langEl = document.createElement('span');
      langEl.className = 'kk-code-lang';
      langEl.textContent = lang;

      var actions = document.createElement('div');
      actions.className = 'kk-code-actions';

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'kk-code-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', function () {
        if (!code) {
          return;
        }
        copyText((code.innerText || code.textContent || '').replace(/\n+$/, ''), copyBtn);
      });
      actions.appendChild(copyBtn);

      var foldBtn = null;
      if (lineCount > 24) {
        foldBtn = document.createElement('button');
        foldBtn.type = 'button';
        foldBtn.className = 'kk-code-btn';
        foldBtn.textContent = '展开 · ' + lineCount + ' 行';
        foldBtn.addEventListener('click', function () {
          var folded = fig.classList.toggle('kk-folded');
          foldBtn.textContent = folded ? '展开 · ' + lineCount + ' 行' : '收起';
        });
        actions.appendChild(foldBtn);
      }

      bar.appendChild(langEl);
      bar.appendChild(actions);

      var scroller = document.createElement('div');
      scroller.className = 'kk-code-scroll';
      table.parentNode.insertBefore(scroller, table);
      scroller.appendChild(table);

      fig.insertBefore(bar, fig.firstChild);

      if (foldBtn) {
        fig.classList.add('kk-folded');
      }
    });
  }

  function markTableOverflow(wrap) {
    var table = wrap.querySelector('table');
    if (!table) {
      return;
    }
    if (table.scrollWidth > wrap.clientWidth + 2) {
      wrap.classList.add('kb-scrollable');
    } else {
      wrap.classList.remove('kb-scrollable');
    }
  }

  function enhanceTables(root) {
    var tables = root.querySelectorAll('table');

    Array.prototype.forEach.call(tables, function (table) {
      if (table.closest('.kk-table-wrap') || table.closest('figure.highlight')) {
        return;
      }

      var wrap = document.createElement('div');
      wrap.className = 'kk-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);

      var cols = table.querySelectorAll('tr:first-child > th, tr:first-child > td').length;
      if (cols >= 4) {
        table.classList.add('kb-wide');
      }

      requestAnimationFrame(function () {
        markTableOverflow(wrap);
      });
    });
  }

  function enhanceToc(root) {
    var container = root.parentNode;
    if (!container || container.querySelector('.kk-toc-mobile')) {
      return;
    }

    var headings = root.querySelectorAll('h2[id], h3[id]');
    if (headings.length < 3) {
      return;
    }

    var details = document.createElement('details');
    details.className = 'kk-toc-mobile';

    var summary = document.createElement('summary');
    var label = document.createElement('span');
    label.textContent = '目录';
    var count = document.createElement('span');
    count.className = 'kk-toc-mobile-count';
    count.textContent = headings.length + ' 节';
    summary.appendChild(label);
    summary.appendChild(count);

    var list = document.createElement('ol');
    Array.prototype.forEach.call(headings, function (h) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent.replace(/^#+\s*/, '').trim();
      if (h.tagName === 'H3') {
        li.style.marginLeft = '0.6rem';
      }
      a.addEventListener('click', function () {
        details.open = false;
      });
      li.appendChild(a);
      list.appendChild(li);
    });

    details.appendChild(summary);
    details.appendChild(list);
    container.insertBefore(details, root);
  }

  ready(function () {
    var body = document.querySelector('.post-content .markdown-body');
    if (!body) {
      return;
    }

    enhanceCode(body);
    enhanceTables(body);
    enhanceToc(body);

    var wraps = [];
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        wraps = Array.prototype.slice.call(document.querySelectorAll('.kk-table-wrap'));
        wraps.forEach(markTableOverflow);
      }, 200);
    });
  });
})();

/*!
 * 导航与内容体系（B 套餐）
 * ---------------------------------------------
 * 1. 导航栏「随便看看」随机跳转（数据来自 /random.json）
 * 2. 首页分类筛选
 * 3. Ctrl/⌘ + K 唤起站内搜索
 * 4. 归档页按月分组
 */
(function () {
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function addRandomEntry() {
    var nav = document.querySelector('#navbarSupportedContent .navbar-nav');
    if (!nav || document.getElementById('kk-random-entry')) {
      return;
    }

    var li = document.createElement('li');
    li.className = 'nav-item';
    li.id = 'kk-random-entry';

    var a = document.createElement('a');
    a.className = 'nav-link';
    a.href = 'javascript:;';
    a.title = '随便看看';
    a.setAttribute('aria-label', '随机读一篇');
    a.innerHTML = '<i class="iconfont icon-eye"></i><span>随便看看</span>';

    a.addEventListener('click', function () {
      fetch('/random.json')
        .then(function (res) {
          return res.json();
        })
        .then(function (list) {
          if (!list || !list.length) {
            window.location.href = '/archives/';
            return;
          }
          var pick = list[Math.floor(Math.random() * list.length)];
          window.location.href = pick.url;
        })
        .catch(function () {
          window.location.href = '/archives/';
        });
    });

    li.appendChild(a);

    var before = document.getElementById('search-btn');
    if (before) {
      nav.insertBefore(li, before);
    } else {
      nav.appendChild(li);
    }
  }

  function enhanceHomeFilter() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('#board .index-card'));
    if (cards.length < 3) {
      return;
    }

    var order = [];
    var counts = {};

    cards.forEach(function (card) {
      var links = card.querySelectorAll('a[href*="/categories/"]');
      var topic = links.length ? links[links.length - 1].textContent.trim() : '';
      card.dataset.kkCat = topic || '其他';
      if (order.indexOf(card.dataset.kkCat) === -1) {
        order.push(card.dataset.kkCat);
        counts[card.dataset.kkCat] = 0;
      }
      counts[card.dataset.kkCat] += 1;
    });

    if (order.length < 2) {
      return;
    }

    var bar = document.createElement('div');
    bar.className = 'kk-filter';

    var apply = function (value) {
      cards.forEach(function (card) {
        card.style.display = !value || card.dataset.kkCat === value ? '' : 'none';
      });
      Array.prototype.forEach.call(bar.children, function (chip) {
        chip.classList.toggle('is-active', chip.dataset.value === value);
      });
    };

    var makeChip = function (label, value) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kk-filter-chip';
      btn.dataset.value = value;
      btn.textContent = label;
      btn.addEventListener('click', function () {
        apply(value);
      });
      bar.appendChild(btn);
    };

    makeChip('全部 ' + cards.length, '');
    order.forEach(function (name) {
      makeChip(name + ' ' + counts[name], name);
    });

    cards[0].parentNode.insertBefore(bar, cards[0]);
    apply('');
  }

  function enhanceSearchShortcut() {
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== 'k') {
        return;
      }
      var trigger = document.querySelector('#search-btn a') || document.querySelector('#mobile-search-btn a');
      if (!trigger) {
        return;
      }
      e.preventDefault();
      trigger.click();
    });
  }

  function enhanceArchiveMonth() {
    if (!/\/archives\/?$/.test(window.location.pathname)) {
      return;
    }

    var list = document.querySelector('#board .list-group');
    if (!list) {
      return;
    }

    var currentMonth = null;
    var nodes = Array.prototype.slice.call(list.children);

    nodes.forEach(function (node) {
      if (node.matches('p.h5')) {
        currentMonth = null;
        return;
      }
      if (!node.classList.contains('list-group-item')) {
        return;
      }

      var time = node.querySelector('time');
      if (!time) {
        return;
      }

      var month = time.textContent.trim().slice(0, 2);
      if (!month || month === currentMonth) {
        return;
      }

      currentMonth = month;
      var label = document.createElement('p');
      label.className = 'kk-archive-month';
      label.textContent = month + ' 月';
      list.insertBefore(label, node);
    });
  }

  /* 二级菜单悬停容错：鼠标穿过导航与下拉卡片之间的空隙时不立刻收起 */
  function enhanceDropdownHover() {
    var items = document.querySelectorAll('#navbar .nav-item.dropdown');
    if (!items.length) {
      return;
    }

    Array.prototype.forEach.call(items, function (li) {
      var timer = null;

      var open = function () {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        li.classList.add('kk-open');
      };

      var close = function () {
        if (timer) {
          clearTimeout(timer);
        }
        timer = setTimeout(function () {
          li.classList.remove('kk-open');
          timer = null;
        }, 180);
      };

      li.addEventListener('mouseenter', open);
      li.addEventListener('mouseleave', close);
      li.addEventListener('focusin', open);
      li.addEventListener('focusout', close);
    });
  }

  ready(function () {
    addRandomEntry();
    enhanceHomeFilter();
    enhanceSearchShortcut();
    enhanceArchiveMonth();
    enhanceDropdownHover();
  });
})();

/*!
 * 阅读与分发增强（C 套餐）
 * ---------------------------------------------
 * 1. 阅读进度条
 * 2. 专注模式
 * 3. mermaid 全屏查看
 * 4. 代码块自动换行
 * 5. 文末分享
 * 6. 搜索弹窗提示
 * 7. 首页副标题
 * 8. 控制台签名
 * 9. 404 随机文章
 */
(function () {
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function isPostPage() {
    return !!document.querySelector('.post-content');
  }

  function initProgress() {
    var content = document.querySelector('.post-content .markdown-body') || document.querySelector('.markdown-body');
    if (!content) {
      return;
    }

    var wrap = document.createElement('div');
    wrap.id = 'kk-progress';
    var bar = document.createElement('div');
    bar.id = 'kk-progress-bar';
    wrap.appendChild(bar);
    document.body.appendChild(wrap);

    var ticking = false;

    var update = function () {
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      var total = document.documentElement.scrollHeight - window.innerHeight;
      var percent = total > 120 ? Math.min(100, Math.max(0, (scrollTop / total) * 100)) : 0;
      bar.style.width = percent + '%';
      ticking = false;
    };

    var onScroll = function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  function initFocusMode() {
    if (!isPostPage() || document.querySelector('.kk-focus-btn')) {
      return;
    }

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kk-focus-btn';
    btn.innerHTML = '<i class="iconfont icon-eye"></i><span>专注</span>';

    var toggle = function (on) {
      document.body.classList.toggle('kk-focus', on);
      btn.querySelector('span').textContent = on ? '退出专注' : '专注';
      if (on) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    btn.addEventListener('click', function () {
      toggle(!document.body.classList.contains('kk-focus'));
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('kk-focus')) {
        toggle(false);
      }
    });

    document.body.appendChild(btn);

    var syncVisible = function () {
      var show = window.scrollY > 360 || document.body.classList.contains('kk-focus');
      btn.classList.toggle('is-visible', show);
    };
    syncVisible();
    window.addEventListener('scroll', syncVisible, { passive: true });
  }

  function initMermaidZoom() {
    var mask = null;
    var stage = null;
    var scale = 1;

    var close = function () {
      if (mask) {
        mask.remove();
        mask = null;
        stage = null;
        scale = 1;
      }
    };

    var applyScale = function () {
      if (!stage) {
        return;
      }
      var svg = stage.querySelector('svg');
      if (svg) {
        svg.style.transform = 'scale(' + scale + ')';
      }
    };

    var open = function (svg) {
      close();
      scale = 1;

      mask = document.createElement('div');
      mask.className = 'kk-mermaid-mask';

      stage = document.createElement('div');
      stage.className = 'kk-mermaid-stage';
      stage.innerHTML = svg.outerHTML;

      var tip = document.createElement('div');
      tip.className = 'kk-mermaid-tip';
      tip.textContent = '滚轮缩放 · 点击空白处关闭';

      mask.appendChild(stage);
      mask.appendChild(tip);
      document.body.appendChild(mask);

      mask.addEventListener('click', function (e) {
        if (e.target === mask) {
          close();
        }
      });

      mask.addEventListener(
        'wheel',
        function (e) {
          e.preventDefault();
          scale = Math.min(3, Math.max(0.6, scale + (e.deltaY > 0 ? -0.12 : 0.12)));
          applyScale();
        },
        { passive: false }
      );
    };

    document.addEventListener('click', function (e) {
      var box = e.target.closest ? e.target.closest('.mermaid') : null;
      if (!box) {
        return;
      }
      var svg = box.querySelector('svg');
      if (svg) {
        e.preventDefault();
        open(svg);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        close();
      }
    });
  }

  function initCodeWrap() {
    var KEY = 'kk-code-wrap';
    var enabled = false;
    try {
      enabled = window.localStorage.getItem(KEY) === '1';
    } catch (e) {
      enabled = false;
    }

    var apply = function (on) {
      Array.prototype.forEach.call(document.querySelectorAll('figure.highlight'), function (fig) {
        fig.classList.toggle('kk-wrap', on);
      });
      Array.prototype.forEach.call(document.querySelectorAll('.kk-code-wrap-btn'), function (btn) {
        btn.textContent = on ? '不换行' : '换行';
        btn.classList.toggle('is-on', on);
      });
    };

    Array.prototype.forEach.call(document.querySelectorAll('.kk-code-bar'), function (bar) {
      if (bar.querySelector('.kk-code-wrap-btn')) {
        return;
      }
      var actions = bar.querySelector('.kk-code-actions');
      if (!actions) {
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kk-code-btn kk-code-wrap-btn';
      btn.textContent = enabled ? '不换行' : '换行';
      btn.addEventListener('click', function () {
        enabled = !enabled;
        try {
          window.localStorage.setItem(KEY, enabled ? '1' : '0');
        } catch (e) {
          /* ignore */
        }
        apply(enabled);
      });
      actions.insertBefore(btn, actions.firstChild);
    });

    apply(enabled);
  }

  function initShare() {
    if (!isPostPage() || document.querySelector('.kk-share')) {
      return;
    }

    var anchor = document.querySelector('.post-prevnext');
    if (!anchor) {
      return;
    }

    var box = document.createElement('div');
    box.className = 'kk-share';

    var label = document.createElement('span');
    label.className = 'kk-share-label';
    label.textContent = '这篇有用？';

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'kk-share-btn';
    copyBtn.textContent = '复制链接';
    copyBtn.addEventListener('click', function () {
      var url = window.location.href;
      var done = function () {
        copyBtn.textContent = '已复制';
        setTimeout(function () {
          copyBtn.textContent = '复制链接';
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, done);
      } else {
        var input = document.createElement('textarea');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        try {
          document.execCommand('copy');
        } catch (e) {
          /* ignore */
        }
        input.remove();
        done();
      }
    });

    var xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'kk-share-btn';
    xBtn.textContent = '分享到 X';
    xBtn.addEventListener('click', function () {
      var text = document.title;
      window.open(
        'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(window.location.href),
        '_blank',
        'noopener'
      );
    });

    box.appendChild(label);
    box.appendChild(copyBtn);
    box.appendChild(xBtn);
    anchor.parentNode.insertBefore(box, anchor);
  }

  function initSearchModal() {
    var modal = document.querySelector('#modalSearch');
    if (!modal || modal.querySelector('.kk-search-hint')) {
      return;
    }

    var input = modal.querySelector('#local-search-input');
    if (input) {
      input.setAttribute('placeholder', '搜标题、标签或正文关键词…');
    }

    var body = modal.querySelector('.modal-body');
    if (!body) {
      return;
    }

    var hint = document.createElement('p');
    hint.className = 'kk-search-hint';
    hint.innerHTML = '按 <kbd>Ctrl</kbd> + <kbd>K</kbd> 随时呼出，<kbd>Esc</kbd> 关闭';
    body.insertBefore(hint, body.firstChild);
  }

  function initHeroNote() {
    if (window.location.pathname !== '/' && window.location.pathname !== '/index.html') {
      return;
    }
    var bannerText = document.querySelector('.banner-text');
    if (!bannerText || bannerText.querySelector('.kk-hero-note')) {
      return;
    }
    var note = document.createElement('p');
    note.className = 'kk-hero-note';
    note.textContent = '写后端，也写 AI 应用和前端，不给自己设上限。';
    bannerText.appendChild(note);
  }

  function initFeedLink() {
    var footer = document.querySelector('.footer-content');
    if (!footer || footer.querySelector('.kk-feed-link')) {
      return;
    }
    var dot = document.createElement('span');
    dot.textContent = ' · ';
    var link = document.createElement('a');
    link.className = 'kk-feed-link';
    link.href = '/atom.xml';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'RSS';
    footer.appendChild(dot);
    footer.appendChild(link);
  }

  function initConsoleSignature() {
    try {
      console.log(
        '%c Without Limit ',
        'background: linear-gradient(90deg,#4059e0,#7b61ff);color:#fff;padding:4px 10px;border-radius:6px;font-weight:700;'
      );
      console.log('%c康康的博客 · 后端 / AI 应用 / 前端', 'color:#8ea6ff;font-size:12px;');
      console.log('%c想聊技术？关于页里有联系方式 → ' + window.location.origin + '/about/', 'color:#9aa3b2;font-size:12px;');
    } catch (e) {
      /* ignore */
    }
  }

  function init404() {
    var btn = document.querySelector('#kk-404-random');
    if (!btn) {
      return;
    }
    btn.addEventListener('click', function () {
      fetch('/random.json')
        .then(function (res) {
          return res.json();
        })
        .then(function (list) {
          if (list && list.length) {
            window.location.href = list[Math.floor(Math.random() * list.length)].url;
          } else {
            window.location.href = '/archives/';
          }
        })
        .catch(function () {
          window.location.href = '/archives/';
        });
    });
  }

  ready(function () {
    initProgress();
    initFocusMode();
    initMermaidZoom();
    initCodeWrap();
    initShare();
    initSearchModal();
    initHeroNote();
    initFeedLink();
    initConsoleSignature();
    init404();
  });
})();